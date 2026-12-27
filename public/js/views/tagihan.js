import { api } from '../api.js';
import {
  billBadgeHtml,
  closeModal,
  escapeHtml,
  formatRupiah,
  openModal,
  showToast,
  statusBadgeHtml
} from '../utils.js';

function suggestedPeriod(kode, tahunAjaran) {
  const now = new Date();
  const bulan = now.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  switch (kode) {
    case 'spp_pondok':
    case 'spp_madrasah':
      return bulan.charAt(0).toUpperCase() + bulan.slice(1);
    case 'uang_cawu':
      return `Cawu 1 (${tahunAjaran})`;
    case 'uang_gabah':
      return `Gabah ${tahunAjaran}`;
    case 'uang_akhirussanah':
      return `Akhirussanah ${tahunAjaran}`;
    default:
      return bulan;
  }
}

export async function openBulkTagihanModal(onDone) {
  const [billTypes, settings, filters] = await Promise.all([
    api.getBillTypes(),
    api.getSettings(),
    api.getFilters()
  ]);

  const tahunAktif = settings.tahun_ajaran_aktif || '2026/2027';
  const firstType = billTypes[0];

  const body = openModal('Buat Tagihan Massal (Generate Otomatis)', `
    <form id="bulk-tagihan-form">
      <div class="form-grid">
        <div class="form-group">
          <label class="form-label" for="bulk-jenis">Jenis Tagihan (5 Kategori)</label>
          <select class="select" id="bulk-jenis" name="jenis_kode" required>
            ${billTypes.map((jt) => `<option value="${escapeHtml(jt.kode)}" data-nominal="${jt.nominal_default}">${escapeHtml(jt.nama)} (${escapeHtml(jt.siklus)})</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="bulk-tahun">Tahun Ajaran</label>
          <input class="input" id="bulk-tahun" name="tahun_ajaran" value="${escapeHtml(tahunAktif)}" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="bulk-periode">Periode Tagihan</label>
          <input class="input" id="bulk-periode" name="periode" value="${escapeHtml(suggestedPeriod(firstType.kode, tahunAktif))}" required />
          <span class="form-hint">Contoh: Januari 2027, Cawu 1/2/3 (2026/2027), Gabah 2026/2027, Akhirussanah 2026/2027</span>
        </div>
        <div class="form-group">
          <label class="form-label" for="bulk-nominal">Nominal per Santri (Rp)</label>
          <input type="number" class="input" id="bulk-nominal" name="nominal" min="1000" value="${firstType.nominal_default}" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="bulk-komplek">Filter Komplek (Opsional)</label>
          <select class="select" id="bulk-komplek" name="komplek">
            <option value="">Semua Komplek Aktif</option>
            ${filters.komplek.map((k) => `<option value="${escapeHtml(k)}">${escapeHtml(k)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="bulk-jenjang">Filter Jenjang Madrasah (Opsional)</label>
          <select class="select" id="bulk-jenjang" name="jenjang_madrasah">
            <option value="">Semua Jenjang</option>
            ${filters.jenjang.map((j) => `<option value="${escapeHtml(j)}">${escapeHtml(j)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="bulk-tempo">Jatuh Tempo (Opsional)</label>
          <input type="date" class="input" id="bulk-tempo" name="jatuh_tempo" />
        </div>
        <div class="form-group">
          <label class="form-label" for="bulk-deskripsi">Keterangan Tagihan</label>
          <input class="input" id="bulk-deskripsi" name="deskripsi" placeholder="Otomatis dari jenis & periode jika kosong" />
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" id="bulk-cancel">Batal</button>
        <button type="submit" class="btn btn-primary">Generate Tagihan</button>
      </div>
    </form>
  `);

  const jenisSelect = body.querySelector('#bulk-jenis');
  const tahunInput = body.querySelector('#bulk-tahun');
  const periodeInput = body.querySelector('#bulk-periode');
  const nominalInput = body.querySelector('#bulk-nominal');

  jenisSelect.addEventListener('change', () => {
    const opt = jenisSelect.selectedOptions[0];
    nominalInput.value = opt.dataset.nominal || '';
    periodeInput.value = suggestedPeriod(jenisSelect.value, tahunInput.value);
  });

  body.querySelector('#bulk-cancel').addEventListener('click', closeModal);
  body.querySelector('#bulk-tagihan-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await api.generateBulkTagihan({
        jenis_kode: fd.get('jenis_kode'),
        tahun_ajaran: fd.get('tahun_ajaran'),
        periode: fd.get('periode'),
        nominal: Number(fd.get('nominal')),
        komplek: fd.get('komplek'),
        jenjang_madrasah: fd.get('jenjang_madrasah'),
        jatuh_tempo: fd.get('jatuh_tempo'),
        deskripsi: fd.get('deskripsi')
      });
      closeModal();
      showToast(`Tagihan ${res.jenis} dibuat untuk ${res.created} santri (${res.skipped} dilewati karena sudah ada).`);
      if (onDone) await onDone();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

export async function renderTagihan(container, app) {
  const [billTypes, settings, filters, santriList] = await Promise.all([
    api.getBillTypes(),
    api.getSettings(),
    api.getFilters(),
    api.listSantri()
  ]);

  let state = {
    jenis_kode: app.state.tagihanJenisKode || '',
    status: 'aktif',
    tahun_ajaran: settings.tahun_ajaran_aktif || '',
    q: ''
  };
  app.state.tagihanJenisKode = '';

  async function loadAndRender() {
    const rows = await api.listTagihan(state);
    const totalNominal = rows.reduce((a, r) => a + r.nominal, 0);
    const totalTerbayar = rows.reduce((a, r) => a + r.terbayar, 0);
    const totalSisa = rows.reduce((a, r) => a + r.sisa, 0);

    container.innerHTML = `
      <div class="pill-tabs">
        <button class="pill-tab ${state.jenis_kode === '' ? 'active' : ''}" data-kode="">Semua Jenis Tagihan</button>
        ${billTypes.map((jt) => `
          <button class="pill-tab ${state.jenis_kode === jt.kode ? 'active' : ''}" data-kode="${escapeHtml(jt.kode)}">
            ${escapeHtml(jt.nama)}
          </button>
        `).join('')}
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Daftar Tagihan Santri</h2>
            <p class="card-subtitle">
              Menampilkan ${rows.length} tagihan • Total: <strong>${formatRupiah(totalNominal)}</strong> •
              Terbayar: <strong class="text-success">${formatRupiah(totalTerbayar)}</strong> •
              Sisa: <strong class="text-danger">${formatRupiah(totalSisa)}</strong>
            </p>
          </div>
          <div class="action-row">
            <button class="btn btn-outline" id="btn-add-single-tagihan">+ Tagihan Satuan</button>
            <button class="btn btn-primary" id="btn-open-bulk-tagihan">+ Generate Massal</button>
          </div>
        </div>

        <div class="toolbar">
          <input type="search" class="input search-input" id="tagihan-search"
            placeholder="Cari NIS, nama santri, atau periode..." value="${escapeHtml(state.q)}" />
          <select class="select" id="tagihan-status">
            <option value="" ${state.status === '' ? 'selected' : ''}>Semua Status</option>
            <option value="aktif" ${state.status === 'aktif' ? 'selected' : ''}>Belum Lunas (Semua)</option>
            <option value="belum_bayar" ${state.status === 'belum_bayar' ? 'selected' : ''}>Belum Bayar</option>
            <option value="cicilan" ${state.status === 'cicilan' ? 'selected' : ''}>Cicilan</option>
            <option value="lunas" ${state.status === 'lunas' ? 'selected' : ''}>Lunas</option>
          </select>
          <select class="select" id="tagihan-tahun">
            <option value="">Semua Tahun Ajaran</option>
            ${filters.tahun_ajaran.map((y) => `<option value="${escapeHtml(y)}" ${state.tahun_ajaran === y ? 'selected' : ''}>${escapeHtml(y)}</option>`).join('')}
          </select>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Santri</th>
                <th>Jenis Tagihan</th>
                <th>Periode &amp; Tahun</th>
                <th class="money">Nominal</th>
                <th class="money">Terbayar</th>
                <th class="money">Sisa</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${rows.length ? rows.map((t) => `
                <tr>
                  <td>
                    <div><strong>${escapeHtml(t.santri_nama)}</strong></div>
                    <div class="small text-muted">${escapeHtml(t.santri_nis)} • ${escapeHtml(t.santri_komplek || '-')}</div>
                  </td>
                  <td>${billBadgeHtml(t.jenis_kode, t.jenis_nama, t.jenis_warna)}</td>
                  <td>
                    <div><strong>${escapeHtml(t.periode)}</strong></div>
                    <div class="small text-muted">${escapeHtml(t.tahun_ajaran)}</div>
                  </td>
                  <td class="money">${formatRupiah(t.nominal)}</td>
                  <td class="money text-success">${formatRupiah(t.terbayar)}</td>
                  <td class="money ${t.sisa > 0 ? 'text-danger' : ''}">${formatRupiah(t.sisa)}</td>
                  <td>${statusBadgeHtml(t.status)}</td>
                  <td>
                    <div class="action-row">
                      ${t.status !== 'lunas' ? `<button class="btn btn-primary btn-sm btn-pay-now" data-santri="${t.santri_id}">Bayar</button>` : ''}
                      <button class="btn btn-outline btn-sm btn-edit-tagihan" data-id="${t.id}">Ubah</button>
                      ${t.terbayar === 0 ? `<button class="btn btn-danger-outline btn-sm btn-del-tagihan" data-id="${t.id}">Hapus</button>` : ''}
                    </div>
                  </td>
                </tr>
              `).join('') : '<tr><td colspan="8" class="empty-state">Tidak ada tagihan yang sesuai dengan filter.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelectorAll('.pill-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.jenis_kode = tab.dataset.kode;
        loadAndRender();
      });
    });

    const searchInput = container.querySelector('#tagihan-search');
    let searchTimer = null;
    searchInput.addEventListener('input', (e) => {
      state.q = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => loadAndRender(), 200);
    });

    container.querySelector('#tagihan-status').addEventListener('change', (e) => {
      state.status = e.target.value;
      loadAndRender();
    });

    container.querySelector('#tagihan-tahun').addEventListener('change', (e) => {
      state.tahun_ajaran = e.target.value;
      loadAndRender();
    });

    container.querySelector('#btn-open-bulk-tagihan').addEventListener('click', () => {
      openBulkTagihanModal(loadAndRender);
    });

    container.querySelector('#btn-add-single-tagihan').addEventListener('click', () => {
      const firstType = billTypes[0];
      const body = openModal('Tambah Tagihan Satuan', `
        <form id="single-tagihan-form">
          <div class="form-grid">
            <div class="form-group full">
              <label class="form-label" for="sg-santri">Santri</label>
              <select class="select" id="sg-santri" name="santri_id" required>
                ${santriList.map((s) => `<option value="${s.id}">${escapeHtml(s.nis)} — ${escapeHtml(s.nama)} (${escapeHtml(s.komplek || '-')})</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="sg-jenis">Jenis Tagihan</label>
              <select class="select" id="sg-jenis" name="jenis_kode" required>
                ${billTypes.map((jt) => `<option value="${escapeHtml(jt.kode)}" data-nominal="${jt.nominal_default}">${escapeHtml(jt.nama)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="sg-tahun">Tahun Ajaran</label>
              <input class="input" id="sg-tahun" name="tahun_ajaran" value="${escapeHtml(settings.tahun_ajaran_aktif || '2026/2027')}" required />
            </div>
            <div class="form-group">
              <label class="form-label" for="sg-periode">Periode</label>
              <input class="input" id="sg-periode" name="periode" value="${escapeHtml(suggestedPeriod(firstType.kode, settings.tahun_ajaran_aktif || '2026/2027'))}" required />
            </div>
            <div class="form-group">
              <label class="form-label" for="sg-nominal">Nominal (Rp)</label>
              <input type="number" class="input" id="sg-nominal" name="nominal" min="1000" value="${firstType.nominal_default}" required />
            </div>
          </div>
          <div class="form-actions">
            <button type="button" class="btn btn-outline" id="sg-cancel">Batal</button>
            <button type="submit" class="btn btn-primary">Simpan Tagihan</button>
          </div>
        </form>
      `);

      const jtSelect = body.querySelector('#sg-jenis');
      const nomInp = body.querySelector('#sg-nominal');
      const perInp = body.querySelector('#sg-periode');
      const thnInp = body.querySelector('#sg-tahun');
      jtSelect.addEventListener('change', () => {
        nomInp.value = jtSelect.selectedOptions[0].dataset.nominal || '';
        perInp.value = suggestedPeriod(jtSelect.value, thnInp.value);
      });
      body.querySelector('#sg-cancel').addEventListener('click', closeModal);
      body.querySelector('#single-tagihan-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await api.createTagihan({
            santri_id: Number(fd.get('santri_id')),
            jenis_kode: fd.get('jenis_kode'),
            tahun_ajaran: fd.get('tahun_ajaran'),
            periode: fd.get('periode'),
            nominal: Number(fd.get('nominal'))
          });
          closeModal();
          showToast('Tagihan berhasil ditambahkan.');
          await loadAndRender();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('.btn-pay-now').forEach((btn) => {
      btn.addEventListener('click', () => {
        app.state.kasirSantriId = Number(btn.dataset.santri);
        app.navigate('kasir');
      });
    });

    container.querySelectorAll('.btn-edit-tagihan').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = rows.find((r) => r.id === Number(btn.dataset.id));
        if (!item) return;
        const body = openModal(`Ubah Tagihan — ${item.santri_nama}`, `
          <form id="edit-tagihan-form">
            <div class="form-grid">
              <div class="form-group full">
                <label class="form-label">Jenis Tagihan</label>
                <div>${billBadgeHtml(item.jenis_kode, item.jenis_nama, item.jenis_warna)}</div>
              </div>
              <div class="form-group">
                <label class="form-label" for="et-periode">Periode</label>
                <input class="input" id="et-periode" name="periode" value="${escapeHtml(item.periode)}" required />
              </div>
              <div class="form-group">
                <label class="form-label" for="et-nominal">Nominal (Rp)</label>
                <input type="number" class="input" id="et-nominal" name="nominal" min="${Math.max(1000, item.terbayar)}" value="${item.nominal}" required />
                ${item.terbayar > 0 ? `<span class="form-hint">Minimal ${formatRupiah(item.terbayar)} (sudah terbayar)</span>` : ''}
              </div>
              <div class="form-group full">
                <label class="form-label" for="et-deskripsi">Keterangan</label>
                <input class="input" id="et-deskripsi" name="deskripsi" value="${escapeHtml(item.deskripsi)}" />
              </div>
            </div>
            <div class="form-actions">
              <button type="button" class="btn btn-outline" id="et-cancel">Batal</button>
              <button type="submit" class="btn btn-primary">Simpan Perubahan</button>
            </div>
          </form>
        `);
        body.querySelector('#et-cancel').addEventListener('click', closeModal);
        body.querySelector('#edit-tagihan-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            await api.updateTagihan(item.id, {
              periode: fd.get('periode'),
              nominal: Number(fd.get('nominal')),
              deskripsi: fd.get('deskripsi')
            });
            closeModal();
            showToast('Tagihan diperbarui.');
            await loadAndRender();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    });

    container.querySelectorAll('.btn-del-tagihan').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm('Hapus tagihan ini?')) return;
        try {
          await api.deleteTagihan(Number(btn.dataset.id));
          showToast('Tagihan dihapus.');
          await loadAndRender();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  await loadAndRender();
}
