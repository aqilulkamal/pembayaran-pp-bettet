'use strict';

const {
  validateQrisPayload,
  buildDynamicQrisFromStatic,
  buildSandboxQrisPayload
} = require('./qris');
const { renderQrSvg } = require('./qr');

class AppError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

function formatLocalTimestamp(dateObj) {
  const d = dateObj || new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function nowLocalTimestamp() {
  return formatLocalTimestamp(new Date());
}

function todayLocalDate() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toPositiveInt(value, fieldName) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(`${fieldName} harus berupa bilangan bulat positif.`);
  }
  return num;
}

function toNonNegativeInt(value, fieldName) {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0) {
    throw new AppError(`${fieldName} harus berupa bilangan bulat >= 0.`);
  }
  return num;
}

function createStore(db) {
  function getSettings() {
    const rows = db.prepare('SELECT kunci, nilai FROM pengaturan').all();
    const result = {};
    for (const row of rows) {
      result[row.kunci] = row.nilai;
    }
    return result;
  }

  function updateSettings(payload) {
    const allowed = [
      'nama_pesantren',
      'subjudul_pesantren',
      'alamat_pesantren',
      'telepon_pesantren',
      'tahun_ajaran_aktif',
      'bendahara_default',
      'catatan_kwitansi',
      'logo_url',
      'qris_enabled',
      'qris_mode',
      'qris_merchant_name',
      'qris_merchant_city',
      'qris_static_payload',
      'qris_use_unique_code',
      'qris_expiry_minutes',
      'qris_webhook_secret',
      'midtrans_env',
      'midtrans_server_key'
    ];
    if (payload.qris_static_payload !== undefined && String(payload.qris_static_payload).trim() !== '') {
      const check = validateQrisPayload(String(payload.qris_static_payload).trim());
      if (!check.valid) {
        throw new AppError(`QRIS Statis tidak valid: ${check.error}`);
      }
    }
    const upsert = db.prepare(`
      INSERT INTO pengaturan (kunci, nilai) VALUES (?, ?)
      ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai
    `);
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const key of allowed) {
        if (payload[key] !== undefined) {
          upsert.run(key, String(payload[key]).trim());
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return getSettings();
  }

  function listBillTypes() {
    return db.prepare(`
      SELECT id, kode, nama, siklus, nominal_default, keterangan, warna, urutan
      FROM jenis_tagihan
      ORDER BY urutan ASC, id ASC
    `).all();
  }

  function updateBillType(id, payload) {
    const existing = db.prepare('SELECT * FROM jenis_tagihan WHERE id = ?').get(id);
    if (!existing) {
      throw new AppError('Jenis tagihan tidak ditemukan.', 404);
    }
    const nama = payload.nama !== undefined ? String(payload.nama).trim() : existing.nama;
    if (!nama) {
      throw new AppError('Nama jenis tagihan wajib diisi.');
    }
    const siklus = payload.siklus !== undefined ? String(payload.siklus).trim() : existing.siklus;
    const nominalDefault = payload.nominal_default !== undefined
      ? toNonNegativeInt(payload.nominal_default, 'Nominal default')
      : existing.nominal_default;
    const keterangan = payload.keterangan !== undefined ? String(payload.keterangan).trim() : existing.keterangan;

    db.prepare(`
      UPDATE jenis_tagihan
      SET nama = ?, siklus = ?, nominal_default = ?, keterangan = ?
      WHERE id = ?
    `).run(nama, siklus, nominalDefault, keterangan, id);

    return db.prepare('SELECT * FROM jenis_tagihan WHERE id = ?').get(id);
  }

  function listSantri(filters = {}) {
    const conditions = [];
    const params = [];

    if (filters.q) {
      const like = `%${String(filters.q).trim()}%`;
      conditions.push('(s.nis LIKE ? OR s.nama LIKE ? OR s.komplek LIKE ? OR s.kamar LIKE ? OR s.nama_wali LIKE ?)');
      params.push(like, like, like, like, like);
    }
    if (filters.status) {
      conditions.push('s.status = ?');
      params.push(filters.status);
    }
    if (filters.komplek) {
      conditions.push('s.komplek = ?');
      params.push(filters.komplek);
    }
    if (filters.jenjang_madrasah) {
      conditions.push('s.jenjang_madrasah = ?');
      params.push(filters.jenjang_madrasah);
    }
    if (filters.jenis_kelamin) {
      conditions.push('s.jenis_kelamin = ?');
      params.push(filters.jenis_kelamin);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    return db.prepare(`
      SELECT
        s.*,
        COALESCE(SUM(t.nominal), 0) AS total_tagihan,
        COALESCE(SUM(t.terbayar), 0) AS total_terbayar,
        COALESCE(SUM(CASE WHEN t.nominal > t.terbayar THEN t.nominal - t.terbayar ELSE 0 END), 0) AS total_tunggakan,
        COALESCE(SUM(CASE WHEN t.status != 'lunas' THEN 1 ELSE 0 END), 0) AS jumlah_tagihan_aktif
      FROM santri s
      LEFT JOIN tagihan t ON t.santri_id = s.id
      ${whereClause}
      GROUP BY s.id
      ORDER BY s.nama ASC
    `).all(...params);
  }

  function getSantriDetail(id) {
    const santri = db.prepare('SELECT * FROM santri WHERE id = ?').get(id);
    if (!santri) {
      throw new AppError('Data santri tidak ditemukan.', 404);
    }

    const tagihan = db.prepare(`
      SELECT
        t.*,
        (t.nominal - t.terbayar) AS sisa,
        jt.kode AS jenis_kode,
        jt.nama AS jenis_nama,
        jt.siklus AS jenis_siklus,
        jt.warna AS jenis_warna,
        jt.urutan AS jenis_urutan
      FROM tagihan t
      JOIN jenis_tagihan jt ON jt.id = t.jenis_tagihan_id
      WHERE t.santri_id = ?
      ORDER BY CASE WHEN t.status = 'lunas' THEN 1 ELSE 0 END ASC, jt.urutan ASC, t.id DESC
    `).all(id);

    const pembayaran = db.prepare(`
      SELECT p.*
      FROM pembayaran p
      WHERE p.santri_id = ?
      ORDER BY p.tanggal_bayar DESC, p.id DESC
    `).all(id);

    const summary = tagihan.reduce(
      (acc, row) => {
        acc.total_tagihan += row.nominal;
        acc.total_terbayar += row.terbayar;
        acc.total_tunggakan += Math.max(0, row.nominal - row.terbayar);
        if (row.status !== 'lunas') acc.jumlah_belum_lunas += 1;
        return acc;
      },
      { total_tagihan: 0, total_terbayar: 0, total_tunggakan: 0, jumlah_belum_lunas: 0 }
    );

    return { santri, tagihan, pembayaran, summary };
  }

  function createSantri(payload) {
    const nis = String(payload.nis || '').trim();
    const nama = String(payload.nama || '').trim();
    if (!nis) throw new AppError('NIS wajib diisi.');
    if (!nama) throw new AppError('Nama santri wajib diisi.');

    const dup = db.prepare('SELECT id FROM santri WHERE nis = ?').get(nis);
    if (dup) {
      throw new AppError(`NIS "${nis}" sudah terdaftar.`, 409);
    }

    const res = db.prepare(`
      INSERT INTO santri (
        nis, nama, jenis_kelamin, komplek, kamar,
        jenjang_madrasah, kelas_madrasah, nama_wali, no_hp_wali, status, catatan
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      nis,
      nama,
      String(payload.jenis_kelamin || 'Putra').trim(),
      String(payload.komplek || '').trim(),
      String(payload.kamar || '').trim(),
      String(payload.jenjang_madrasah || '').trim(),
      String(payload.kelas_madrasah || '').trim(),
      String(payload.nama_wali || '').trim(),
      String(payload.no_hp_wali || '').trim(),
      String(payload.status || 'Aktif').trim(),
      String(payload.catatan || '').trim()
    );

    return db.prepare('SELECT * FROM santri WHERE id = ?').get(Number(res.lastInsertRowid));
  }

  function updateSantri(id, payload) {
    const existing = db.prepare('SELECT * FROM santri WHERE id = ?').get(id);
    if (!existing) {
      throw new AppError('Data santri tidak ditemukan.', 404);
    }

    const nis = payload.nis !== undefined ? String(payload.nis).trim() : existing.nis;
    const nama = payload.nama !== undefined ? String(payload.nama).trim() : existing.nama;
    if (!nis) throw new AppError('NIS wajib diisi.');
    if (!nama) throw new AppError('Nama santri wajib diisi.');

    const dup = db.prepare('SELECT id FROM santri WHERE nis = ? AND id != ?').get(nis, id);
    if (dup) {
      throw new AppError(`NIS "${nis}" sudah dipakai santri lain.`, 409);
    }

    db.prepare(`
      UPDATE santri SET
        nis = ?,
        nama = ?,
        jenis_kelamin = ?,
        komplek = ?,
        kamar = ?,
        jenjang_madrasah = ?,
        kelas_madrasah = ?,
        nama_wali = ?,
        no_hp_wali = ?,
        status = ?,
        catatan = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      nis,
      nama,
      payload.jenis_kelamin !== undefined ? String(payload.jenis_kelamin).trim() : existing.jenis_kelamin,
      payload.komplek !== undefined ? String(payload.komplek).trim() : existing.komplek,
      payload.kamar !== undefined ? String(payload.kamar).trim() : existing.kamar,
      payload.jenjang_madrasah !== undefined ? String(payload.jenjang_madrasah).trim() : existing.jenjang_madrasah,
      payload.kelas_madrasah !== undefined ? String(payload.kelas_madrasah).trim() : existing.kelas_madrasah,
      payload.nama_wali !== undefined ? String(payload.nama_wali).trim() : existing.nama_wali,
      payload.no_hp_wali !== undefined ? String(payload.no_hp_wali).trim() : existing.no_hp_wali,
      payload.status !== undefined ? String(payload.status).trim() : existing.status,
      payload.catatan !== undefined ? String(payload.catatan).trim() : existing.catatan,
      id
    );

    return db.prepare('SELECT * FROM santri WHERE id = ?').get(id);
  }

  function deleteSantri(id) {
    const existing = db.prepare('SELECT * FROM santri WHERE id = ?').get(id);
    if (!existing) {
      throw new AppError('Data santri tidak ditemukan.', 404);
    }
    const paymentCount = db.prepare('SELECT COUNT(*) AS cnt FROM pembayaran WHERE santri_id = ?').get(id).cnt;
    if (paymentCount > 0) {
      throw new AppError('Santri yang sudah memiliki riwayat pembayaran tidak dapat dihapus. Ubah status menjadi Boyong/Alumni.', 409);
    }
    db.prepare('DELETE FROM santri WHERE id = ?').run(id);
    return { deleted: true, id };
  }

  function listTagihan(filters = {}) {
    const conditions = [];
    const params = [];

    if (filters.santri_id) {
      conditions.push('t.santri_id = ?');
      params.push(Number(filters.santri_id));
    }
    if (filters.jenis_kode) {
      conditions.push('jt.kode = ?');
      params.push(filters.jenis_kode);
    }
    if (filters.jenis_tagihan_id) {
      conditions.push('t.jenis_tagihan_id = ?');
      params.push(Number(filters.jenis_tagihan_id));
    }
    if (filters.tahun_ajaran) {
      conditions.push('t.tahun_ajaran = ?');
      params.push(filters.tahun_ajaran);
    }
    if (filters.status) {
      if (filters.status === 'aktif') {
        conditions.push("t.status != 'lunas'");
      } else {
        conditions.push('t.status = ?');
        params.push(filters.status);
      }
    }
    if (filters.periode) {
      conditions.push('t.periode LIKE ?');
      params.push(`%${String(filters.periode).trim()}%`);
    }
    if (filters.q) {
      const like = `%${String(filters.q).trim()}%`;
      conditions.push('(s.nis LIKE ? OR s.nama LIKE ? OR t.periode LIKE ? OR jt.nama LIKE ?)');
      params.push(like, like, like, like);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    return db.prepare(`
      SELECT
        t.*,
        (t.nominal - t.terbayar) AS sisa,
        s.nis AS santri_nis,
        s.nama AS santri_nama,
        s.komplek AS santri_komplek,
        s.kamar AS santri_kamar,
        s.jenjang_madrasah AS santri_jenjang,
        s.kelas_madrasah AS santri_kelas,
        jt.kode AS jenis_kode,
        jt.nama AS jenis_nama,
        jt.siklus AS jenis_siklus,
        jt.warna AS jenis_warna,
        jt.urutan AS jenis_urutan
      FROM tagihan t
      JOIN santri s ON s.id = t.santri_id
      JOIN jenis_tagihan jt ON jt.id = t.jenis_tagihan_id
      ${whereClause}
      ORDER BY CASE WHEN t.status = 'lunas' THEN 1 ELSE 0 END ASC, t.id DESC
    `).all(...params);
  }

  function resolveJenisTagihan(payload) {
    if (payload.jenis_tagihan_id) {
      const row = db.prepare('SELECT * FROM jenis_tagihan WHERE id = ?').get(Number(payload.jenis_tagihan_id));
      if (row) return row;
    }
    if (payload.jenis_kode) {
      const row = db.prepare('SELECT * FROM jenis_tagihan WHERE kode = ?').get(String(payload.jenis_kode));
      if (row) return row;
    }
    throw new AppError('Jenis tagihan tidak valid.');
  }

  function createTagihan(payload) {
    const santriId = toPositiveInt(payload.santri_id, 'Santri');
    const santri = db.prepare('SELECT id, nama FROM santri WHERE id = ?').get(santriId);
    if (!santri) throw new AppError('Santri tidak ditemukan.', 404);

    const jt = resolveJenisTagihan(payload);
    const tahunAjaran = String(payload.tahun_ajaran || getSettings().tahun_ajaran_aktif || '2026/2027').trim();
    const periode = String(payload.periode || '').trim();
    if (!periode) throw new AppError('Periode tagihan wajib diisi.');

    const nominal = payload.nominal !== undefined && payload.nominal !== ''
      ? toPositiveInt(payload.nominal, 'Nominal tagihan')
      : jt.nominal_default;
    const deskripsi = String(payload.deskripsi || `${jt.nama} - ${periode}`).trim();
    const jatuhTempo = payload.jatuh_tempo ? String(payload.jatuh_tempo).trim() : null;

    const dup = db.prepare(`
      SELECT id FROM tagihan
      WHERE santri_id = ? AND jenis_tagihan_id = ? AND tahun_ajaran = ? AND periode = ?
    `).get(santriId, jt.id, tahunAjaran, periode);

    if (dup) {
      throw new AppError(`Tagihan ${jt.nama} periode "${periode}" untuk santri ini sudah ada.`, 409);
    }

    const res = db.prepare(`
      INSERT INTO tagihan (
        santri_id, jenis_tagihan_id, tahun_ajaran, periode, deskripsi, nominal, terbayar, status, jatuh_tempo
      ) VALUES (?, ?, ?, ?, ?, ?, 0, 'belum_bayar', ?)
    `).run(santriId, jt.id, tahunAjaran, periode, deskripsi, nominal, jatuhTempo);

    return listTagihan({ santri_id: santriId }).find((t) => t.id === Number(res.lastInsertRowid));
  }

  function generateBulkTagihan(payload) {
    const jt = resolveJenisTagihan(payload);
    const tahunAjaran = String(payload.tahun_ajaran || getSettings().tahun_ajaran_aktif || '2026/2027').trim();
    const periode = String(payload.periode || '').trim();
    if (!periode) throw new AppError('Periode tagihan wajib diisi.');

    const nominal = payload.nominal !== undefined && payload.nominal !== ''
      ? toPositiveInt(payload.nominal, 'Nominal tagihan')
      : jt.nominal_default;
    const deskripsi = String(payload.deskripsi || `${jt.nama} - ${periode}`).trim();
    const jatuhTempo = payload.jatuh_tempo ? String(payload.jatuh_tempo).trim() : null;

    const conditions = ["status = 'Aktif'"];
    const params = [];
    if (payload.komplek) {
      conditions.push('komplek = ?');
      params.push(String(payload.komplek).trim());
    }
    if (payload.jenjang_madrasah) {
      conditions.push('jenjang_madrasah = ?');
      params.push(String(payload.jenjang_madrasah).trim());
    }
    if (payload.jenis_kelamin) {
      conditions.push('jenis_kelamin = ?');
      params.push(String(payload.jenis_kelamin).trim());
    }

    const targets = db.prepare(`
      SELECT id, nama FROM santri WHERE ${conditions.join(' AND ')}
    `).all(...params);

    if (targets.length === 0) {
      throw new AppError('Tidak ada santri aktif yang sesuai dengan filter target.');
    }

    let created = 0;
    let skipped = 0;

    const checkDup = db.prepare(`
      SELECT id FROM tagihan
      WHERE santri_id = ? AND jenis_tagihan_id = ? AND tahun_ajaran = ? AND periode = ?
    `);
    const ins = db.prepare(`
      INSERT INTO tagihan (
        santri_id, jenis_tagihan_id, tahun_ajaran, periode, deskripsi, nominal, terbayar, status, jatuh_tempo
      ) VALUES (?, ?, ?, ?, ?, ?, 0, 'belum_bayar', ?)
    `);

    db.exec('BEGIN IMMEDIATE');
    try {
      for (const s of targets) {
        const dup = checkDup.get(s.id, jt.id, tahunAjaran, periode);
        if (dup) {
          skipped += 1;
          continue;
        }
        ins.run(s.id, jt.id, tahunAjaran, periode, deskripsi, nominal, jatuhTempo);
        created += 1;
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return {
      jenis: jt.nama,
      periode,
      tahun_ajaran: tahunAjaran,
      nominal,
      total_target: targets.length,
      created,
      skipped
    };
  }

  function updateTagihan(id, payload) {
    const existing = db.prepare('SELECT * FROM tagihan WHERE id = ?').get(id);
    if (!existing) throw new AppError('Tagihan tidak ditemukan.', 404);

    const nominal = payload.nominal !== undefined
      ? toPositiveInt(payload.nominal, 'Nominal tagihan')
      : existing.nominal;
    if (nominal < existing.terbayar) {
      throw new AppError(`Nominal tidak boleh lebih kecil dari jumlah yang sudah dibayar (${existing.terbayar}).`);
    }

    const periode = payload.periode !== undefined ? String(payload.periode).trim() : existing.periode;
    if (!periode) throw new AppError('Periode wajib diisi.');
    const deskripsi = payload.deskripsi !== undefined ? String(payload.deskripsi).trim() : existing.deskripsi;
    const jatuhTempo = payload.jatuh_tempo !== undefined
      ? (payload.jatuh_tempo ? String(payload.jatuh_tempo).trim() : null)
      : existing.jatuh_tempo;

    let status = 'belum_bayar';
    if (existing.terbayar >= nominal) {
      status = 'lunas';
    } else if (existing.terbayar > 0) {
      status = 'cicilan';
    }

    db.prepare(`
      UPDATE tagihan
      SET periode = ?, deskripsi = ?, nominal = ?, status = ?, jatuh_tempo = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(periode, deskripsi, nominal, status, jatuhTempo, id);

    return db.prepare(`
      SELECT t.*, (t.nominal - t.terbayar) AS sisa, jt.kode AS jenis_kode, jt.nama AS jenis_nama
      FROM tagihan t
      JOIN jenis_tagihan jt ON jt.id = t.jenis_tagihan_id
      WHERE t.id = ?
    `).get(id);
  }

  function deleteTagihan(id) {
    const existing = db.prepare('SELECT * FROM tagihan WHERE id = ?').get(id);
    if (!existing) throw new AppError('Tagihan tidak ditemukan.', 404);
    if (existing.terbayar > 0) {
      throw new AppError('Tagihan yang sudah memiliki pembayaran tidak dapat dihapus.', 409);
    }
    const detailRef = db.prepare('SELECT COUNT(*) AS cnt FROM pembayaran_detail WHERE tagihan_id = ?').get(id).cnt;
    if (detailRef > 0) {
      throw new AppError('Tagihan yang terhubung ke riwayat transaksi tidak dapat dihapus.', 409);
    }
    db.prepare('DELETE FROM tagihan WHERE id = ?').run(id);
    return { deleted: true, id };
  }

  function generateReceiptNumber(dateStr) {
    const compactDate = dateStr.slice(0, 10).replace(/-/g, '');
    const prefix = `KWT-${compactDate}-`;
    const last = db.prepare(`
      SELECT nomor_kwitansi FROM pembayaran
      WHERE nomor_kwitansi LIKE ?
      ORDER BY id DESC LIMIT 1
    `).get(`${prefix}%`);

    let seq = 1;
    if (last && last.nomor_kwitansi) {
      const tail = Number(last.nomor_kwitansi.slice(prefix.length));
      if (Number.isInteger(tail) && tail >= 1) {
        seq = tail + 1;
      }
    }
    return `${prefix}${String(seq).padStart(4, '0')}`;
  }

  function createPembayaran(payload) {
    const santriId = toPositiveInt(payload.santri_id, 'Santri');
    const santri = db.prepare('SELECT * FROM santri WHERE id = ?').get(santriId);
    if (!santri) throw new AppError('Santri tidak ditemukan.', 404);

    if (!Array.isArray(payload.items) || payload.items.length === 0) {
      throw new AppError('Pilih minimal satu tagihan yang akan dibayar.');
    }

    const metodeBayar = String(payload.metode_bayar || 'Tunai').trim();
    const settings = getSettings();
    const penyetor = String(payload.penyetor || santri.nama_wali || santri.nama).trim();
    const petugas = String(payload.petugas || settings.bendahara_default || 'Bendahara').trim();
    const catatan = String(payload.catatan || '').trim();
    const tanggalBayar = payload.tanggal_bayar
      ? String(payload.tanggal_bayar).trim()
      : nowLocalTimestamp();

    db.exec('BEGIN IMMEDIATE');
    try {
      const validatedItems = [];
      let totalBayar = 0;

      const getTagihan = db.prepare(`
        SELECT t.*, jt.nama AS jenis_nama
        FROM tagihan t
        JOIN jenis_tagihan jt ON jt.id = t.jenis_tagihan_id
        WHERE t.id = ?
      `);

      const seenIds = new Set();
      for (const rawItem of payload.items) {
        const tagihanId = toPositiveInt(rawItem.tagihan_id, 'ID Tagihan');
        if (seenIds.has(tagihanId)) {
          throw new AppError('Tagihan duplikat dalam satu transaksi pembayaran.');
        }
        seenIds.add(tagihanId);

        const nominalBayar = toPositiveInt(rawItem.nominal_bayar, 'Nominal bayar');
        const bill = getTagihan.get(tagihanId);
        if (!bill) {
          throw new AppError(`Tagihan #${tagihanId} tidak ditemukan.`, 404);
        }
        if (bill.santri_id !== santriId) {
          throw new AppError(`Tagihan #${tagihanId} bukan milik santri yang dipilih.`);
        }
        const sisa = bill.nominal - bill.terbayar;
        if (sisa <= 0) {
          throw new AppError(`Tagihan ${bill.jenis_nama} (${bill.periode}) sudah lunas.`);
        }
        if (nominalBayar > sisa) {
          throw new AppError(`Nominal bayar untuk ${bill.jenis_nama} (${bill.periode}) melebihi sisa tagihan (${sisa}).`);
        }

        validatedItems.push({ bill, nominalBayar });
        totalBayar += nominalBayar;
      }

      const nomorKwitansi = generateReceiptNumber(tanggalBayar);
      const payRes = db.prepare(`
        INSERT INTO pembayaran (
          nomor_kwitansi, santri_id, tanggal_bayar, total_bayar,
          metode_bayar, penyetor, petugas, catatan, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'berhasil')
      `).run(
        nomorKwitansi,
        santriId,
        tanggalBayar,
        totalBayar,
        metodeBayar,
        penyetor,
        petugas,
        catatan
      );

      const pembayaranId = Number(payRes.lastInsertRowid);
      const insDetail = db.prepare(`
        INSERT INTO pembayaran_detail (pembayaran_id, tagihan_id, nominal_bayar)
        VALUES (?, ?, ?)
      `);
      const updTagihan = db.prepare(`
        UPDATE tagihan
        SET terbayar = ?, status = ?, updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `);

      for (const item of validatedItems) {
        insDetail.run(pembayaranId, item.bill.id, item.nominalBayar);
        const newTerbayar = item.bill.terbayar + item.nominalBayar;
        const newStatus = newTerbayar >= item.bill.nominal ? 'lunas' : 'cicilan';
        updTagihan.run(newTerbayar, newStatus, item.bill.id);
      }

      db.exec('COMMIT');
      return getPembayaranDetail(pembayaranId);
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  function listPembayaran(filters = {}) {
    const conditions = [];
    const params = [];

    if (filters.q) {
      const like = `%${String(filters.q).trim()}%`;
      conditions.push('(p.nomor_kwitansi LIKE ? OR s.nis LIKE ? OR s.nama LIKE ? OR p.penyetor LIKE ?)');
      params.push(like, like, like, like);
    }
    if (filters.status) {
      conditions.push('p.status = ?');
      params.push(filters.status);
    }
    if (filters.metode_bayar) {
      conditions.push('p.metode_bayar = ?');
      params.push(filters.metode_bayar);
    }
    if (filters.dari) {
      conditions.push('substr(p.tanggal_bayar, 1, 10) >= ?');
      params.push(filters.dari);
    }
    if (filters.sampai) {
      conditions.push('substr(p.tanggal_bayar, 1, 10) <= ?');
      params.push(filters.sampai);
    }
    if (filters.jenis_kode) {
      conditions.push(`EXISTS (
        SELECT 1 FROM pembayaran_detail pd
        JOIN tagihan t ON t.id = pd.tagihan_id
        JOIN jenis_tagihan jt ON jt.id = t.jenis_tagihan_id
        WHERE pd.pembayaran_id = p.id AND jt.kode = ?
      )`);
      params.push(filters.jenis_kode);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db.prepare(`
      SELECT
        p.*,
        s.nis AS santri_nis,
        s.nama AS santri_nama,
        s.komplek AS santri_komplek,
        s.kamar AS santri_kamar,
        s.jenjang_madrasah AS santri_jenjang,
        s.kelas_madrasah AS santri_kelas
      FROM pembayaran p
      JOIN santri s ON s.id = p.santri_id
      ${whereClause}
      ORDER BY p.tanggal_bayar DESC, p.id DESC
    `).all(...params);

    const getItems = db.prepare(`
      SELECT
        pd.nominal_bayar,
        t.periode,
        t.tahun_ajaran,
        jt.kode AS jenis_kode,
        jt.nama AS jenis_nama,
        jt.warna AS jenis_warna
      FROM pembayaran_detail pd
      JOIN tagihan t ON t.id = pd.tagihan_id
      JOIN jenis_tagihan jt ON jt.id = t.jenis_tagihan_id
      WHERE pd.pembayaran_id = ?
      ORDER BY jt.urutan ASC, pd.id ASC
    `);

    for (const row of rows) {
      row.items = getItems.all(row.id);
    }
    return rows;
  }

  function getPembayaranDetail(id) {
    const pembayaran = db.prepare(`
      SELECT
        p.*,
        s.nis AS santri_nis,
        s.nama AS santri_nama,
        s.jenis_kelamin AS santri_jenis_kelamin,
        s.komplek AS santri_komplek,
        s.kamar AS santri_kamar,
        s.jenjang_madrasah AS santri_jenjang,
        s.kelas_madrasah AS santri_kelas,
        s.nama_wali AS santri_nama_wali,
        s.no_hp_wali AS santri_no_hp_wali
      FROM pembayaran p
      JOIN santri s ON s.id = p.santri_id
      WHERE p.id = ?
    `).get(id);

    if (!pembayaran) {
      throw new AppError('Data pembayaran tidak ditemukan.', 404);
    }

    const items = db.prepare(`
      SELECT
        pd.id,
        pd.tagihan_id,
        pd.nominal_bayar,
        t.tahun_ajaran,
        t.periode,
        t.deskripsi,
        t.nominal AS nominal_tagihan,
        t.terbayar AS total_terbayar_tagihan,
        (t.nominal - t.terbayar) AS sisa_tagihan,
        t.status AS status_tagihan,
        jt.kode AS jenis_kode,
        jt.nama AS jenis_nama,
        jt.warna AS jenis_warna
      FROM pembayaran_detail pd
      JOIN tagihan t ON t.id = pd.tagihan_id
      JOIN jenis_tagihan jt ON jt.id = t.jenis_tagihan_id
      WHERE pd.pembayaran_id = ?
      ORDER BY jt.urutan ASC, pd.id ASC
    `).all(id);

    const sisaTunggakanSantri = db.prepare(`
      SELECT COALESCE(SUM(CASE WHEN nominal > terbayar THEN nominal - terbayar ELSE 0 END), 0) AS total
      FROM tagihan
      WHERE santri_id = ?
    `).get(pembayaran.santri_id).total;

    return {
      pembayaran,
      items,
      sisa_tunggakan_santri: sisaTunggakanSantri,
      pengaturan: getSettings()
    };
  }

  function voidPembayaran(id, alasan = '') {
    const existing = db.prepare('SELECT * FROM pembayaran WHERE id = ?').get(id);
    if (!existing) throw new AppError('Transaksi pembayaran tidak ditemukan.', 404);
    if (existing.status === 'dibatalkan') {
      throw new AppError('Transaksi ini sudah dibatalkan sebelumnya.', 409);
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const details = db.prepare('SELECT * FROM pembayaran_detail WHERE pembayaran_id = ?').all(id);
      const getBill = db.prepare('SELECT * FROM tagihan WHERE id = ?');
      const updBill = db.prepare(`
        UPDATE tagihan
        SET terbayar = ?, status = ?, updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `);

      for (const d of details) {
        const bill = getBill.get(d.tagihan_id);
        if (!bill) continue;
        const nextTerbayar = Math.max(0, bill.terbayar - d.nominal_bayar);
        let nextStatus = 'belum_bayar';
        if (nextTerbayar >= bill.nominal) {
          nextStatus = 'lunas';
        } else if (nextTerbayar > 0) {
          nextStatus = 'cicilan';
        }
        updBill.run(nextTerbayar, nextStatus, bill.id);
      }

      db.prepare(`
        UPDATE pembayaran
        SET status = 'dibatalkan', alasan_batal = ?
        WHERE id = ?
      `).run(String(alasan || 'Dibatalkan oleh bendahara').trim(), id);

      db.exec('COMMIT');
      return getPembayaranDetail(id);
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  function getDashboard(tahunAjaran) {
    const settings = getSettings();
    const activeYear = tahunAjaran || settings.tahun_ajaran_aktif || '2026/2027';
    const today = todayLocalDate();
    const monthPrefix = today.slice(0, 7);

    const santriStats = db.prepare(`
      SELECT
        COUNT(*) AS total_santri,
        SUM(CASE WHEN status = 'Aktif' THEN 1 ELSE 0 END) AS santri_aktif
      FROM santri
    `).get();

    const payToday = db.prepare(`
      SELECT COALESCE(SUM(total_bayar), 0) AS total, COUNT(*) AS jumlah
      FROM pembayaran
      WHERE status = 'berhasil' AND substr(tanggal_bayar, 1, 10) = ?
    `).get(today);

    const payMonth = db.prepare(`
      SELECT COALESCE(SUM(total_bayar), 0) AS total, COUNT(*) AS jumlah
      FROM pembayaran
      WHERE status = 'berhasil' AND substr(tanggal_bayar, 1, 7) = ?
    `).get(monthPrefix);

    const billTotals = db.prepare(`
      SELECT
        COALESCE(SUM(nominal), 0) AS total_tagihan,
        COALESCE(SUM(terbayar), 0) AS total_terbayar,
        COALESCE(SUM(CASE WHEN nominal > terbayar THEN nominal - terbayar ELSE 0 END), 0) AS total_tunggakan,
        SUM(CASE WHEN status = 'lunas' THEN 1 ELSE 0 END) AS jumlah_lunas,
        COUNT(*) AS jumlah_tagihan
      FROM tagihan
      WHERE tahun_ajaran = ?
    `).get(activeYear);

    const perJenis = db.prepare(`
      SELECT
        jt.id,
        jt.kode,
        jt.nama,
        jt.siklus,
        jt.nominal_default,
        jt.warna,
        jt.urutan,
        COUNT(t.id) AS jumlah_tagihan,
        COALESCE(SUM(CASE WHEN t.status = 'lunas' THEN 1 ELSE 0 END), 0) AS jumlah_lunas,
        COALESCE(SUM(CASE WHEN t.status != 'lunas' THEN 1 ELSE 0 END), 0) AS jumlah_belum_lunas,
        COALESCE(SUM(t.nominal), 0) AS total_tagihan,
        COALESCE(SUM(t.terbayar), 0) AS total_terbayar,
        COALESCE(SUM(CASE WHEN t.nominal > t.terbayar THEN t.nominal - t.terbayar ELSE 0 END), 0) AS total_tunggakan
      FROM jenis_tagihan jt
      LEFT JOIN tagihan t ON t.jenis_tagihan_id = jt.id AND t.tahun_ajaran = ?
      GROUP BY jt.id
      ORDER BY jt.urutan ASC
    `).all(activeYear);

    const recentPayments = listPembayaran({ status: 'berhasil' }).slice(0, 6);

    const topArrears = db.prepare(`
      SELECT
        s.id,
        s.nis,
        s.nama,
        s.komplek,
        s.kamar,
        s.jenjang_madrasah,
        s.kelas_madrasah,
        COUNT(CASE WHEN t.status != 'lunas' THEN 1 END) AS jumlah_tunggakan,
        COALESCE(SUM(CASE WHEN t.nominal > t.terbayar THEN t.nominal - t.terbayar ELSE 0 END), 0) AS total_tunggakan
      FROM santri s
      JOIN tagihan t ON t.santri_id = s.id AND t.tahun_ajaran = ?
      WHERE t.status != 'lunas'
      GROUP BY s.id
      HAVING total_tunggakan > 0
      ORDER BY total_tunggakan DESC
      LIMIT 6
    `).all(activeYear);

    const tahunAjaranList = db.prepare(`
      SELECT DISTINCT tahun_ajaran FROM tagihan ORDER BY tahun_ajaran DESC
    `).all().map((r) => r.tahun_ajaran);
    if (!tahunAjaranList.includes(activeYear)) {
      tahunAjaranList.unshift(activeYear);
    }

    return {
      tahun_ajaran: activeYear,
      tahun_ajaran_list: tahunAjaranList,
      santri: santriStats,
      pemasukan_hari_ini: payToday,
      pemasukan_bulan_ini: payMonth,
      ringkasan_tagihan: billTotals,
      per_jenis: perJenis,
      transaksi_terbaru: recentPayments,
      tunggakan_terbesar: topArrears
    };
  }

  function getLaporan(filters = {}) {
    const settings = getSettings();
    const tahunAjaran = filters.tahun_ajaran || settings.tahun_ajaran_aktif || '2026/2027';

    const rekapJenis = db.prepare(`
      SELECT
        jt.kode,
        jt.nama,
        jt.siklus,
        jt.warna,
        COUNT(t.id) AS total_item,
        COALESCE(SUM(CASE WHEN t.status = 'lunas' THEN 1 ELSE 0 END), 0) AS item_lunas,
        COALESCE(SUM(CASE WHEN t.status = 'cicilan' THEN 1 ELSE 0 END), 0) AS item_cicilan,
        COALESCE(SUM(CASE WHEN t.status = 'belum_bayar' THEN 1 ELSE 0 END), 0) AS item_belum_bayar,
        COALESCE(SUM(t.nominal), 0) AS total_tagihan,
        COALESCE(SUM(t.terbayar), 0) AS total_terbayar,
        COALESCE(SUM(CASE WHEN t.nominal > t.terbayar THEN t.nominal - t.terbayar ELSE 0 END), 0) AS total_tunggakan
      FROM jenis_tagihan jt
      LEFT JOIN tagihan t ON t.jenis_tagihan_id = jt.id AND t.tahun_ajaran = ?
      GROUP BY jt.id
      ORDER BY jt.urutan ASC
    `).all(tahunAjaran);

    const payConditions = ["p.status = 'berhasil'"];
    const payParams = [];
    if (filters.dari) {
      payConditions.push('substr(p.tanggal_bayar, 1, 10) >= ?');
      payParams.push(filters.dari);
    }
    if (filters.sampai) {
      payConditions.push('substr(p.tanggal_bayar, 1, 10) <= ?');
      payParams.push(filters.sampai);
    }

    const rekapMetode = db.prepare(`
      SELECT
        p.metode_bayar,
        COUNT(*) AS jumlah_transaksi,
        COALESCE(SUM(p.total_bayar), 0) AS total_nominal
      FROM pembayaran p
      WHERE ${payConditions.join(' AND ')}
      GROUP BY p.metode_bayar
      ORDER BY total_nominal DESC
    `).all(...payParams);

    const tunggakanSantri = db.prepare(`
      SELECT
        s.id,
        s.nis,
        s.nama,
        s.komplek,
        s.kamar,
        s.jenjang_madrasah,
        s.kelas_madrasah,
        s.nama_wali,
        s.no_hp_wali,
        COALESCE(SUM(CASE WHEN jt.kode = 'spp_pondok' THEN MAX(0, t.nominal - t.terbayar) ELSE 0 END), 0) AS spp_pondok,
        COALESCE(SUM(CASE WHEN jt.kode = 'spp_madrasah' THEN MAX(0, t.nominal - t.terbayar) ELSE 0 END), 0) AS spp_madrasah,
        COALESCE(SUM(CASE WHEN jt.kode = 'uang_cawu' THEN MAX(0, t.nominal - t.terbayar) ELSE 0 END), 0) AS uang_cawu,
        COALESCE(SUM(CASE WHEN jt.kode = 'uang_gabah' THEN MAX(0, t.nominal - t.terbayar) ELSE 0 END), 0) AS uang_gabah,
        COALESCE(SUM(CASE WHEN jt.kode = 'uang_akhirussanah' THEN MAX(0, t.nominal - t.terbayar) ELSE 0 END), 0) AS uang_akhirussanah,
        COALESCE(SUM(MAX(0, t.nominal - t.terbayar)), 0) AS total_tunggakan
      FROM santri s
      LEFT JOIN tagihan t ON t.santri_id = s.id AND t.tahun_ajaran = ?
      LEFT JOIN jenis_tagihan jt ON jt.id = t.jenis_tagihan_id
      GROUP BY s.id
      HAVING total_tunggakan > 0
      ORDER BY total_tunggakan DESC, s.nama ASC
    `).all(tahunAjaran);

    return {
      tahun_ajaran: tahunAjaran,
      rekap_jenis: rekapJenis,
      rekap_metode: rekapMetode,
      tunggakan_santri: tunggakanSantri
    };
  }

  function getFilterOptions() {
    const komplek = db.prepare(`
      SELECT DISTINCT komplek FROM santri WHERE komplek != '' ORDER BY komplek ASC
    `).all().map((r) => r.komplek);

    const jenjang = db.prepare(`
      SELECT DISTINCT jenjang_madrasah FROM santri WHERE jenjang_madrasah != '' ORDER BY jenjang_madrasah ASC
    `).all().map((r) => r.jenjang_madrasah);

    const tahunAjaran = db.prepare(`
      SELECT DISTINCT tahun_ajaran FROM tagihan ORDER BY tahun_ajaran DESC
    `).all().map((r) => r.tahun_ajaran);

    const active = getSettings().tahun_ajaran_aktif;
    if (active && !tahunAjaran.includes(active)) {
      tahunAjaran.unshift(active);
    }

    return { komplek, jenjang, tahun_ajaran: tahunAjaran };
  }

  // ===== QRIS AUTOMATIC PAYMENT METHODS =====

  function expireOverdueQris() {
    const now = nowLocalTimestamp();
    db.prepare(`
      UPDATE transaksi_qris
      SET status = 'expired'
      WHERE status = 'pending' AND expired_at < ?
    `).run(now);
  }

  function generateOrderId(dateStr) {
    const compactDate = dateStr.slice(0, 10).replace(/-/g, '');
    const prefix = `QRIS-${compactDate}-`;
    const last = db.prepare(`
      SELECT order_id FROM transaksi_qris
      WHERE order_id LIKE ?
      ORDER BY id DESC LIMIT 1
    `).get(`${prefix}%`);

    let seq = 1;
    if (last && last.order_id) {
      const tail = Number(last.order_id.slice(prefix.length));
      if (Number.isInteger(tail) && tail >= 1) seq = tail + 1;
    }
    return `${prefix}${String(seq).padStart(4, '0')}`;
  }

  function pickUniqueCode(baseAmount) {
    const taken = new Set(
      db.prepare(`
        SELECT kode_unik FROM transaksi_qris
        WHERE status = 'pending' AND nominal_tagihan = ?
      `).all(baseAmount).map((r) => r.kode_unik)
    );
    for (let attempt = 0; attempt < 50; attempt++) {
      const code = 1 + Math.floor(Math.random() * 999);
      if (!taken.has(code)) return code;
    }
    for (let code = 1; code <= 999; code++) {
      if (!taken.has(code)) return code;
    }
    return 0;
  }

  function validatePaymentItems(santriId, rawItems) {
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      throw new AppError('Pilih minimal satu tagihan yang akan dibayar.');
    }
    const getTagihan = db.prepare(`
      SELECT t.*, jt.kode AS jenis_kode, jt.nama AS jenis_nama, jt.warna AS jenis_warna
      FROM tagihan t
      JOIN jenis_tagihan jt ON jt.id = t.jenis_tagihan_id
      WHERE t.id = ?
    `);
    const seenIds = new Set();
    const validatedItems = [];
    let nominalTagihan = 0;

    for (const rawItem of rawItems) {
      const tagihanId = toPositiveInt(rawItem.tagihan_id, 'ID Tagihan');
      if (seenIds.has(tagihanId)) {
        throw new AppError('Tagihan duplikat dalam satu transaksi pembayaran.');
      }
      seenIds.add(tagihanId);

      const nominalBayar = toPositiveInt(rawItem.nominal_bayar, 'Nominal bayar');
      const bill = getTagihan.get(tagihanId);
      if (!bill) throw new AppError(`Tagihan #${tagihanId} tidak ditemukan.`, 404);
      if (bill.santri_id !== santriId) {
        throw new AppError(`Tagihan #${tagihanId} bukan milik santri yang dipilih.`);
      }
      const sisa = bill.nominal - bill.terbayar;
      if (sisa <= 0) {
        throw new AppError(`Tagihan ${bill.jenis_nama} (${bill.periode}) sudah lunas.`);
      }
      if (nominalBayar > sisa) {
        throw new AppError(`Nominal bayar untuk ${bill.jenis_nama} (${bill.periode}) melebihi sisa tagihan (${sisa}).`);
      }

      validatedItems.push({
        tagihan_id: bill.id,
        jenis_kode: bill.jenis_kode,
        jenis_nama: bill.jenis_nama,
        jenis_warna: bill.jenis_warna,
        periode: bill.periode,
        tahun_ajaran: bill.tahun_ajaran,
        nominal_bayar: nominalBayar
      });
      nominalTagihan += nominalBayar;
    }

    return { validatedItems, nominalTagihan };
  }

  function enrichQrisRow(row) {
    if (!row) return null;
    let items = [];
    try {
      items = JSON.parse(row.items_json || '[]');
    } catch {
      items = [];
    }
    const result = {
      id: row.id,
      order_id: row.order_id,
      santri_id: row.santri_id,
      santri_nis: row.santri_nis,
      santri_nama: row.santri_nama,
      santri_komplek: row.santri_komplek,
      santri_kamar: row.santri_kamar,
      santri_jenjang: row.santri_jenjang,
      santri_kelas: row.santri_kelas,
      pembayaran_id: row.pembayaran_id,
      nominal_tagihan: row.nominal_tagihan,
      kode_unik: row.kode_unik,
      total_bayar: row.total_bayar,
      qris_payload: row.qris_payload,
      status: row.status,
      provider: row.provider,
      gateway_ref: row.gateway_ref,
      items,
      penyetor: row.penyetor,
      petugas: row.petugas,
      catatan: row.catatan,
      expired_at: row.expired_at,
      paid_at: row.paid_at,
      created_at: row.created_at,
      logo_url: getSettings().logo_url || '/img/logo-bettet.png',
      qr_svg: renderQrSvg(row.qris_payload, { pixelSize: 260, margin: 4 })
    };
    if (row.status === 'paid' && row.pembayaran_id) {
      try {
        result.kwitansi = getPembayaranDetail(row.pembayaran_id);
      } catch {
        result.kwitansi = null;
      }
    }
    return result;
  }

  function getQrisRowByRef(orderIdOrId) {
    if (typeof orderIdOrId === 'number' || /^\d+$/.test(String(orderIdOrId))) {
      return db.prepare(`
        SELECT q.*, s.nis AS santri_nis, s.nama AS santri_nama,
               s.komplek AS santri_komplek, s.kamar AS santri_kamar,
               s.jenjang_madrasah AS santri_jenjang, s.kelas_madrasah AS santri_kelas
        FROM transaksi_qris q
        JOIN santri s ON s.id = q.santri_id
        WHERE q.id = ?
      `).get(Number(orderIdOrId));
    }
    return db.prepare(`
      SELECT q.*, s.nis AS santri_nis, s.nama AS santri_nama,
             s.komplek AS santri_komplek, s.kamar AS santri_kamar,
             s.jenjang_madrasah AS santri_jenjang, s.kelas_madrasah AS santri_kelas
      FROM transaksi_qris q
      JOIN santri s ON s.id = q.santri_id
      WHERE q.order_id = ?
    `).get(String(orderIdOrId));
  }

  function prepareQrisDraft(payload) {
    expireOverdueQris();
    const settings = getSettings();
    const santriId = toPositiveInt(payload.santri_id, 'Santri');
    const santri = db.prepare('SELECT * FROM santri WHERE id = ?').get(santriId);
    if (!santri) throw new AppError('Santri tidak ditemukan.', 404);

    const { validatedItems, nominalTagihan } = validatePaymentItems(santriId, payload.items);
    const useUnique = settings.qris_use_unique_code === 'true';
    const kodeUnik = useUnique ? pickUniqueCode(nominalTagihan) : 0;
    const totalBayar = nominalTagihan + kodeUnik;
    const expiryMinutes = Math.max(2, Math.min(180, Number(settings.qris_expiry_minutes) || 15));
    const createdAt = nowLocalTimestamp();
    const expiredAt = formatLocalTimestamp(new Date(Date.now() + expiryMinutes * 60 * 1000));
    const orderId = generateOrderId(createdAt);

    return {
      settings,
      santri,
      validatedItems,
      nominalTagihan,
      kodeUnik,
      totalBayar,
      createdAt,
      expiredAt,
      orderId,
      penyetor: String(payload.penyetor || santri.nama_wali || santri.nama).trim(),
      petugas: String(payload.petugas || 'Otomatis (QRIS)').trim(),
      catatan: String(payload.catatan || '').trim()
    };
  }

  function createQrisTransaction(payload, override = {}) {
    const draft = override.draft || prepareQrisDraft(payload);
    const { settings, santri, validatedItems, nominalTagihan, kodeUnik, totalBayar, createdAt, expiredAt, orderId } = draft;

    let provider = override.provider || settings.qris_mode || 'simulasi';
    let qrisPayload = override.qris_payload || '';
    const gatewayRef = String(override.gateway_ref || '').trim();

    if (!qrisPayload) {
      if (settings.qris_mode === 'dinamis_lokal' && settings.qris_static_payload) {
        qrisPayload = buildDynamicQrisFromStatic(settings.qris_static_payload, totalBayar, orderId);
        provider = 'dinamis_lokal';
      } else {
        qrisPayload = buildSandboxQrisPayload({
          merchantName: settings.qris_merchant_name || 'PP BETTET',
          merchantCity: settings.qris_merchant_city || 'PAMEKASAN',
          amount: totalBayar,
          referenceId: orderId
        });
        provider = 'simulasi';
      }
    }

    const res = db.prepare(`
      INSERT INTO transaksi_qris (
        order_id, santri_id, nominal_tagihan, kode_unik, total_bayar,
        qris_payload, status, provider, gateway_ref, items_json,
        penyetor, petugas, catatan, expired_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      orderId,
      santri.id,
      nominalTagihan,
      kodeUnik,
      totalBayar,
      qrisPayload,
      provider,
      gatewayRef,
      JSON.stringify(validatedItems),
      draft.penyetor,
      draft.petugas,
      draft.catatan,
      expiredAt,
      createdAt
    );

    return getQrisTransaction(Number(res.lastInsertRowid));
  }

  function getQrisTransaction(orderIdOrId) {
    expireOverdueQris();
    const row = getQrisRowByRef(orderIdOrId);
    if (!row) throw new AppError('Transaksi QRIS tidak ditemukan.', 404);
    return enrichQrisRow(row);
  }

  function listQrisTransactions(filters = {}) {
    expireOverdueQris();
    const conditions = [];
    const params = [];
    if (filters.status) {
      conditions.push('q.status = ?');
      params.push(filters.status);
    }
    if (filters.q) {
      const like = `%${String(filters.q).trim()}%`;
      conditions.push('(q.order_id LIKE ? OR s.nis LIKE ? OR s.nama LIKE ?)');
      params.push(like, like, like);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db.prepare(`
      SELECT q.*, s.nis AS santri_nis, s.nama AS santri_nama,
             s.komplek AS santri_komplek, s.kamar AS santri_kamar,
             s.jenjang_madrasah AS santri_jenjang, s.kelas_madrasah AS santri_kelas
      FROM transaksi_qris q
      JOIN santri s ON s.id = q.santri_id
      ${whereClause}
      ORDER BY q.id DESC
      LIMIT 100
    `).all(...params);

    return rows.map((row) => {
      let items = [];
      try {
        items = JSON.parse(row.items_json || '[]');
      } catch {
        items = [];
      }
      return {
        ...row,
        items,
        items_json: undefined
      };
    });
  }

  function cancelQrisTransaction(orderIdOrId) {
    expireOverdueQris();
    const row = getQrisRowByRef(orderIdOrId);
    if (!row) throw new AppError('Transaksi QRIS tidak ditemukan.', 404);
    if (row.status === 'paid') {
      throw new AppError('Transaksi QRIS yang sudah dibayar tidak dapat dibatalkan di sini.', 409);
    }
    db.prepare("UPDATE transaksi_qris SET status = 'cancelled' WHERE id = ?").run(row.id);
    return getQrisTransaction(row.id);
  }

  function settleQrisTransaction(orderIdOrId, options = {}) {
    expireOverdueQris();
    const row = getQrisRowByRef(orderIdOrId);
    if (!row) throw new AppError('Transaksi QRIS tidak ditemukan.', 404);

    // Idempotent: return already-settled record
    if (row.status === 'paid') {
      return enrichQrisRow(row);
    }
    if (row.status === 'cancelled') {
      throw new AppError('Transaksi QRIS sudah dibatalkan.', 409);
    }
    if (row.status === 'expired' && !options.allowExpired) {
      throw new AppError('Kode QRIS sudah kedaluwarsa. Silakan buat kode QRIS baru.', 409);
    }

    const items = JSON.parse(row.items_json || '[]');
    if (!Array.isArray(items) || items.length === 0) {
      throw new AppError('Data item tagihan pada transaksi QRIS tidak valid.');
    }

    const paidAt = nowLocalTimestamp();
    const noteSuffix = row.kode_unik > 0 ? ` (Kode unik QRIS: +Rp ${row.kode_unik})` : '';
    const sourceLabel = options.source || 'QRIS Otomatis';
    const fullNote = [
      row.catatan,
      `Dibayar otomatis via ${sourceLabel} [${row.order_id}]${noteSuffix}`
    ].filter(Boolean).join(' • ');

    db.exec('BEGIN IMMEDIATE');
    try {
      // Re-check status inside transaction for concurrency safety
      const locked = db.prepare('SELECT status FROM transaksi_qris WHERE id = ?').get(row.id);
      if (locked.status === 'paid') {
        db.exec('COMMIT');
        return getQrisTransaction(row.id);
      }

      const getBill = db.prepare(`
        SELECT t.*, jt.nama AS jenis_nama
        FROM tagihan t
        JOIN jenis_tagihan jt ON jt.id = t.jenis_tagihan_id
        WHERE t.id = ?
      `);
      const verified = [];
      let totalTagihanPaid = 0;

      for (const item of items) {
        const bill = getBill.get(item.tagihan_id);
        if (!bill) throw new AppError(`Tagihan #${item.tagihan_id} tidak ditemukan.`);
        const sisa = bill.nominal - bill.terbayar;
        if (item.nominal_bayar > sisa) {
          throw new AppError(`Tagihan ${bill.jenis_nama} (${bill.periode}) sudah berubah atau lunas sebagian (sisa ${sisa}).`);
        }
        verified.push({ bill, nominalBayar: item.nominal_bayar });
        totalTagihanPaid += item.nominal_bayar;
      }

      const nomorKwitansi = generateReceiptNumber(paidAt);
      const payRes = db.prepare(`
        INSERT INTO pembayaran (
          nomor_kwitansi, santri_id, tanggal_bayar, total_bayar,
          metode_bayar, penyetor, petugas, catatan, status
        ) VALUES (?, ?, ?, ?, 'QRIS', ?, ?, ?, 'berhasil')
      `).run(
        nomorKwitansi,
        row.santri_id,
        paidAt,
        totalTagihanPaid,
        row.penyetor || row.santri_nama,
        options.petugas || row.petugas || 'Otomatis (QRIS)',
        fullNote
      );

      const pembayaranId = Number(payRes.lastInsertRowid);
      const insDetail = db.prepare(`
        INSERT INTO pembayaran_detail (pembayaran_id, tagihan_id, nominal_bayar)
        VALUES (?, ?, ?)
      `);
      const updBill = db.prepare(`
        UPDATE tagihan
        SET terbayar = ?, status = ?, updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `);

      for (const v of verified) {
        insDetail.run(pembayaranId, v.bill.id, v.nominalBayar);
        const nextTerbayar = v.bill.terbayar + v.nominalBayar;
        const nextStatus = nextTerbayar >= v.bill.nominal ? 'lunas' : 'cicilan';
        updBill.run(nextTerbayar, nextStatus, v.bill.id);
      }

      db.prepare(`
        UPDATE transaksi_qris
        SET status = 'paid', pembayaran_id = ?, paid_at = ?, gateway_ref = COALESCE(NULLIF(?, ''), gateway_ref)
        WHERE id = ?
      `).run(pembayaranId, paidAt, String(options.gateway_ref || '').trim(), row.id);

      db.exec('COMMIT');
      return getQrisTransaction(row.id);
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  function matchAndSettleByAmount(amount, gatewayRef = '', source = 'Webhook Mutasi QRIS') {
    expireOverdueQris();
    const amt = toPositiveInt(amount, 'Nominal pembayaran');
    const matches = db.prepare(`
      SELECT order_id FROM transaksi_qris
      WHERE status = 'pending' AND total_bayar = ?
      ORDER BY id ASC
    `).all(amt);

    if (matches.length === 0) {
      throw new AppError(`Tidak ada transaksi QRIS pending dengan nominal tepat Rp ${amt}.`, 404);
    }
    if (matches.length > 1) {
      throw new AppError(`Ditemukan ${matches.length} transaksi QRIS pending dengan nominal sama. Kirim order_id secara eksplisit atau aktifkan Kode Unik 3 Digit di Pengaturan QRIS.`, 409);
    }
    return settleQrisTransaction(matches[0].order_id, { gateway_ref: gatewayRef, source });
  }

  function lookupSantriByNis(nis) {
    const cleanNis = String(nis || '').trim();
    if (!cleanNis) throw new AppError('Masukkan NIS santri terlebih dahulu.');
    const santri = db.prepare(`
      SELECT id, nis, nama, jenis_kelamin, komplek, kamar, jenjang_madrasah, kelas_madrasah, nama_wali, status
      FROM santri
      WHERE UPPER(nis) = UPPER(?)
    `).get(cleanNis);
    if (!santri) throw new AppError(`Santri dengan NIS "${cleanNis}" tidak ditemukan.`, 404);

    const detail = getSantriDetail(santri.id);
    const settings = getSettings();
    return {
      santri,
      tagihan: detail.tagihan,
      pembayaran: detail.pembayaran.slice(0, 10),
      summary: detail.summary,
      pesantren: {
        nama: settings.nama_pesantren || 'Pondok Pesantren Bettet',
        alamat: settings.alamat_pesantren || '',
        telepon: settings.telepon_pesantren || '',
        logo_url: settings.logo_url || '/img/logo-bettet.png',
        qris_mode: settings.qris_mode || 'simulasi',
        qris_enabled: settings.qris_enabled !== 'false',
        qris_use_unique_code: settings.qris_use_unique_code === 'true'
      }
    };
  }

  return {
    getSettings,
    updateSettings,
    listBillTypes,
    updateBillType,
    listSantri,
    getSantriDetail,
    createSantri,
    updateSantri,
    deleteSantri,
    listTagihan,
    createTagihan,
    generateBulkTagihan,
    updateTagihan,
    deleteTagihan,
    createPembayaran,
    listPembayaran,
    getPembayaranDetail,
    voidPembayaran,
    getDashboard,
    getLaporan,
    getFilterOptions,
    // QRIS
    prepareQrisDraft,
    createQrisTransaction,
    getQrisTransaction,
    listQrisTransactions,
    cancelQrisTransaction,
    settleQrisTransaction,
    matchAndSettleByAmount,
    lookupSantriByNis
  };
}

module.exports = {
  createStore,
  AppError
};
