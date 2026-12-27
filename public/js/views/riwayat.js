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
import { openReceiptModal } from '../components/receipt.js';

export async function renderRiwayat(container) {
  const billTypes = await api.getBillTypes();
  let state = {
    q: '',
    jenis_kode: '',
    metode_bayar: '',
    status: '',
    dari: '',
    sampai: ''
  };

  async function loadAndRender() {
    const rows = await api.listPembayaran(state);
    const totalBerhasil = rows
      .filter((r) => r.status === 'berhasil')
      .reduce((acc, r) => acc + r.total_bayar, 0);

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Riwayat Transaksi Pembayaran</h2>
            <p class="card-subtitle">
              ${rows.length} transaksi ditemukan • Total diterima (berhasil): <strong class="text-success">${formatRupiah(totalBerhasil)}</strong>
            </p>
          </div>
        </div>

        <div class="toolbar">
          <input type="search" class="input search-input" id="rw-search"
            placeholder="Cari no. kwitansi, nama santri, NIS, atau penyetor..." value="${escapeHtml(state.q)}" />
          <select class="select" id="rw-jenis">
            <option value="">Semua 5 Jenis Tagihan</option>
            ${billTypes.map((jt) => `<option value="${escapeHtml(jt.kode)}" ${state.jenis_kode === jt.kode ? 'selected' : ''}>${escapeHtml(jt.nama)}</option>`).join('')}
          </select>
          <select class="select" id="rw-metode">
            <option value="">Semua Metode</option>
            ${['Tunai', 'Transfer Bank', 'QRIS', 'Tabungan Santri'].map((m) => `<option value="${m}" ${state.metode_bayar === m ? 'selected' : ''}>${m}</option>`).join('')}
          </select>
          <select class="select" id="rw-status">
            <option value="">Semua Status</option>
            <option value="berhasil" ${state.status === 'berhasil' ? 'selected' : ''}>Berhasil</option>
            <option value="dibatalkan" ${state.status === 'dibatalkan' ? 'selected' : ''}>Dibatalkan</option>
          </select>
          <input type="date" class="input" id="rw-dari" title="Dari tanggal" value="${escapeHtml(state.dari)}" />
          <input type="date" class="input" id="rw-sampai" title="Sampai tanggal" value="${escapeHtml(state.sampai)}" />
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>No. Kwitansi &amp; Tanggal</th>
                <th>Santri</th>
                <th>Rincian Tagihan</th>
                <th>Metode &amp; Penyetor</th>
                <th class="money">Total Bayar</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${rows.length ? rows.map((p) => `
                <tr>
                  <td>
                    <div><strong>${escapeHtml(p.nomor_kwitansi)}</strong></div>
                    <div class="small text-muted">${escapeHtml(formatTanggal(p.tanggal_bayar, true))}</div>
                  </td>
                  <td>
                    <div><strong>${escapeHtml(p.santri_nama)}</strong></div>
                    <div class="small text-muted">${escapeHtml(p.santri_nis)} • ${escapeHtml(p.santri_komplek || '-')}</div>
                  </td>
                  <td>
                    <div style="display:flex;flex-direction:column;gap:4px">
                      ${p.items.map((it) => `
                        <div class="small">
                          ${billBadgeHtml(it.jenis_kode, it.jenis_nama, it.jenis_warna)}
                          <span>${escapeHtml(it.periode)} — <strong>${formatRupiah(it.nominal_bayar)}</strong></span>
                        </div>
                      `).join('')}
                    </div>
                  </td>
                  <td class="small">
                    <div><strong>${escapeHtml(p.metode_bayar)}</strong></div>
                    <div class="text-muted">Penyetor: ${escapeHtml(p.penyetor || '-')}</div>
                  </td>
                  <td class="money"><strong>${formatRupiah(p.total_bayar)}</strong></td>
                  <td>${statusBadgeHtml(p.status)}</td>
                  <td>
                    <div class="action-row">
                      <button class="btn btn-outline btn-sm btn-kwt" data-id="${p.id}">Kwitansi</button>
                      ${p.status === 'berhasil' ? `<button class="btn btn-danger-outline btn-sm btn-void" data-id="${p.id}" data-kwt="${escapeHtml(p.nomor_kwitansi)}">Batalkan</button>` : ''}
                    </div>
                  </td>
                </tr>
              `).join('') : '<tr><td colspan="7" class="empty-state">Belum ada riwayat transaksi yang cocok.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;

    let timer = null;
    container.querySelector('#rw-search').addEventListener('input', (e) => {
      state.q = e.target.value;
      clearTimeout(timer);
      timer = setTimeout(loadAndRender, 200);
    });
    container.querySelector('#rw-jenis').addEventListener('change', (e) => {
      state.jenis_kode = e.target.value;
      loadAndRender();
    });
    container.querySelector('#rw-metode').addEventListener('change', (e) => {
      state.metode_bayar = e.target.value;
      loadAndRender();
    });
    container.querySelector('#rw-status').addEventListener('change', (e) => {
      state.status = e.target.value;
      loadAndRender();
    });
    container.querySelector('#rw-dari').addEventListener('change', (e) => {
      state.dari = e.target.value;
      loadAndRender();
    });
    container.querySelector('#rw-sampai').addEventListener('change', (e) => {
      state.sampai = e.target.value;
      loadAndRender();
    });

    container.querySelectorAll('.btn-kwt').forEach((btn) => {
      btn.addEventListener('click', () => openReceiptModal(Number(btn.dataset.id)));
    });

    container.querySelectorAll('.btn-void').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.id);
        const kwt = btn.dataset.kwt;
        const body = openModal(`Batalkan Transaksi ${kwt}`, `
          <form id="void-form">
            <p class="small text-muted" style="margin-top:0">
              Pembatalan transaksi akan mengembalikan saldo tagihan santri terkait menjadi belum lunas/cicilan.
            </p>
            <div class="form-group">
              <label class="form-label" for="void-alasan">Alasan Pembatalan</label>
              <input class="input" id="void-alasan" name="alasan" placeholder="Misal: Salah pilih santri / nominal keliru" required />
            </div>
            <div class="form-actions">
              <button type="button" class="btn btn-outline" id="void-cancel">Batal</button>
              <button type="submit" class="btn btn-danger-outline">Ya, Batalkan Transaksi</button>
            </div>
          </form>
        `);
        body.querySelector('#void-cancel').addEventListener('click', closeModal);
        body.querySelector('#void-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const alasan = new FormData(e.target).get('alasan');
          try {
            await api.voidPembayaran(id, alasan);
            closeModal();
            showToast(`Transaksi ${kwt} berhasil dibatalkan.`);
            await loadAndRender();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    });
  }

  await loadAndRender();
}
