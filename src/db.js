'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DEFAULT_SETTINGS = [
  ['nama_pesantren', 'Pondok Pesantren Bettet'],
  ['subjudul_pesantren', 'Sistem Informasi Administrasi & Pembayaran Santri'],
  ['alamat_pesantren', 'Bettet, Pamekasan, Jawa Timur'],
  ['telepon_pesantren', '(0324) 321-000'],
  ['tahun_ajaran_aktif', '2026/2027'],
  ['bendahara_default', 'Ust. Ahmad Fauzi'],
  ['catatan_kwitansi', 'Simpan kwitansi ini sebagai bukti pembayaran yang sah. Jazakumullahu khairan.'],
  ['logo_url', '/img/logo-bettet.png'],
  ['qris_enabled', 'true'],
  ['qris_mode', 'simulasi'],
  ['qris_merchant_name', 'PP BETTET'],
  ['qris_merchant_city', 'PAMEKASAN'],
  ['qris_static_payload', ''],
  ['qris_use_unique_code', 'false'],
  ['qris_expiry_minutes', '15'],
  ['qris_webhook_secret', 'bettet-qris-secret-2026'],
  ['midtrans_env', 'sandbox'],
  ['midtrans_server_key', '']
];

const DEFAULT_BILL_TYPES = [
  {
    kode: 'spp_pondok',
    nama: 'SPP Pondok',
    siklus: 'Bulanan',
    nominal_default: 25000,
    keterangan: 'Syahriyah / biaya pembinaan, asrama, dan fasilitas pondok pesantren setiap bulan.',
    warna: 'emerald',
    urutan: 1
  },
  {
    kode: 'spp_madrasah',
    nama: 'SPP Madrasah',
    siklus: 'Bulanan',
    nominal_default: 25000,
    keterangan: 'Biaya pendidikan Madrasah Diniyah / formal pesantren setiap bulan.',
    warna: 'teal',
    urutan: 2
  },
  {
    kode: 'uang_cawu',
    nama: 'Uang Cawu',
    siklus: 'Caturwulan',
    nominal_default: 20000,
    keterangan: 'Biaya ulangan / evaluasi caturwulan (3x cawu per tahun: Cawu 1, Cawu 2, Cawu 3).',
    warna: 'amber',
    urutan: 3
  },
  {
    kode: 'uang_gabah',
    nama: 'Uang Gabah',
    siklus: 'Tahunan',
    nominal_default: 100000,
    keterangan: 'Iuran konsumsi pokok / beras / gabah santri per tahun.',
    warna: 'sky',
    urutan: 4
  },
  {
    kode: 'uang_akhirussanah',
    nama: 'Uang Akhirussanah',
    siklus: 'Tahunan',
    nominal_default: 100000,
    keterangan: 'Iuran tahunan peringatan Haflatul Imtihan / Akhirussanah pesantren.',
    warna: 'indigo',
    urutan: 5
  }
];

function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  initSchema(db);
  seedDefaults(db);
  applyMigrations(db);
  return db;
}

function applyMigrations(db) {
  // Repair invalid non-web path (e.g. local Windows folder path) if stored as logo_url
  const logoRow = db.prepare("SELECT nilai FROM pengaturan WHERE kunci = 'logo_url'").get();
  if (logoRow && !/^(\/|https?:\/\/|data:image\/)/i.test(String(logoRow.nilai).trim())) {
    db.prepare("UPDATE pengaturan SET nilai = '/img/logo-bettet.png' WHERE kunci = 'logo_url'").run();
  }

  // One-time tariff & cycle update to match Pondok Pesantren Bettet standard rates
  const migrated = db.prepare("SELECT nilai FROM pengaturan WHERE kunci = 'tarif_migrated_v2'").get();
  if (!migrated || migrated.nilai !== 'true') {
    const updType = db.prepare(`
      UPDATE jenis_tagihan
      SET siklus = ?, nominal_default = ?, keterangan = ?
      WHERE kode = ?
    `);
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const item of DEFAULT_BILL_TYPES) {
        updType.run(item.siklus, item.nominal_default, item.keterangan, item.kode);
      }
      db.prepare(`
        INSERT INTO pengaturan (kunci, nilai) VALUES ('tarif_migrated_v2', 'true')
        ON CONFLICT(kunci) DO UPDATE SET nilai = 'true'
      `).run();
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pengaturan (
      kunci TEXT PRIMARY KEY,
      nilai TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS jenis_tagihan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kode TEXT NOT NULL UNIQUE,
      nama TEXT NOT NULL,
      siklus TEXT NOT NULL,
      nominal_default INTEGER NOT NULL DEFAULT 0,
      keterangan TEXT NOT NULL DEFAULT '',
      warna TEXT NOT NULL DEFAULT 'emerald',
      urutan INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS santri (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nis TEXT NOT NULL UNIQUE,
      nama TEXT NOT NULL,
      jenis_kelamin TEXT NOT NULL DEFAULT 'Putra',
      komplek TEXT NOT NULL DEFAULT '',
      kamar TEXT NOT NULL DEFAULT '',
      jenjang_madrasah TEXT NOT NULL DEFAULT '',
      kelas_madrasah TEXT NOT NULL DEFAULT '',
      nama_wali TEXT NOT NULL DEFAULT '',
      no_hp_wali TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Aktif',
      catatan TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS tagihan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      santri_id INTEGER NOT NULL REFERENCES santri(id) ON DELETE CASCADE,
      jenis_tagihan_id INTEGER NOT NULL REFERENCES jenis_tagihan(id) ON DELETE RESTRICT,
      tahun_ajaran TEXT NOT NULL,
      periode TEXT NOT NULL,
      deskripsi TEXT NOT NULL DEFAULT '',
      nominal INTEGER NOT NULL,
      terbayar INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'belum_bayar' CHECK (status IN ('belum_bayar', 'cicilan', 'lunas')),
      jatuh_tempo TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(santri_id, jenis_tagihan_id, tahun_ajaran, periode)
    );

    CREATE TABLE IF NOT EXISTS pembayaran (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nomor_kwitansi TEXT NOT NULL UNIQUE,
      santri_id INTEGER NOT NULL REFERENCES santri(id) ON DELETE RESTRICT,
      tanggal_bayar TEXT NOT NULL,
      total_bayar INTEGER NOT NULL,
      metode_bayar TEXT NOT NULL DEFAULT 'Tunai',
      penyetor TEXT NOT NULL DEFAULT '',
      petugas TEXT NOT NULL DEFAULT '',
      catatan TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'berhasil' CHECK (status IN ('berhasil', 'dibatalkan')),
      alasan_batal TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS pembayaran_detail (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pembayaran_id INTEGER NOT NULL REFERENCES pembayaran(id) ON DELETE CASCADE,
      tagihan_id INTEGER NOT NULL REFERENCES tagihan(id) ON DELETE RESTRICT,
      nominal_bayar INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transaksi_qris (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL UNIQUE,
      santri_id INTEGER NOT NULL REFERENCES santri(id) ON DELETE RESTRICT,
      pembayaran_id INTEGER REFERENCES pembayaran(id) ON DELETE SET NULL,
      nominal_tagihan INTEGER NOT NULL,
      kode_unik INTEGER NOT NULL DEFAULT 0,
      total_bayar INTEGER NOT NULL,
      qris_payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'expired', 'cancelled')),
      provider TEXT NOT NULL DEFAULT 'simulasi',
      gateway_ref TEXT NOT NULL DEFAULT '',
      items_json TEXT NOT NULL,
      penyetor TEXT NOT NULL DEFAULT '',
      petugas TEXT NOT NULL DEFAULT '',
      catatan TEXT NOT NULL DEFAULT '',
      expired_at TEXT NOT NULL,
      paid_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_tagihan_santri ON tagihan(santri_id);
    CREATE INDEX IF NOT EXISTS idx_tagihan_jenis ON tagihan(jenis_tagihan_id);
    CREATE INDEX IF NOT EXISTS idx_tagihan_status ON tagihan(status);
    CREATE INDEX IF NOT EXISTS idx_pembayaran_santri ON pembayaran(santri_id);
    CREATE INDEX IF NOT EXISTS idx_pembayaran_tanggal ON pembayaran(tanggal_bayar);
    CREATE INDEX IF NOT EXISTS idx_qris_status ON transaksi_qris(status);
    CREATE INDEX IF NOT EXISTS idx_qris_total ON transaksi_qris(total_bayar);
  `);
}

function seedDefaults(db) {
  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO pengaturan (kunci, nilai) VALUES (?, ?)'
  );
  for (const [kunci, nilai] of DEFAULT_SETTINGS) {
    insertSetting.run(kunci, nilai);
  }

  const insertType = db.prepare(`
    INSERT OR IGNORE INTO jenis_tagihan (kode, nama, siklus, nominal_default, keterangan, warna, urutan)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const item of DEFAULT_BILL_TYPES) {
    insertType.run(
      item.kode,
      item.nama,
      item.siklus,
      item.nominal_default,
      item.keterangan,
      item.warna,
      item.urutan
    );
  }
}

function seedDemoData(db) {
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM santri').get();
  if (countRow.cnt > 0) {
    return false;
  }

  const sampleSantri = [
    ['BT-2026-001', 'Ahmad Zaki Al-Faruq', 'Putra', 'Komplek Al-Hidayah', 'A-01', 'Aliyah', 'XII A', 'H. Abdul Karim', '081234560001', 'Aktif', ''],
    ['BT-2026-002', 'Muhammad Rizky Pratama', 'Putra', 'Komplek Al-Hidayah', 'A-03', 'Tsanawiyah', 'VIII B', 'Bpk. Subhan', '081234560002', 'Aktif', ''],
    ['BT-2026-003', 'Moh. Fajar Ramadhan', 'Putra', 'Komplek Darussalam', 'B-02', 'Tsanawiyah', 'IX A', 'Bpk. Hasyim Asyari', '081234560003', 'Aktif', ''],
    ['BT-2026-004', 'Siti Nur Aisyah', 'Putri', 'Komplek Az-Zahra', 'P-01', 'Aliyah', 'XI IPA', 'Ibu Hj. Fatimah', '081234560004', 'Aktif', ''],
    ['BT-2026-005', 'Naila Khoirunnisa', 'Putri', 'Komplek Az-Zahra', 'P-04', 'Tsanawiyah', 'VII A', 'Bpk. Syafi\'i', '081234560005', 'Aktif', ''],
    ['BT-2026-006', 'Abdullah Hasan', 'Putra', 'Komplek Al-Falah', 'C-02', 'Ibtidaiyah', 'VI A', 'Bpk. Mansur', '081234560006', 'Aktif', ''],
    ['BT-2026-007', 'Dewi Safitri Rahmawati', 'Putri', 'Komplek Khadijah', 'K-02', 'Aliyah', 'X B', 'Ibu Maryam', '081234560007', 'Aktif', ''],
    ['BT-2026-008', 'Lukman Hakim', 'Putra', 'Komplek Darussalam', 'B-05', 'Wustha', 'II', 'Bpk. Ridwan', '081234560008', 'Aktif', '']
  ];

  db.exec('BEGIN IMMEDIATE');
  try {
    const insSantri = db.prepare(`
      INSERT INTO santri (nis, nama, jenis_kelamin, komplek, kamar, jenjang_madrasah, kelas_madrasah, nama_wali, no_hp_wali, status, catatan)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const s of sampleSantri) {
      insSantri.run(...s);
    }

    const santris = db.prepare('SELECT id, nis, nama, nama_wali FROM santri ORDER BY id').all();
    const types = db.prepare('SELECT id, kode, nama, nominal_default FROM jenis_tagihan ORDER BY urutan').all();
    const typeByCode = Object.fromEntries(types.map((t) => [t.kode, t]));

    const insTagihan = db.prepare(`
      INSERT INTO tagihan (santri_id, jenis_tagihan_id, tahun_ajaran, periode, deskripsi, nominal, terbayar, status, jatuh_tempo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const periods = [
      { kode: 'spp_pondok', periode: 'November 2026', jatuhTempo: '2026-11-10', deskripsi: 'SPP Pondok bulan November 2026' },
      { kode: 'spp_pondok', periode: 'Desember 2026', jatuhTempo: '2026-12-10', deskripsi: 'SPP Pondok bulan Desember 2026' },
      { kode: 'spp_madrasah', periode: 'November 2026', jatuhTempo: '2026-11-10', deskripsi: 'SPP Madrasah bulan November 2026' },
      { kode: 'spp_madrasah', periode: 'Desember 2026', jatuhTempo: '2026-12-10', deskripsi: 'SPP Madrasah bulan Desember 2026' },
      { kode: 'uang_cawu', periode: 'Cawu 1 (2026/2027)', jatuhTempo: '2026-10-20', deskripsi: 'Uang Caturwulan / Ulangan 1 Tahun Ajaran 2026/2027' },
      { kode: 'uang_cawu', periode: 'Cawu 2 (2026/2027)', jatuhTempo: '2026-12-20', deskripsi: 'Uang Caturwulan / Ulangan 2 Tahun Ajaran 2026/2027' },
      { kode: 'uang_cawu', periode: 'Cawu 3 (2026/2027)', jatuhTempo: '2027-03-20', deskripsi: 'Uang Caturwulan / Ulangan 3 Tahun Ajaran 2026/2027' },
      { kode: 'uang_gabah', periode: 'Gabah 2026/2027', jatuhTempo: '2027-01-15', deskripsi: 'Uang Gabah tahunan Tahun Ajaran 2026/2027' },
      { kode: 'uang_akhirussanah', periode: 'Akhirussanah 2026/2027', jatuhTempo: '2027-02-15', deskripsi: 'Uang Akhirussanah / Haflatul Imtihan 2026/2027' }
    ];

    for (const s of santris) {
      for (const p of periods) {
        const jt = typeByCode[p.kode];
        insTagihan.run(
          s.id,
          jt.id,
          '2026/2027',
          p.periode,
          p.deskripsi,
          jt.nominal_default,
          0,
          'belum_bayar',
          p.jatuhTempo
        );
      }
    }

    // Add realistic sample payments so dashboard & history show live state immediately
    const insPembayaran = db.prepare(`
      INSERT INTO pembayaran (nomor_kwitansi, santri_id, tanggal_bayar, total_bayar, metode_bayar, penyetor, petugas, catatan, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'berhasil')
    `);
    const insDetail = db.prepare(`
      INSERT INTO pembayaran_detail (pembayaran_id, tagihan_id, nominal_bayar)
      VALUES (?, ?, ?)
    `);
    const updTagihan = db.prepare(`
      UPDATE tagihan
      SET terbayar = ?, status = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `);

    const applySamplePay = (kwitansi, santri, tanggal, metode, items, catatan) => {
      const total = items.reduce((acc, item) => acc + item.bayar, 0);
      const payRes = insPembayaran.run(
        kwitansi,
        santri.id,
        tanggal,
        total,
        metode,
        santri.nama_wali || santri.nama,
        'Ust. Ahmad Fauzi',
        catatan
      );
      const pembayaranId = Number(payRes.lastInsertRowid);
      for (const item of items) {
        insDetail.run(pembayaranId, item.tagihan.id, item.bayar);
        const newTerbayar = item.tagihan.terbayar + item.bayar;
        const newStatus = newTerbayar >= item.tagihan.nominal ? 'lunas' : 'cicilan';
        updTagihan.run(newTerbayar, newStatus, item.tagihan.id);
        item.tagihan.terbayar = newTerbayar;
      }
    };

    const getTagihan = (santriId, kode, periode) => {
      return db.prepare(`
        SELECT t.* FROM tagihan t
        JOIN jenis_tagihan jt ON jt.id = t.jenis_tagihan_id
        WHERE t.santri_id = ? AND jt.kode = ? AND t.periode = ?
      `).get(santriId, kode, periode);
    };

    // Santri 1: Lunas November + Cawu 1 + cicil Gabah & Akhirussanah
    const s1 = santris[0];
    applySamplePay(
      'KWT-20261112-0001',
      s1,
      '2026-11-12 09:15:00',
      'Tunai',
      [
        { tagihan: getTagihan(s1.id, 'spp_pondok', 'November 2026'), bayar: 25000 },
        { tagihan: getTagihan(s1.id, 'spp_madrasah', 'November 2026'), bayar: 25000 },
        { tagihan: getTagihan(s1.id, 'uang_cawu', 'Cawu 1 (2026/2027)'), bayar: 20000 },
        { tagihan: getTagihan(s1.id, 'uang_gabah', 'Gabah 2026/2027'), bayar: 50000 },
        { tagihan: getTagihan(s1.id, 'uang_akhirussanah', 'Akhirussanah 2026/2027'), bayar: 50000 }
      ],
      'Pembayaran bulan November, Cawu 1 & cicilan Gabah/Akhirussanah'
    );

    // Santri 2: Lunas November & Desember SPP + Gabah
    const s2 = santris[1];
    applySamplePay(
      'KWT-20261205-0002',
      s2,
      '2026-12-05 10:30:00',
      'Transfer Bank',
      [
        { tagihan: getTagihan(s2.id, 'spp_pondok', 'November 2026'), bayar: 25000 },
        { tagihan: getTagihan(s2.id, 'spp_pondok', 'Desember 2026'), bayar: 25000 },
        { tagihan: getTagihan(s2.id, 'spp_madrasah', 'November 2026'), bayar: 25000 },
        { tagihan: getTagihan(s2.id, 'uang_gabah', 'Gabah 2026/2027'), bayar: 100000 }
      ],
      'Transfer wali santri via BRI'
    );

    // Santri 4: Lunas semua tagihan November + Cawu 1 + Gabah + Akhirussanah
    const s4 = santris[3];
    applySamplePay(
      'KWT-20261218-0003',
      s4,
      '2026-12-18 14:20:00',
      'QRIS',
      [
        { tagihan: getTagihan(s4.id, 'spp_pondok', 'November 2026'), bayar: 25000 },
        { tagihan: getTagihan(s4.id, 'spp_madrasah', 'November 2026'), bayar: 25000 },
        { tagihan: getTagihan(s4.id, 'uang_cawu', 'Cawu 1 (2026/2027)'), bayar: 20000 },
        { tagihan: getTagihan(s4.id, 'uang_gabah', 'Gabah 2026/2027'), bayar: 100000 },
        { tagihan: getTagihan(s4.id, 'uang_akhirussanah', 'Akhirussanah 2026/2027'), bayar: 100000 }
      ],
      'Pelunasan Akhirussanah, Gabah, Cawu 1, dan tagihan November'
    );

    // Santri 5: Pembayaran hari ini
    const s5 = santris[4];
    applySamplePay(
      'KWT-20261224-0004',
      s5,
      '2026-12-24 08:45:00',
      'Tunai',
      [
        { tagihan: getTagihan(s5.id, 'spp_pondok', 'November 2026'), bayar: 25000 },
        { tagihan: getTagihan(s5.id, 'spp_madrasah', 'November 2026'), bayar: 25000 }
      ],
      'Dibayar di loket putri'
    );

    db.exec('COMMIT');
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

module.exports = {
  openDatabase,
  seedDemoData,
  DEFAULT_BILL_TYPES,
  DEFAULT_SETTINGS
};
