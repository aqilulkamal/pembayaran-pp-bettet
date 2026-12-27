import { api } from './api.js';
import { billBadgeHtml, closeModal, escapeHtml, formatRupiah, formatTanggal, showToast, statusBadgeHtml } from './utils.js';
import { openQrisModal, stopQrisPolling } from './components/qrisModal.js';
import { openReceiptModal } from './components/receipt.js';

let currentPortalData = null;
let selections = new Map();

const resultEl = document.getElementById('portal-result');
const searchForm = document.getElementById('portal-search-form');
const nisInput = document.getElementById('portal-nis-input');

document.getElementById('modal-close').addEventListener('click', () => {
  stopQrisPolling();
  closeModal();
});
document.getElementById('modal-overlay').addEventListener('click', (e) => {
  if (e.target.id === 'modal-overlay') {
    stopQrisPolling();
    closeModal();
  }
});

function renderPortal() {
  if (!currentPortalData) {
    resultEl.innerHTML = '';
    return;
  }

  const { santri, tagihan, pembayaran, summary, pesantren } = currentPortalData;
  document.getElementById('portal-pesantren-title').textContent = pesantren.nama || 'Pondok Pesantren Bettet';
  if (pesantren.logo_url) {
    const portalLogo = document.querySelector('.portal-logo-img');
    if (portalLogo) portalLogo.src = pesantren.logo_url;
    const favicon = document.querySelector('link[rel="icon"]');
    if (favicon) favicon.href = pesantren.logo_url;
  }
  const unpaid = tagihan.filter((t) => t.status !== 'lunas');

  let count = 0;
  let total = 0;
  for (const val of selections.values()) {
    if (val > 0) {
      count += 1;
      total += val;
    }
  }

  resultEl.innerHTML = `
    <div class="card" style="margin-bottom:16px">
      <div class="selected-santri-banner">
        <div>
          <div style="font-size:17px;font-weight:700">${escapeHtml(santri.nama)} <span class="small text-muted">(${escapeHtml(santri.nis)})</span></div>
          <div class="small text-muted">
            ${escapeHtml(santri.komplek || '-')} ${santri.kamar ? `/ Kamar ${escapeHtml(santri.kamar)}` : ''} •
            ${escapeHtml(santri.jenjang_madrasah || '-')} ${escapeHtml(santri.kelas_madrasah || '')}
          </div>
          <div class="small text-muted">Wali: ${escapeHtml(santri.nama_wali || '-')}</div>
        </div>
        <div style="text-align:right">
          <div class="small text-muted">Total Tunggakan</div>
          <div style="font-size:18px;font-weight:800" class="${summary.total_tunggakan > 0 ? 'text-danger' : 'text-success'}">
            ${formatRupiah(summary.total_tunggakan)}
          </div>
        </div>
      </div>

      ${unpaid.length ? `
        <div class="toolbar" style="justify-content:space-between">
          <span class="small text-muted">Pilih tagihan yang ingin dibayar otomatis via QRIS:</span>
          <div class="action-row">
            <button type="button" class="btn btn-outline btn-sm" id="portal-sel-all">Pilih Semua</button>
            <button type="button" class="btn btn-outline btn-sm" id="portal-sel-none">Kosongkan</button>
          </div>
        </div>
        <div class="table-wrap" style="margin-bottom:14px">
          <table>
            <thead>
              <tr>
                <th style="width:40px">Pilih</th>
                <th>Tagihan</th>
                <th class="money">Sisa</th>
                <th class="money">Nominal Bayar</th>
              </tr>
            </thead>
            <tbody>
              ${unpaid.map((b) => {
                const checked = selections.has(b.id);
                const val = checked ? selections.get(b.id) : b.sisa;
                return `
                  <tr>
                    <td><input type="checkbox" class="p-chk" data-id="${b.id}" data-sisa="${b.sisa}" ${checked ? 'checked' : ''} /></td>
                    <td>
                      <div>${billBadgeHtml(b.jenis_kode, b.jenis_nama, b.jenis_warna)} ${statusBadgeHtml(b.status)}</div>
                      <div style="font-weight:600;margin-top:3px">${escapeHtml(b.periode)}</div>
                    </td>
                    <td class="money"><strong>${formatRupiah(b.sisa)}</strong></td>
                    <td class="money">
                      <input type="number" class="input pay-amount-input p-amt" min="1" max="${b.sisa}"
                        data-id="${b.id}" data-sisa="${b.sisa}" value="${val}" ${checked ? '' : 'disabled'} />
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div class="checkout-summary" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:0">
          <div>
            <div class="small text-muted"><strong id="portal-count">${count}</strong> tagihan dipilih</div>
            <div style="font-size:20px;font-weight:800;color:var(--primary-dark)" id="portal-total">${formatRupiah(total)}</div>
          </div>
          <button type="button" class="btn btn-primary" id="portal-pay-qris" style="padding:12px 20px" ${count === 0 ? 'disabled' : ''}>
            📱 Bayar Otomatis via QRIS
          </button>
        </div>
      ` : '<div class="empty-state text-success">Alhamdulillah, seluruh tagihan santri sudah lunas!</div>'}
    </div>

    ${pembayaran.length ? `
      <div class="card">
        <h3 style="margin:0 0 10px;font-size:15px">Riwayat Pembayaran Terakhir</h3>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>No. Kwitansi</th>
                <th>Tanggal</th>
                <th class="money">Nominal</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${pembayaran.map((p) => `
                <tr>
                  <td><strong>${escapeHtml(p.nomor_kwitansi)}</strong></td>
                  <td class="small text-muted">${escapeHtml(formatTanggal(p.tanggal_bayar, true))}</td>
                  <td class="money"><strong>${formatRupiah(p.total_bayar)}</strong></td>
                  <td><button type="button" class="btn btn-outline btn-sm p-kwt" data-id="${p.id}">Kwitansi</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    ` : ''}
  `;

  const syncSummary = () => {
    let c = 0;
    let s = 0;
    for (const v of selections.values()) {
      if (v > 0) {
        c += 1;
        s += v;
      }
    }
    const cEl = resultEl.querySelector('#portal-count');
    const tEl = resultEl.querySelector('#portal-total');
    const btn = resultEl.querySelector('#portal-pay-qris');
    if (cEl) cEl.textContent = String(c);
    if (tEl) tEl.textContent = formatRupiah(s);
    if (btn) btn.disabled = c === 0;
  };

  resultEl.querySelectorAll('.p-chk').forEach((chk) => {
    chk.addEventListener('change', (e) => {
      const id = Number(chk.dataset.id);
      const sisa = Number(chk.dataset.sisa);
      const inp = resultEl.querySelector(`.p-amt[data-id="${id}"]`);
      if (e.target.checked) {
        const val = Math.min(sisa, Math.max(1, Number(inp.value) || sisa));
        selections.set(id, val);
        inp.disabled = false;
        inp.value = val;
      } else {
        selections.delete(id);
        inp.disabled = true;
      }
      syncSummary();
    });
  });

  resultEl.querySelectorAll('.p-amt').forEach((inp) => {
    inp.addEventListener('input', () => {
      const id = Number(inp.dataset.id);
      const sisa = Number(inp.dataset.sisa);
      let v = Number(inp.value);
      if (!Number.isFinite(v) || v < 0) v = 0;
      if (v > sisa) {
        v = sisa;
        inp.value = sisa;
      }
      if (selections.has(id)) {
        selections.set(id, Math.floor(v));
        syncSummary();
      }
    });
  });

  const selAll = resultEl.querySelector('#portal-sel-all');
  if (selAll) {
    selAll.addEventListener('click', () => {
      for (const b of unpaid) selections.set(b.id, b.sisa);
      renderPortal();
    });
  }
  const selNone = resultEl.querySelector('#portal-sel-none');
  if (selNone) {
    selNone.addEventListener('click', () => {
      selections.clear();
      renderPortal();
    });
  }

  const payBtn = resultEl.querySelector('#portal-pay-qris');
  if (payBtn) {
    payBtn.addEventListener('click', async () => {
      const items = [];
      for (const [tagihan_id, nominal_bayar] of selections.entries()) {
        if (nominal_bayar > 0) items.push({ tagihan_id, nominal_bayar });
      }
      if (!items.length) return;
      payBtn.disabled = true;
      payBtn.textContent = 'Membuat Kode QRIS...';
      try {
        const tx = await api.createQris({
          santri_id: santri.id,
          penyetor: santri.nama_wali || santri.nama,
          petugas: 'Portal Wali (QRIS)',
          items
        });
        openQrisModal(tx, {
          onPaid: async () => {
            await loadByNis(santri.nis);
          }
        });
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        payBtn.disabled = false;
        payBtn.textContent = '📱 Bayar Otomatis via QRIS';
      }
    });
  }

  resultEl.querySelectorAll('.p-kwt').forEach((btn) => {
    btn.addEventListener('click', () => openReceiptModal(Number(btn.dataset.id)));
  });
}

async function loadByNis(nis) {
  try {
    currentPortalData = await api.lookupPortalSantri(nis);
    selections = new Map();
    renderPortal();
  } catch (err) {
    currentPortalData = null;
    resultEl.innerHTML = `<div class="card empty-state text-danger">${escapeHtml(err.message)}</div>`;
  }
}

searchForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const nis = nisInput.value.trim();
  if (!nis) return;
  await loadByNis(nis);
});

// Support ?nis=BT-2026-001 direct link
const params = new URLSearchParams(window.location.search);
if (params.get('nis')) {
  nisInput.value = params.get('nis');
  loadByNis(params.get('nis'));
}
