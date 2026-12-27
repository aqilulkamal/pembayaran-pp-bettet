import { api } from '../api.js';
import { billBadgeHtml, closeModal, escapeHtml, formatRupiah, showToast } from '../utils.js';
import { openReceiptModal } from './receipt.js';

let activeTimers = { poll: null, tick: null };

export function stopQrisPolling() {
  if (activeTimers.poll) {
    clearInterval(activeTimers.poll);
    activeTimers.poll = null;
  }
  if (activeTimers.tick) {
    clearInterval(activeTimers.tick);
    activeTimers.tick = null;
  }
}

function providerLabel(provider) {
  switch (provider) {
    case 'midtrans':
      return { text: 'Midtrans QRIS', cls: 'badge-emerald' };
    case 'dinamis_lokal':
      return { text: 'QRIS Dinamis Pesantren', cls: 'badge-teal' };
    default:
      return { text: 'Mode Simulasi / Uji', cls: 'badge-amber' };
  }
}

function formatCountdown(expiredAtStr) {
  const target = new Date(String(expiredAtStr).replace(' ', 'T')).getTime();
  const diffSec = Math.max(0, Math.floor((target - Date.now()) / 1000));
  const mm = String(Math.floor(diffSec / 60)).padStart(2, '0');
  const ss = String(diffSec % 60).padStart(2, '0');
  return { diffSec, label: `${mm}:${ss}` };
}

export function openQrisModal(qrisData, options = {}) {
  stopQrisPolling();

  const overlay = document.getElementById('modal-overlay');
  const dialog = document.getElementById('modal-dialog');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');

  const pInfo = providerLabel(qrisData.provider);
  const canSimulate = qrisData.provider !== 'midtrans' || options.allowSimulate;

  titleEl.textContent = `Pembayaran Otomatis QRIS — ${qrisData.order_id}`;
  dialog.classList.remove('modal-wide');

  bodyEl.innerHTML = `
    <div class="qris-modal-wrap">
      <div class="qris-head">
        <div style="display:flex;align-items:center;gap:8px">
          <img src="${escapeHtml(qrisData.logo_url || '/img/logo-bettet.png')}" alt="Logo PP Bettet" class="qris-logo-mini" />
          <div class="qris-brand-badge">QRIS</div>
        </div>
        <span class="badge ${pInfo.cls}">${escapeHtml(pInfo.text)}</span>
      </div>

      <div class="qris-merchant">
        <div class="qris-merchant-name">${escapeHtml(qrisData.santri_nama)} <span class="small text-muted">(${escapeHtml(qrisData.santri_nis)})</span></div>
        <div class="small text-muted">Order ID: <strong id="qris-order-id">${escapeHtml(qrisData.order_id)}</strong></div>
      </div>

      <div class="qris-svg-frame" id="qris-frame">
        ${qrisData.qr_svg}
      </div>

      <div class="qris-amount-box">
        <div class="small text-muted">Total Pembayaran (Tepat)</div>
        <div class="qris-total-value">${formatRupiah(qrisData.total_bayar)}</div>
        ${qrisData.kode_unik > 0 ? `
          <div class="small text-muted">
            Tagihan ${formatRupiah(qrisData.nominal_tagihan)} + Kode unik <strong>+${qrisData.kode_unik}</strong>
          </div>
        ` : ''}
      </div>

      <div class="qris-status-bar status-pending" id="qris-status-bar">
        <span class="pulse-dot"></span>
        <span id="qris-status-text">Menunggu pembayaran otomatis...</span>
        <strong id="qris-countdown" class="num">--:--</strong>
      </div>

      <div class="qris-items-mini">
        ${(qrisData.items || []).map((it) => `
          <div class="qris-item-row">
            <span>${billBadgeHtml(it.jenis_kode, it.jenis_nama, it.jenis_warna)} <span class="small">${escapeHtml(it.periode)}</span></span>
            <strong class="money small">${formatRupiah(it.nominal_bayar)}</strong>
          </div>
        `).join('')}
      </div>

      ${qrisData.provider === 'simulasi' ? `
        <div class="qris-info-note">
          Mode Simulasi aktif. Untuk menerima pembayaran bank asli otomatis, tempel string <strong>QRIS Statis Pesantren</strong> atau isi <strong>Midtrans Server Key</strong> di menu <em>Pengaturan &amp; Tarif</em>.
        </div>
      ` : ''}

      <div class="qris-actions">
        <button type="button" class="btn btn-outline btn-sm" id="btn-copy-qris-nominal">Salin Nominal</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-copy-qris-payload">Salin String QRIS</button>
        ${qrisData.status === 'pending' && canSimulate ? `
          <button type="button" class="btn btn-soft btn-sm" id="btn-sim-pay">✅ Simulasikan Bayar Masuk</button>
        ` : ''}
        ${qrisData.status === 'pending' ? `
          <button type="button" class="btn btn-danger-outline btn-sm" id="btn-cancel-qris">Batalkan</button>
        ` : ''}
      </div>
    </div>
  `;

  overlay.classList.remove('hidden');

  const cleanupOnClose = () => {
    stopQrisPolling();
  };

  const closeBtn = document.getElementById('modal-close');
  const prevCloseHandler = closeBtn._qrisCleanup;
  if (prevCloseHandler) closeBtn.removeEventListener('click', prevCloseHandler);
  closeBtn._qrisCleanup = cleanupOnClose;
  closeBtn.addEventListener('click', cleanupOnClose);

  const statusBar = bodyEl.querySelector('#qris-status-bar');
  const statusText = bodyEl.querySelector('#qris-status-text');
  const countdownEl = bodyEl.querySelector('#qris-countdown');

  const handlePaid = async (updated) => {
    stopQrisPolling();
    statusBar.className = 'qris-status-bar status-paid';
    statusText.textContent = 'Pembayaran QRIS diterima otomatis!';
    countdownEl.textContent = 'LUNAS';
    const simBtn = bodyEl.querySelector('#btn-sim-pay');
    const cancelBtn = bodyEl.querySelector('#btn-cancel-qris');
    if (simBtn) simBtn.remove();
    if (cancelBtn) cancelBtn.remove();

    showToast(`Pembayaran otomatis berhasil! Kwitansi ${updated.kwitansi?.pembayaran?.nomor_kwitansi || ''}`);
    if (options.onPaid) {
      await options.onPaid(updated);
    }
    if (updated.pembayaran_id) {
      setTimeout(() => {
        openReceiptModal(updated.pembayaran_id);
      }, 650);
    }
  };

  const handleExpired = () => {
    stopQrisPolling();
    statusBar.className = 'qris-status-bar status-expired';
    statusText.textContent = 'Kode QRIS telah kedaluwarsa';
    countdownEl.textContent = '00:00';
    const simBtn = bodyEl.querySelector('#btn-sim-pay');
    if (simBtn) simBtn.remove();
    if (options.onChange) options.onChange();
  };

  const handleCancelled = () => {
    stopQrisPolling();
    statusBar.className = 'qris-status-bar status-expired';
    statusText.textContent = 'Transaksi QRIS dibatalkan';
    countdownEl.textContent = '-';
    const simBtn = bodyEl.querySelector('#btn-sim-pay');
    const cancelBtn = bodyEl.querySelector('#btn-cancel-qris');
    if (simBtn) simBtn.remove();
    if (cancelBtn) cancelBtn.remove();
    if (options.onChange) options.onChange();
  };

  if (qrisData.status === 'paid') {
    statusBar.className = 'qris-status-bar status-paid';
    statusText.textContent = 'Pembayaran sudah diterima';
    countdownEl.textContent = 'LUNAS';
  } else if (qrisData.status === 'expired') {
    handleExpired();
  } else if (qrisData.status === 'cancelled') {
    handleCancelled();
  } else {
    const updateClock = () => {
      const { diffSec, label } = formatCountdown(qrisData.expired_at);
      countdownEl.textContent = label;
      if (diffSec <= 0) handleExpired();
    };
    updateClock();
    activeTimers.tick = setInterval(updateClock, 1000);

    activeTimers.poll = setInterval(async () => {
      if (overlay.classList.contains('hidden')) {
        stopQrisPolling();
        return;
      }
      try {
        const updated = await api.getQrisStatus(qrisData.order_id);
        if (updated.status === 'paid') {
          await handlePaid(updated);
        } else if (updated.status === 'expired') {
          handleExpired();
        } else if (updated.status === 'cancelled') {
          handleCancelled();
        }
      } catch {
        // Ignore transient network poll error
      }
    }, 2000);
  }

  bodyEl.querySelector('#btn-copy-qris-nominal').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(String(qrisData.total_bayar));
      showToast(`Nominal ${formatRupiah(qrisData.total_bayar)} disalin.`);
    } catch {
      showToast('Gagal menyalin ke clipboard.', 'error');
    }
  });

  bodyEl.querySelector('#btn-copy-qris-payload').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(qrisData.qris_payload);
      showToast('String EMVCo QRIS disalin.');
    } catch {
      showToast('Gagal menyalin string QRIS.', 'error');
    }
  });

  const simBtn = bodyEl.querySelector('#btn-sim-pay');
  if (simBtn) {
    simBtn.addEventListener('click', async () => {
      simBtn.disabled = true;
      simBtn.textContent = 'Memproses...';
      try {
        const settled = await api.simulateQrisPay(qrisData.order_id);
        await handlePaid(settled);
      } catch (err) {
        simBtn.disabled = false;
        simBtn.textContent = '✅ Simulasikan Bayar Masuk';
        showToast(err.message, 'error');
      }
    });
  }

  const cancelBtn = bodyEl.querySelector('#btn-cancel-qris');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', async () => {
      if (!window.confirm('Batalkan kode QRIS ini?')) return;
      try {
        await api.cancelQris(qrisData.order_id);
        closeModal();
        stopQrisPolling();
        showToast(`Kode QRIS ${qrisData.order_id} dibatalkan.`);
        if (options.onChange) options.onChange();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }
}
