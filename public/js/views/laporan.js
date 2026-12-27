import { api } from '../api.js';
import { billBadgeHtml, downloadCsv, escapeHtml, formatRupiah } from '../utils.js';

export async function renderLaporan(container, app) {
  const [settings, filters] = await Promise.all([api.getSettings(), api.getFilters()]);
  let state = {
    tahun_ajaran: settings.tahun_ajaran_aktif || '2026/2027',
    dari: '',
    sampai: ''
  };

  async function loadAndRender() {
    const data = await api.getLaporan(state);

    const grandTagihan = data.rekap_jenis.reduce((a, r) => a + r.total_tagihan, 0);
    const grandTerbayar = data.rekap_jenis.reduce((a, r) => a + r.total_terbayar, 0);
    const grandTunggakan = data.rekap_jenis.reduce((a, r) => a + r.total_tunggakan, 0);
    const grandMetode = data.rekap_metode.reduce((a, r) => a + r.total_nominal, 0);

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="toolbar" style="margin-bottom:0;justify-content:space-between">
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <label class="small text-muted">Tahun Ajaran:</label>
            <select class="select" id="lap-tahun">
              ${filters.tahun_ajaran.map((y) => `<option value="${escapeHtml(y)}" ${state.tahun_ajaran === y ? 'selected' : ''}>${escapeHtml(y)}</option>`).join('')}
            </select>
            <label class="small text-muted">Periode Kas (Metode):</label>
            <input type="date" class="input" id="lap-dari" value="${escapeHtml(state.dari)}" />
            <input type="date" class="input" id="lap-sampai" value="${escapeHtml(state.sampai)}" />
          </div>
          <div class="action-row">
            <button class="btn btn-outline btn-sm" id="btn-export-rekap">📥 Ekspor Rekap 5 Tagihan (CSV)</button>
            <button class="btn btn-primary btn-sm" id="btn-export-tunggakan">📥 Ekspor Tunggakan Santri (CSV)</button>
          </div>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px">
        <div class="card-header">
          <div>
            <h2 class="card-title">Rekapitulasi 5 Jenis Tagihan (${escapeHtml(data.tahun_ajaran)})</h2>
            <p class="card-subtitle">Perbandingan target tagihan, realisasi penerimaan, dan sisa piutang</p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Jenis Tagihan</th>
                <th>Siklus</th>
                <th class="money">Item Lunas</th>
                <th class="money">Item Cicilan</th>
                <th class="money">Belum Bayar</th>
                <th class="money">Total Tagihan</th>
                <th class="money">Sudah Masuk</th>
                <th class="money">Tunggakan</th>
              </tr>
            </thead>
            <tbody>
              ${data.rekap_jenis.map((r) => `
                <tr>
                  <td>${billBadgeHtml(r.kode, r.nama, r.warna)}</td>
                  <td class="small text-muted">${escapeHtml(r.siklus)}</td>
                  <td class="money">${r.item_lunas}</td>
                  <td class="money">${r.item_cicilan}</td>
                  <td class="money">${r.item_belum_bayar}</td>
                  <td class="money">${formatRupiah(r.total_tagihan)}</td>
                  <td class="money text-success">${formatRupiah(r.total_terbayar)}</td>
                  <td class="money text-danger">${formatRupiah(r.total_tunggakan)}</td>
                </tr>
              `).join('')}
            </tbody>
            <tfoot>
              <tr>
                <th colspan="5">TOTAL KESELURUHAN</th>
                <th class="money">${formatRupiah(grandTagihan)}</th>
                <th class="money text-success">${formatRupiah(grandTerbayar)}</th>
                <th class="money text-danger">${formatRupiah(grandTunggakan)}</th>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px">
        <div class="card-header">
          <div>
            <h2 class="card-title">Rekap Penerimaan per Metode Pembayaran</h2>
            <p class="card-subtitle">Total kas masuk terverifikasi: <strong>${formatRupiah(grandMetode)}</strong></p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Metode Pembayaran</th>
                <th class="money">Jumlah Transaksi</th>
                <th class="money">Total Nominal Masuk</th>
              </tr>
            </thead>
            <tbody>
              ${data.rekap_metode.length ? data.rekap_metode.map((m) => `
                <tr>
                  <td><strong>${escapeHtml(m.metode_bayar)}</strong></td>
                  <td class="money">${m.jumlah_transaksi}</td>
                  <td class="money text-success">${formatRupiah(m.total_nominal)}</td>
                </tr>
              `).join('') : '<tr><td colspan="3" class="empty-state">Belum ada transaksi masuk pada rentang tanggal ini.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Rincian Tunggakan per Santri (${data.tunggakan_santri.length} Santri)</h2>
            <p class="card-subtitle">Rincian sisa kewajiban per 5 jenis tagihan untuk Tahun Ajaran ${escapeHtml(data.tahun_ajaran)}</p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Santri</th>
                <th>Komplek</th>
                <th class="money">SPP Pondok</th>
                <th class="money">SPP Madrasah</th>
                <th class="money">Uang Cawu</th>
                <th class="money">Uang Gabah</th>
                <th class="money">Uang Akhirussanah</th>
                <th class="money">Total</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${data.tunggakan_santri.length ? data.tunggakan_santri.map((s) => `
                <tr>
                  <td>
                    <div><strong>${escapeHtml(s.nama)}</strong></div>
                    <div class="small text-muted">${escapeHtml(s.nis)}</div>
                  </td>
                  <td class="small">${escapeHtml(s.komplek || '-')}</td>
                  <td class="money">${s.spp_pondok ? formatRupiah(s.spp_pondok) : '-'}</td>
                  <td class="money">${s.spp_madrasah ? formatRupiah(s.spp_madrasah) : '-'}</td>
                  <td class="money">${s.uang_cawu ? formatRupiah(s.uang_cawu) : '-'}</td>
                  <td class="money">${s.uang_gabah ? formatRupiah(s.uang_gabah) : '-'}</td>
                  <td class="money">${s.uang_akhirussanah ? formatRupiah(s.uang_akhirussanah) : '-'}</td>
                  <td class="money text-danger"><strong>${formatRupiah(s.total_tunggakan)}</strong></td>
                  <td><button class="btn btn-primary btn-sm btn-lap-bayar" data-id="${s.id}">Bayar</button></td>
                </tr>
              `).join('') : '<tr><td colspan="9" class="empty-state">Tidak ada tunggakan santri pada tahun ajaran ini.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelector('#lap-tahun').addEventListener('change', (e) => {
      state.tahun_ajaran = e.target.value;
      loadAndRender();
    });
    container.querySelector('#lap-dari').addEventListener('change', (e) => {
      state.dari = e.target.value;
      loadAndRender();
    });
    container.querySelector('#lap-sampai').addEventListener('change', (e) => {
      state.sampai = e.target.value;
      loadAndRender();
    });

    container.querySelector('#btn-export-rekap').addEventListener('click', () => {
      downloadCsv(
        `rekap-5-tagihan-${data.tahun_ajaran.replace('/', '-')}.csv`,
        ['Jenis Tagihan', 'Siklus', 'Lunas', 'Cicilan', 'Belum Bayar', 'Total Tagihan', 'Sudah Masuk', 'Tunggakan'],
        data.rekap_jenis.map((r) => [
          r.nama,
          r.siklus,
          r.item_lunas,
          r.item_cicilan,
          r.item_belum_bayar,
          r.total_tagihan,
          r.total_terbayar,
          r.total_tunggakan
        ])
      );
    });

    container.querySelector('#btn-export-tunggakan').addEventListener('click', () => {
      downloadCsv(
        `tunggakan-santri-${data.tahun_ajaran.replace('/', '-')}.csv`,
        ['NIS', 'Nama Santri', 'Komplek', 'Kamar', 'Wali', 'No HP Wali', 'SPP Pondok', 'SPP Madrasah', 'Uang Cawu', 'Uang Gabah', 'Uang Akhirussanah', 'Total Tunggakan'],
        data.tunggakan_santri.map((s) => [
          s.nis,
          s.nama,
          s.komplek,
          s.kamar,
          s.nama_wali,
          s.no_hp_wali,
          s.spp_pondok,
          s.spp_madrasah,
          s.uang_cawu,
          s.uang_gabah,
          s.uang_akhirussanah,
          s.total_tunggakan
        ])
      );
    });

    container.querySelectorAll('.btn-lap-bayar').forEach((btn) => {
      btn.addEventListener('click', () => {
        app.state.kasirSantriId = Number(btn.dataset.id);
        app.navigate('kasir');
      });
    });
  }

  await loadAndRender();
}
