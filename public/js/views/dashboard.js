import { api } from '../api.js';
import { billBadgeHtml, escapeHtml, formatRupiah, formatTanggal, showToast } from '../utils.js';
import { openReceiptModal } from '../components/receipt.js';

export async function renderDashboard(container, app) {
  let selectedYear = app.state.dashboardYear || '';
  const data = await api.getDashboard(selectedYear);
  app.state.dashboardYear = data.tahun_ajaran;

  const totalTagihan = data.ringkasan_tagihan.total_tagihan || 0;
  const totalTerbayar = data.ringkasan_tagihan.total_terbayar || 0;
  const persenLunas = totalTagihan > 0 ? Math.round((totalTerbayar / totalTagihan) * 100) : 0;

  container.innerHTML = `
    <div class="toolbar" style="justify-content:space-between">
      <div class="text-muted small">
        Ringkasan keuangan Pondok Pesantren Bettet untuk Tahun Ajaran <strong>${escapeHtml(data.tahun_ajaran)}</strong>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <label class="small text-muted" for="dash-year">Tahun Ajaran:</label>
        <select class="select" id="dash-year" style="width:auto">
          ${data.tahun_ajaran_list.map((y) => `<option value="${escapeHtml(y)}" ${y === data.tahun_ajaran ? 'selected' : ''}>${escapeHtml(y)}</option>`).join('')}
        </select>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card kpi-highlight">
        <div class="kpi-label">Pemasukan Hari Ini</div>
        <div class="kpi-value">${formatRupiah(data.pemasukan_hari_ini.total)}</div>
        <div class="kpi-meta">${data.pemasukan_hari_ini.jumlah} transaksi masuk hari ini</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Pemasukan Bulan Ini</div>
        <div class="kpi-value">${formatRupiah(data.pemasukan_bulan_ini.total)}</div>
        <div class="kpi-meta">${data.pemasukan_bulan_ini.jumlah} transaksi berhasil</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Total Tunggakan Aktif</div>
        <div class="kpi-value text-danger">${formatRupiah(data.ringkasan_tagihan.total_tunggakan)}</div>
        <div class="kpi-meta">Realisasi pelunasan ${persenLunas}% dari ${formatRupiah(totalTagihan)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Santri Aktif</div>
        <div class="kpi-value">${data.santri.santri_aktif || 0} <span class="small text-muted" style="font-weight:500">/ ${data.santri.total_santri || 0}</span></div>
        <div class="kpi-meta">Terdaftar dalam sistem pembayaran</div>
      </div>
    </div>

    <div class="card" style="margin-bottom:18px">
      <div class="card-header">
        <div>
          <h2 class="card-title">Ringkasan 5 Jenis Tagihan Pesantren</h2>
          <p class="card-subtitle">SPP Pondok, SPP Madrasah, Uang Cawu, Uang Gabah, dan Uang Akhirussanah (${escapeHtml(data.tahun_ajaran)})</p>
        </div>
        <button class="btn btn-soft btn-sm" id="btn-dash-to-tagihan">Kelola Semua Tagihan →</button>
      </div>
      <div class="bill-cards-grid" style="margin-bottom:0">
        ${data.per_jenis.map((j) => {
          const pct = j.total_tagihan > 0 ? Math.round((j.total_terbayar / j.total_tagihan) * 100) : 0;
          return `
            <div class="bill-stat-card">
              <div class="bill-stat-top">
                ${billBadgeHtml(j.kode, j.nama, j.warna)}
                <span class="small text-muted">${escapeHtml(j.siklus)}</span>
              </div>
              <div>
                <div class="small text-muted">Sudah Terbayar</div>
                <div class="bill-stat-amount text-success">${formatRupiah(j.total_terbayar)}</div>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${pct}%"></div>
              </div>
              <div style="display:flex;justify-content:space-between" class="small text-muted">
                <span>Sisa: <strong>${formatRupiah(j.total_tunggakan)}</strong></span>
                <span>${pct}%</span>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;padding-top:4px;border-top:1px solid var(--border)">
                <span class="small text-muted">${j.jumlah_lunas}/${j.jumlah_tagihan} lunas</span>
                <button class="btn btn-outline btn-sm btn-filter-jenis" data-kode="${escapeHtml(j.kode)}">Lihat</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <div class="two-col">
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Transaksi Pembayaran Terbaru</h2>
            <p class="card-subtitle">Pembayaran terakhir yang masuk di loket</p>
          </div>
          <button class="btn btn-outline btn-sm" id="btn-dash-riwayat">Semua Riwayat</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Kwitansi &amp; Santri</th>
                <th>Rincian Tagihan</th>
                <th class="money">Nominal</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${data.transaksi_terbaru.length ? data.transaksi_terbaru.map((p) => `
                <tr>
                  <td>
                    <div><strong>${escapeHtml(p.santri_nama)}</strong></div>
                    <div class="small text-muted">${escapeHtml(p.nomor_kwitansi)} • ${escapeHtml(formatTanggal(p.tanggal_bayar))}</div>
                  </td>
                  <td>
                    <div style="display:flex;flex-wrap:wrap;gap:4px">
                      ${p.items.map((it) => billBadgeHtml(it.jenis_kode, it.jenis_nama, it.jenis_warna)).join('')}
                    </div>
                  </td>
                  <td class="money"><strong>${formatRupiah(p.total_bayar)}</strong></td>
                  <td><button class="btn btn-outline btn-sm btn-view-receipt" data-id="${p.id}">Kwitansi</button></td>
                </tr>
              `).join('') : '<tr><td colspan="4" class="empty-state">Belum ada transaksi pembayaran.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Santri dengan Tunggakan Terbesar</h2>
            <p class="card-subtitle">Prioritas penagihan tahun ajaran ${escapeHtml(data.tahun_ajaran)}</p>
          </div>
          <button class="btn btn-outline btn-sm" id="btn-dash-laporan">Lihat Laporan</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Santri</th>
                <th>Komplek / Madrasah</th>
                <th class="money">Tunggakan</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${data.tunggakan_terbesar.length ? data.tunggakan_terbesar.map((s) => `
                <tr>
                  <td>
                    <div><strong>${escapeHtml(s.nama)}</strong></div>
                    <div class="small text-muted">${escapeHtml(s.nis)} • ${s.jumlah_tunggakan} tagihan</div>
                  </td>
                  <td class="small">
                    <div>${escapeHtml(s.komplek || '-')} ${s.kamar ? `/ ${escapeHtml(s.kamar)}` : ''}</div>
                    <div class="text-muted">${escapeHtml(s.jenjang_madrasah || '-')} ${escapeHtml(s.kelas_madrasah || '')}</div>
                  </td>
                  <td class="money text-danger">${formatRupiah(s.total_tunggakan)}</td>
                  <td><button class="btn btn-primary btn-sm btn-pay-santri" data-id="${s.id}">Bayar</button></td>
                </tr>
              `).join('') : '<tr><td colspan="4" class="empty-state">Semua tagihan santri sudah lunas.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#dash-year').addEventListener('change', async (e) => {
    app.state.dashboardYear = e.target.value;
    try {
      await renderDashboard(container, app);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  container.querySelector('#btn-dash-to-tagihan').addEventListener('click', () => {
    app.navigate('tagihan');
  });
  container.querySelector('#btn-dash-riwayat').addEventListener('click', () => {
    app.navigate('riwayat');
  });
  container.querySelector('#btn-dash-laporan').addEventListener('click', () => {
    app.navigate('laporan');
  });

  container.querySelectorAll('.btn-filter-jenis').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.state.tagihanJenisKode = btn.dataset.kode;
      app.navigate('tagihan');
    });
  });

  container.querySelectorAll('.btn-view-receipt').forEach((btn) => {
    btn.addEventListener('click', () => openReceiptModal(Number(btn.dataset.id)));
  });

  container.querySelectorAll('.btn-pay-santri').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.state.kasirSantriId = Number(btn.dataset.id);
      app.navigate('kasir');
    });
  });
}
