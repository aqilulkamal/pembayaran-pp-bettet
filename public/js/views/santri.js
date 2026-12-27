import { api } from '../api.js';
import {
  billBadgeHtml,
  closeModal,
  escapeHtml,
  formatRupiah,
  formatTanggal,
  openModal,
  showToast,
  statusBadgeHtml
} from '../utils.js';
import { openReceiptModal, printSantriStatement } from '../components/receipt.js';

function openSantriFormModal(santri, onSaved) {
  const isEdit = Boolean(santri);
  const s = santri || {
    nis: '',
    nama: '',
    jenis_kelamin: 'Putra',
    komplek: '',
    kamar: '',
    jenjang_madrasah: 'Tsanawiyah',
    kelas_madrasah: '',
    nama_wali: '',
    no_hp_wali: '',
    status: 'Aktif',
    catatan: ''
  };

  const body = openModal(isEdit ? `Edit Santri — ${s.nama}` : 'Tambah Santri Baru', `
    <form id="santri-form">
      <div class="form-grid">
        <div class="form-group">
          <label class="form-label" for="st-nis">NIS (Nomor Induk Santri)</label>
          <input class="input" id="st-nis" name="nis" value="${escapeHtml(s.nis)}" placeholder="Misal: BT-2026-009" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="st-nama">Nama Lengkap Santri</label>
          <input class="input" id="st-nama" name="nama" value="${escapeHtml(s.nama)}" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="st-jk">Jenis Kelamin</label>
          <select class="select" id="st-jk" name="jenis_kelamin">
            <option value="Putra" ${s.jenis_kelamin === 'Putra' ? 'selected' : ''}>Putra</option>
            <option value="Putri" ${s.jenis_kelamin === 'Putri' ? 'selected' : ''}>Putri</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="st-status">Status Santri</label>
          <select class="select" id="st-status" name="status">
            <option value="Aktif" ${s.status === 'Aktif' ? 'selected' : ''}>Aktif</option>
            <option value="Cuti" ${s.status === 'Cuti' ? 'selected' : ''}>Cuti</option>
            <option value="Boyong/Alumni" ${s.status === 'Boyong/Alumni' ? 'selected' : ''}>Boyong/Alumni</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="st-komplek">Komplek / Asrama</label>
          <input class="input" id="st-komplek" name="komplek" value="${escapeHtml(s.komplek)}" placeholder="Misal: Komplek Al-Hidayah" />
        </div>
        <div class="form-group">
          <label class="form-label" for="st-kamar">Kamar</label>
          <input class="input" id="st-kamar" name="kamar" value="${escapeHtml(s.kamar)}" placeholder="Misal: A-01" />
        </div>
        <div class="form-group">
          <label class="form-label" for="st-jenjang">Jenjang Madrasah</label>
          <select class="select" id="st-jenjang" name="jenjang_madrasah">
            ${['Ibtidaiyah', 'Wustha', 'Tsanawiyah', 'Aliyah', 'Ulya', 'Takhasus'].map((j) => `
              <option value="${j}" ${s.jenjang_madrasah === j ? 'selected' : ''}>${j}</option>
            `).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="st-kelas">Kelas Madrasah</label>
          <input class="input" id="st-kelas" name="kelas_madrasah" value="${escapeHtml(s.kelas_madrasah)}" placeholder="Misal: VIII A" />
        </div>
        <div class="form-group">
          <label class="form-label" for="st-wali">Nama Wali Santri</label>
          <input class="input" id="st-wali" name="nama_wali" value="${escapeHtml(s.nama_wali)}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="st-hp">No. HP / WhatsApp Wali</label>
          <input class="input" id="st-hp" name="no_hp_wali" value="${escapeHtml(s.no_hp_wali)}" placeholder="08..." />
        </div>
        <div class="form-group full">
          <label class="form-label" for="st-catatan">Catatan</label>
          <input class="input" id="st-catatan" name="catatan" value="${escapeHtml(s.catatan)}" />
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" id="st-cancel">Batal</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Simpan Perubahan' : 'Tambah Santri'}</button>
      </div>
    </form>
  `);

  body.querySelector('#st-cancel').addEventListener('click', closeModal);
  body.querySelector('#santri-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = Object.fromEntries(fd.entries());
    try {
      if (isEdit) {
        await api.updateSantri(s.id, payload);
        showToast('Data santri berhasil diperbarui.');
      } else {
        await api.createSantri(payload);
        showToast('Santri baru berhasil ditambahkan.');
      }
      closeModal();
      if (onSaved) await onSaved();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

async function openSantriDetailModal(santriId, app) {
  try {
    const [detail, settings] = await Promise.all([
      api.getSantriDetail(santriId),
      api.getSettings()
    ]);
    const { santri, tagihan, pembayaran, summary } = detail;

    const body = openModal(`Profil & Tagihan — ${santri.nama}`, `
      <div class="selected-santri-banner">
        <div>
          <div style="font-size:16px;font-weight:700">${escapeHtml(santri.nama)} (${escapeHtml(santri.nis)})</div>
          <div class="small text-muted">
            ${escapeHtml(santri.jenis_kelamin)} • ${escapeHtml(santri.komplek || '-')} ${santri.kamar ? `/ ${escapeHtml(santri.kamar)}` : ''} •
            ${escapeHtml(santri.jenjang_madrasah || '-')} ${escapeHtml(santri.kelas_madrasah || '')}
          </div>
          <div class="small text-muted">Wali: ${escapeHtml(santri.nama_wali || '-')} (${escapeHtml(santri.no_hp_wali || '-')})</div>
        </div>
        <div style="text-align:right">
          <div class="small text-muted">Sisa Tunggakan</div>
          <div style="font-size:18px;font-weight:800" class="${summary.total_tunggakan > 0 ? 'text-danger' : 'text-success'}">
            ${formatRupiah(summary.total_tunggakan)}
          </div>
        </div>
      </div>

      <div class="action-row" style="margin-bottom:14px;justify-content:flex-end">
        <button type="button" class="btn btn-outline btn-sm" id="btn-print-kartu">🖨️ Cetak Kartu Tunggakan</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-detail-kasir">💳 Bayar di Kasir</button>
      </div>

      <h3 style="margin:0 0 8px;font-size:14px">Daftar Tagihan (5 Jenis Tagihan)</h3>
      <div class="table-wrap" style="margin-bottom:16px">
        <table>
          <thead>
            <tr>
              <th>Jenis</th>
              <th>Periode</th>
              <th class="money">Nominal</th>
              <th class="money">Terbayar</th>
              <th class="money">Sisa</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${tagihan.length ? tagihan.map((t) => `
              <tr>
                <td>${billBadgeHtml(t.jenis_kode, t.jenis_nama, t.jenis_warna)}</td>
                <td>${escapeHtml(t.periode)} <span class="small text-muted">(${escapeHtml(t.tahun_ajaran)})</span></td>
                <td class="money">${formatRupiah(t.nominal)}</td>
                <td class="money text-success">${formatRupiah(t.terbayar)}</td>
                <td class="money ${t.sisa > 0 ? 'text-danger' : ''}">${formatRupiah(t.sisa)}</td>
                <td>${statusBadgeHtml(t.status)}</td>
              </tr>
            `).join('') : '<tr><td colspan="6" class="empty-state">Belum ada tagihan tercatat.</td></tr>'}
          </tbody>
        </table>
      </div>

      <h3 style="margin:0 0 8px;font-size:14px">Riwayat Pembayaran Santri</h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>No. Kwitansi</th>
              <th>Tanggal</th>
              <th>Metode</th>
              <th class="money">Total</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${pembayaran.length ? pembayaran.map((p) => `
              <tr>
                <td><strong>${escapeHtml(p.nomor_kwitansi)}</strong></td>
                <td class="small">${escapeHtml(formatTanggal(p.tanggal_bayar, true))}</td>
                <td>${escapeHtml(p.metode_bayar)}</td>
                <td class="money"><strong>${formatRupiah(p.total_bayar)}</strong></td>
                <td>${statusBadgeHtml(p.status)}</td>
                <td><button type="button" class="btn btn-outline btn-sm btn-open-kwt" data-id="${p.id}">Kwitansi</button></td>
              </tr>
            `).join('') : '<tr><td colspan="6" class="empty-state">Belum ada riwayat pembayaran.</td></tr>'}
          </tbody>
        </table>
      </div>
    `, { wide: true });

    body.querySelector('#btn-print-kartu').addEventListener('click', () => {
      printSantriStatement(detail, settings);
    });
    body.querySelector('#btn-detail-kasir').addEventListener('click', () => {
      closeModal();
      app.state.kasirSantriId = santri.id;
      app.navigate('kasir');
    });
    body.querySelectorAll('.btn-open-kwt').forEach((btn) => {
      btn.addEventListener('click', () => openReceiptModal(Number(btn.dataset.id)));
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

export async function renderSantri(container, app) {
  const filters = await api.getFilters();
  let state = { q: '', status: '', komplek: '', jenjang_madrasah: '' };

  async function loadAndRender() {
    const list = await api.listSantri(state);
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Direktori Data Santri</h2>
            <p class="card-subtitle">Total ${list.length} santri ditampilkan beserta ringkasan tunggakannya</p>
          </div>
          <button class="btn btn-primary" id="btn-add-santri">+ Tambah Santri</button>
        </div>

        <div class="toolbar">
          <input type="search" class="input search-input" id="santri-search"
            placeholder="Cari NIS, nama santri, komplek, atau nama wali..." value="${escapeHtml(state.q)}" />
          <select class="select" id="santri-status">
            <option value="">Semua Status</option>
            <option value="Aktif" ${state.status === 'Aktif' ? 'selected' : ''}>Aktif</option>
            <option value="Cuti" ${state.status === 'Cuti' ? 'selected' : ''}>Cuti</option>
            <option value="Boyong/Alumni" ${state.status === 'Boyong/Alumni' ? 'selected' : ''}>Boyong/Alumni</option>
          </select>
          <select class="select" id="santri-komplek">
            <option value="">Semua Komplek</option>
            ${filters.komplek.map((k) => `<option value="${escapeHtml(k)}" ${state.komplek === k ? 'selected' : ''}>${escapeHtml(k)}</option>`).join('')}
          </select>
          <select class="select" id="santri-jenjang">
            <option value="">Semua Jenjang</option>
            ${filters.jenjang.map((j) => `<option value="${escapeHtml(j)}" ${state.jenjang_madrasah === j ? 'selected' : ''}>${escapeHtml(j)}</option>`).join('')}
          </select>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>NIS &amp; Nama Santri</th>
                <th>Asrama / Kamar</th>
                <th>Madrasah</th>
                <th>Wali Santri</th>
                <th class="money">Tunggakan Aktif</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${list.length ? list.map((s) => `
                <tr>
                  <td>
                    <div><strong>${escapeHtml(s.nama)}</strong></div>
                    <div class="small text-muted">${escapeHtml(s.nis)} • ${escapeHtml(s.jenis_kelamin)}</div>
                  </td>
                  <td class="small">
                    <div>${escapeHtml(s.komplek || '-')}</div>
                    <div class="text-muted">${s.kamar ? `Kamar ${escapeHtml(s.kamar)}` : '-'}</div>
                  </td>
                  <td class="small">
                    <div>${escapeHtml(s.jenjang_madrasah || '-')}</div>
                    <div class="text-muted">${s.kelas_madrasah ? `Kelas ${escapeHtml(s.kelas_madrasah)}` : '-'}</div>
                  </td>
                  <td class="small">
                    <div>${escapeHtml(s.nama_wali || '-')}</div>
                    <div class="text-muted">${escapeHtml(s.no_hp_wali || '')}</div>
                  </td>
                  <td class="money ${s.total_tunggakan > 0 ? 'text-danger' : 'text-success'}">
                    ${s.total_tunggakan > 0 ? formatRupiah(s.total_tunggakan) : 'Lunas'}
                  </td>
                  <td>${statusBadgeHtml(s.status)}</td>
                  <td>
                    <div class="action-row">
                      <button class="btn btn-outline btn-sm btn-detail-santri" data-id="${s.id}">Detail</button>
                      <button class="btn btn-primary btn-sm btn-kasir-santri" data-id="${s.id}">Bayar</button>
                      <button class="btn btn-outline btn-sm btn-edit-santri" data-id="${s.id}">Edit</button>
                      <button class="btn btn-danger-outline btn-sm btn-del-santri" data-id="${s.id}">Hapus</button>
                    </div>
                  </td>
                </tr>
              `).join('') : '<tr><td colspan="7" class="empty-state">Tidak ada data santri.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelector('#btn-add-santri').addEventListener('click', () => {
      openSantriFormModal(null, loadAndRender);
    });

    let timer = null;
    container.querySelector('#santri-search').addEventListener('input', (e) => {
      state.q = e.target.value;
      clearTimeout(timer);
      timer = setTimeout(loadAndRender, 200);
    });

    container.querySelector('#santri-status').addEventListener('change', (e) => {
      state.status = e.target.value;
      loadAndRender();
    });
    container.querySelector('#santri-komplek').addEventListener('change', (e) => {
      state.komplek = e.target.value;
      loadAndRender();
    });
    container.querySelector('#santri-jenjang').addEventListener('change', (e) => {
      state.jenjang_madrasah = e.target.value;
      loadAndRender();
    });

    container.querySelectorAll('.btn-detail-santri').forEach((btn) => {
      btn.addEventListener('click', () => openSantriDetailModal(Number(btn.dataset.id), app));
    });
    container.querySelectorAll('.btn-kasir-santri').forEach((btn) => {
      btn.addEventListener('click', () => {
        app.state.kasirSantriId = Number(btn.dataset.id);
        app.navigate('kasir');
      });
    });
    container.querySelectorAll('.btn-edit-santri').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = list.find((item) => item.id === Number(btn.dataset.id));
        if (s) openSantriFormModal(s, loadAndRender);
      });
    });
    container.querySelectorAll('.btn-del-santri').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm('Hapus data santri ini beserta tagihan yang belum dibayar?')) return;
        try {
          await api.deleteSantri(Number(btn.dataset.id));
          showToast('Data santri dihapus.');
          await loadAndRender();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  await loadAndRender();
}
