import { api } from '../api.js';
import { billBadgeHtml, escapeHtml, formatRupiah, formatTanggal, showToast } from '../utils.js';
import { openQrisModal } from '../components/qrisModal.js';
import { openReceiptModal } from '../components/receipt.js';

function qrisStatusBadge(status) {
  switch (status) {
    case 'paid':
      return '<span class="badge badge-success">Lunas Otomatis</span>';
    case 'pending':
      return '<span class="badge badge-warning">Menunggu Bayar</span>';
    case 'expired':
      return '<span class="badge badge-neutral">Kedaluwarsa</span>';
    case 'cancelled':
      return '<span class="badge badge-danger">Dibatalkan</span>';
    default:
      return `<span class="badge badge-neutral">${escapeHtml(status)}</span>`;
  }
}

export async function renderQris(container, app) {
  const settings = await api.getSettings();
  let state = { status: '', q: '' };

  async function loadAndRender() {
    const rows = await api.listQris(state);
    const pendingCount = rows.filter((r) => r.status === 'pending').length;
    const paidRows = rows.filter((r) => r.status === 'paid');
    const expiredCount = rows.filter((r) => r.status === 'expired').length;
    const totalPaid = paidRows.reduce((acc, r) => acc + r.nominal_tagihan, 0);

    const origin = window.location.origin;
    const webhookUrl = `${origin}/api/qris/webhook`;
    const midtransUrl = `${origin}/api/qris/webhook/midtrans`;
    const portalUrl = `${origin}/bayar.html`;

    const modeMap = {
      simulasi: 'Mode Simulasi / Uji Lokal',
      dinamis_lokal: 'QRIS Dinamis Statis-ke-Dinamis Pesantren',
      midtrans: `Midtrans Core API (${settings.midtrans_env || 'sandbox'})`
    };
    const modeLabel = modeMap[settings.qris_mode] || 'Mode Simulasi';

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card kpi-highlight">
          <div class="kpi-label">Total Masuk via QRIS</div>
          <div class="kpi-value">${formatRupiah(totalPaid)}</div>
          <div class="kpi-meta">${paidRows.length} transaksi terkonfirmasi otomatis</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Menunggu Pembayaran</div>
          <div class="kpi-value">${pendingCount}</div>
          <div class="kpi-meta">Kode QRIS aktif saat ini</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Kedaluwarsa</div>
          <div class="kpi-value">${expiredCount}</div>
          <div class="kpi-meta">Melewati batas waktu ${escapeHtml(settings.qris_expiry_minutes || '15')} menit</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Mode QRIS Aktif</div>
          <div class="kpi-value" style="font-size:15px;line-height:1.35">${escapeHtml(modeLabel)}</div>
          <div class="kpi-meta"><button class="btn btn-soft btn-sm" id="btn-go-qris-settings" style="margin-top:4px">Ubah Pengaturan →</button></div>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px">
        <div class="card-header">
          <div>
            <h2 class="card-title">Portal Bayar Mandiri Wali Santri (QRIS)</h2>
            <p class="card-subtitle">Bagikan tautan ini agar wali santri dapat cek 5 tagihan via NIS dan bayar otomatis pakai QRIS</p>
          </div>
          <div class="action-row">
            <button class="btn btn-outline btn-sm" id="btn-copy-portal">Salin Tautan</button>
            <a class="btn btn-primary btn-sm" href="/bayar.html" target="_blank" rel="noopener">Buka Portal Wali ↗</a>
          </div>
        </div>
        <div class="code-box">${escapeHtml(portalUrl)}</div>
      </div>

      <div class="card" style="margin-bottom:16px">
        <div class="card-header">
          <div>
            <h2 class="card-title">Monitor Transaksi QRIS Otomatis</h2>
            <p class="card-subtitle">Pantau kode QRIS aktif, konfirmasi otomatis, atau cetak ulang kwitansi</p>
          </div>
          <div class="action-row">
            <button class="btn btn-outline btn-sm" id="btn-qris-refresh">↻ Muat Ulang</button>
            <button class="btn btn-primary btn-sm" id="btn-qris-new">+ Buat QRIS di Kasir</button>
          </div>
        </div>

        <div class="toolbar">
          <input type="search" class="input search-input" id="qris-search"
            placeholder="Cari Order ID, NIS, atau nama santri..." value="${escapeHtml(state.q)}" />
          <select class="select" id="qris-status-filter">
            <option value="">Semua Status</option>
            <option value="pending" ${state.status === 'pending' ? 'selected' : ''}>Menunggu Bayar</option>
            <option value="paid" ${state.status === 'paid' ? 'selected' : ''}>Lunas Otomatis</option>
            <option value="expired" ${state.status === 'expired' ? 'selected' : ''}>Kedaluwarsa</option>
            <option value="cancelled" ${state.status === 'cancelled' ? 'selected' : ''}>Dibatalkan</option>
          </select>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order ID &amp; Waktu</th>
                <th>Santri</th>
                <th>Rincian Tagihan</th>
                <th class="money">Total QRIS</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${rows.length ? rows.map((r) => `
                <tr>
                  <td>
                    <div><strong>${escapeHtml(r.order_id)}</strong></div>
                    <div class="small text-muted">${escapeHtml(formatTanggal(r.created_at, true))}</div>
                  </td>
                  <td>
                    <div><strong>${escapeHtml(r.santri_nama)}</strong></div>
                    <div class="small text-muted">${escapeHtml(r.santri_nis)}</div>
                  </td>
                  <td>
                    <div style="display:flex;flex-wrap:wrap;gap:4px">
                      ${(r.items || []).map((it) => billBadgeHtml(it.jenis_kode, it.jenis_nama, it.jenis_warna)).join('')}
                    </div>
                  </td>
                  <td class="money">
                    <div><strong>${formatRupiah(r.total_bayar)}</strong></div>
                    ${r.kode_unik > 0 ? `<div class="small text-muted">Unik: +${r.kode_unik}</div>` : ''}
                  </td>
                  <td>${qrisStatusBadge(r.status)}</td>
                  <td>
                    <div class="action-row">
                      ${r.status === 'pending' ? `<button class="btn btn-primary btn-sm btn-open-qr" data-order="${escapeHtml(r.order_id)}">Lihat QR</button>` : ''}
                      ${r.status === 'paid' && r.pembayaran_id ? `<button class="btn btn-outline btn-sm btn-open-kwt" data-id="${r.pembayaran_id}">Kwitansi</button>` : ''}
                      ${r.status === 'pending' ? `<button class="btn btn-danger-outline btn-sm btn-cancel-row" data-order="${escapeHtml(r.order_id)}">Batal</button>` : ''}
                    </div>
                  </td>
                </tr>
              `).join('') : '<tr><td colspan="6" class="empty-state">Belum ada transaksi QRIS. Klik "+ Buat QRIS di Kasir" untuk mencoba.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Integrasi Webhook Konfirmasi Otomatis</h2>
            <p class="card-subtitle">Sambungkan payment gateway (Midtrans) atau aplikasi pembaca notifikasi mutasi QRIS untuk pelunasan 100% otomatis</p>
          </div>
        </div>
        <div class="two-col">
          <div>
            <div class="form-label" style="margin-bottom:4px">Endpoint Webhook Mutasi / Custom</div>
            <div class="code-box" style="margin-bottom:8px">POST ${escapeHtml(webhookUrl)}</div>
            <pre class="code-pre">{
  "order_id": "QRIS-20261225-0001", // atau gunakan "amount": 25000
  "reference": "REF-BANK-001",
  "secret": "${escapeHtml(settings.qris_webhook_secret || '')}"
}</pre>
          </div>
          <div>
            <div class="form-label" style="margin-bottom:4px">Endpoint Webhook Resmi Midtrans</div>
            <div class="code-box" style="margin-bottom:8px">POST ${escapeHtml(midtransUrl)}</div>
            <p class="small text-muted" style="margin:6px 0 0">
              Server otomatis memverifikasi <code>signature_key</code> SHA-512 dari Midtrans, lalu langsung melunasi tagihan santri &amp; menerbitkan kwitansi.
            </p>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#btn-go-qris-settings').addEventListener('click', () => app.navigate('pengaturan'));
    container.querySelector('#btn-qris-new').addEventListener('click', () => app.navigate('kasir'));
    container.querySelector('#btn-qris-refresh').addEventListener('click', loadAndRender);
    container.querySelector('#btn-copy-portal').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(portalUrl);
        showToast('Tautan Portal Wali Santri disalin.');
      } catch {
        showToast('Gagal menyalin tautan.', 'error');
      }
    });

    let timer = null;
    container.querySelector('#qris-search').addEventListener('input', (e) => {
      state.q = e.target.value;
      clearTimeout(timer);
      timer = setTimeout(loadAndRender, 200);
    });
    container.querySelector('#qris-status-filter').addEventListener('change', (e) => {
      state.status = e.target.value;
      loadAndRender();
    });

    container.querySelectorAll('.btn-open-qr').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const detail = await api.getQrisStatus(btn.dataset.order);
          openQrisModal(detail, { onPaid: loadAndRender, onChange: loadAndRender });
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('.btn-open-kwt').forEach((btn) => {
      btn.addEventListener('click', () => openReceiptModal(Number(btn.dataset.id)));
    });

    container.querySelectorAll('.btn-cancel-row').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm(`Batalkan kode QRIS ${btn.dataset.order}?`)) return;
        try {
          await api.cancelQris(btn.dataset.order);
          showToast('Transaksi QRIS dibatalkan.');
          await loadAndRender();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  await loadAndRender();
}
