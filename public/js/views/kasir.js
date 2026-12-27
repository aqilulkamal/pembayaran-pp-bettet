import { api } from '../api.js';
import { billBadgeHtml, escapeHtml, formatRupiah, showToast, statusBadgeHtml } from '../utils.js';
import { openReceiptModal } from '../components/receipt.js';
import { openQrisModal } from '../components/qrisModal.js';

export async function renderKasir(container, app) {
  const [santriList, billTypes, settings] = await Promise.all([
    api.listSantri({ status: 'Aktif' }),
    api.getBillTypes(),
    api.getSettings()
  ]);

  let searchQuery = '';
  let selectedSantriId = app.state.kasirSantriId || (santriList[0]?.id ?? null);
  let activeJenisFilter = '';
  let santriDetail = null;
  let selections = new Map(); // tagihan_id -> nominal_bayar

  async function loadSantriBills() {
    if (!selectedSantriId) {
      santriDetail = null;
      return;
    }
    try {
      santriDetail = await api.getSantriDetail(selectedSantriId);
      selections = new Map();
    } catch {
      santriDetail = null;
    }
  }

  await loadSantriBills();

  function render() {
    const filteredSantri = santriList.filter((s) => {
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        s.nama.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        (s.komplek || '').toLowerCase().includes(q)
      );
    });

    const unpaidBills = (santriDetail?.tagihan || []).filter((t) => t.status !== 'lunas');
    const visibleBills = activeJenisFilter
      ? unpaidBills.filter((t) => t.jenis_kode === activeJenisFilter)
      : unpaidBills;

    let selectedCount = 0;
    let totalBayar = 0;
    for (const val of selections.values()) {
      if (val > 0) {
        selectedCount += 1;
        totalBayar += val;
      }
    }

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="card-header" style="margin-bottom:10px">
          <div>
            <h2 class="card-title">1. Pilih Santri</h2>
            <p class="card-subtitle">Cari berdasarkan NIS, nama santri, atau komplek asrama</p>
          </div>
          <input type="search" class="input" id="kasir-search-santri" style="max-width:300px"
            placeholder="Ketik nama / NIS santri..." value="${escapeHtml(searchQuery)}" />
        </div>
        <div class="santri-picker-list">
          ${filteredSantri.slice(0, 8).map((s) => `
            <button type="button" class="santri-chip ${s.id === selectedSantriId ? 'selected' : ''}" data-id="${s.id}">
              <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
                <strong>${escapeHtml(s.nama)}</strong>
                <span class="small text-muted">${escapeHtml(s.nis)}</span>
              </div>
              <div class="small text-muted" style="margin-top:3px">
                ${escapeHtml(s.komplek || '-')} ${s.kamar ? `/ ${escapeHtml(s.kamar)}` : ''} • ${escapeHtml(s.jenjang_madrasah || '-')}
              </div>
              <div class="small" style="margin-top:5px">
                ${s.total_tunggakan > 0
                  ? `<span class="text-danger">Tunggakan: ${formatRupiah(s.total_tunggakan)}</span>`
                  : '<span class="text-success">Lunas semua</span>'}
              </div>
            </button>
          `).join('')}
          ${filteredSantri.length === 0 ? '<div class="text-muted small">Santri tidak ditemukan.</div>' : ''}
        </div>
      </div>

      ${santriDetail ? `
        <div class="kasir-layout">
          <div class="card">
            <div class="selected-santri-banner">
              <div>
                <div style="font-size:16px;font-weight:700">${escapeHtml(santriDetail.santri.nama)}
                  <span class="small text-muted" style="font-weight:500">(${escapeHtml(santriDetail.santri.nis)})</span>
                </div>
                <div class="small text-muted">
                  ${escapeHtml(santriDetail.santri.komplek || '-')} ${santriDetail.santri.kamar ? `Kamar ${escapeHtml(santriDetail.santri.kamar)}` : ''} •
                  ${escapeHtml(santriDetail.santri.jenjang_madrasah || '-')} ${escapeHtml(santriDetail.santri.kelas_madrasah || '')} •
                  Wali: ${escapeHtml(santriDetail.santri.nama_wali || '-')}
                </div>
              </div>
              <div style="text-align:right">
                <div class="small text-muted">Total Tunggakan Santri</div>
                <div style="font-size:17px;font-weight:800" class="${santriDetail.summary.total_tunggakan > 0 ? 'text-danger' : 'text-success'}">
                  ${formatRupiah(santriDetail.summary.total_tunggakan)}
                </div>
              </div>
            </div>

            <div class="pill-tabs">
              <button type="button" class="pill-tab ${activeJenisFilter === '' ? 'active' : ''}" data-jenis="">
                Semua (${unpaidBills.length})
              </button>
              ${billTypes.map((jt) => {
                const cnt = unpaidBills.filter((b) => b.jenis_kode === jt.kode).length;
                return `
                  <button type="button" class="pill-tab ${activeJenisFilter === jt.kode ? 'active' : ''}" data-jenis="${escapeHtml(jt.kode)}">
                    ${escapeHtml(jt.nama)} (${cnt})
                  </button>
                `;
              }).join('')}
            </div>

            <div class="toolbar" style="justify-content:space-between">
              <span class="small text-muted">Centang tagihan yang dibayar. Nominal dapat diubah untuk cicilan/angsuran.</span>
              <div class="action-row">
                <button type="button" class="btn btn-outline btn-sm" id="btn-select-all">Pilih Semua Tampil</button>
                <button type="button" class="btn btn-outline btn-sm" id="btn-clear-all">Kosongkan</button>
              </div>
            </div>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th style="width:38px">Pilih</th>
                    <th>Jenis &amp; Periode</th>
                    <th class="money">Tagihan</th>
                    <th class="money">Sisa</th>
                    <th class="money">Bayar Sekarang (Rp)</th>
                  </tr>
                </thead>
                <tbody>
                  ${visibleBills.length ? visibleBills.map((b) => {
                    const isChecked = selections.has(b.id);
                    const payVal = isChecked ? selections.get(b.id) : b.sisa;
                    return `
                      <tr>
                        <td>
                          <input type="checkbox" class="bill-check" data-id="${b.id}" data-sisa="${b.sisa}" ${isChecked ? 'checked' : ''} />
                        </td>
                        <td>
                          <div>${billBadgeHtml(b.jenis_kode, b.jenis_nama, b.jenis_warna)} ${statusBadgeHtml(b.status)}</div>
                          <div style="margin-top:4px;font-weight:600">${escapeHtml(b.periode)}</div>
                          <div class="small text-muted">${escapeHtml(b.tahun_ajaran)}</div>
                        </td>
                        <td class="money small">
                          <div>${formatRupiah(b.nominal)}</div>
                          ${b.terbayar > 0 ? `<div class="text-success">Sudah: ${formatRupiah(b.terbayar)}</div>` : ''}
                        </td>
                        <td class="money"><strong>${formatRupiah(b.sisa)}</strong></td>
                        <td class="money">
                          <input type="number" class="input pay-amount-input" min="1" max="${b.sisa}"
                            data-id="${b.id}" data-sisa="${b.sisa}"
                            value="${payVal}" ${isChecked ? '' : 'disabled'} />
                        </td>
                      </tr>
                    `;
                  }).join('') : `
                    <tr>
                      <td colspan="5" class="empty-state">
                        Tidak ada tagihan aktif pada filter ini.
                      </td>
                    </tr>
                  `}
                </tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">2. Konfirmasi Pembayaran</h2>
                <p class="card-subtitle">Terbitkan kwitansi resmi secara otomatis</p>
              </div>
            </div>

            <div class="checkout-summary">
              <div class="summary-row">
                <span class="text-muted">Santri</span>
                <strong>${escapeHtml(santriDetail.santri.nama)}</strong>
              </div>
              <div class="summary-row">
                <span class="text-muted">Jumlah Item Dipilih</span>
                <strong id="kasir-selected-count">${selectedCount} tagihan</strong>
              </div>
              <div class="summary-row summary-total">
                <span>Total Bayar</span>
                <span id="kasir-total-bayar">${formatRupiah(totalBayar)}</span>
              </div>
            </div>

            <form id="kasir-form">
              <div class="form-group" style="margin-bottom:10px">
                <label class="form-label" for="kasir-metode">Metode Pembayaran</label>
                <select class="select" id="kasir-metode" name="metode_bayar">
                  <option value="Tunai">Tunai (Kas Loket)</option>
                  <option value="Transfer Bank">Transfer Bank</option>
                  <option value="QRIS">QRIS</option>
                  <option value="Tabungan Santri">Tabungan Santri</option>
                </select>
              </div>
              <div class="form-group" style="margin-bottom:10px">
                <label class="form-label" for="kasir-penyetor">Nama Penyetor / Wali</label>
                <input class="input" id="kasir-penyetor" name="penyetor"
                  value="${escapeHtml(santriDetail.santri.nama_wali || santriDetail.santri.nama)}" required />
              </div>
              <div class="form-group" style="margin-bottom:10px">
                <label class="form-label" for="kasir-petugas">Petugas / Bendahara</label>
                <input class="input" id="kasir-petugas" name="petugas"
                  value="${escapeHtml(settings.bendahara_default || 'Bendahara')}" required />
              </div>
              <div class="form-group" style="margin-bottom:14px">
                <label class="form-label" for="kasir-catatan">Catatan (Opsional)</label>
                <textarea class="textarea" id="kasir-catatan" name="catatan" rows="2"
                  placeholder="Misal: titipan wali santri atau bukti transfer..."></textarea>
              </div>
              <div style="display:flex;flex-direction:column;gap:8px">
                <button type="button" class="btn btn-primary" id="btn-submit-qris" style="width:100%;padding:11px" ${selectedCount === 0 ? 'disabled' : ''}>
                  📱 Buat Kode QRIS Otomatis
                </button>
                <button type="submit" class="btn btn-outline" id="btn-submit-bayar" style="width:100%;padding:10px" ${selectedCount === 0 ? 'disabled' : ''}>
                  💾 Catat Pembayaran Langsung (Manual)
                </button>
              </div>
            </form>
          </div>
        </div>
      ` : '<div class="card empty-state">Tambahkan data santri aktif terlebih dahulu untuk menerima pembayaran.</div>'}
    `;

    // Bind search
    const searchInput = container.querySelector('#kasir-search-santri');
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      const cursor = e.target.selectionStart;
      render();
      const nextInput = container.querySelector('#kasir-search-santri');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(cursor, cursor);
      }
    });

    // Bind santri pick
    container.querySelectorAll('.santri-chip').forEach((btn) => {
      btn.addEventListener('click', async () => {
        selectedSantriId = Number(btn.dataset.id);
        app.state.kasirSantriId = selectedSantriId;
        activeJenisFilter = '';
        await loadSantriBills();
        render();
      });
    });

    // Bind pill filter
    container.querySelectorAll('.pill-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        activeJenisFilter = tab.dataset.jenis;
        render();
      });
    });

    const updateTotalsUi = () => {
      let count = 0;
      let sum = 0;
      for (const val of selections.values()) {
        if (val > 0) {
          count += 1;
          sum += val;
        }
      }
      const cEl = container.querySelector('#kasir-selected-count');
      const tEl = container.querySelector('#kasir-total-bayar');
      const subBtn = container.querySelector('#btn-submit-bayar');
      const qrisBtn = container.querySelector('#btn-submit-qris');
      if (cEl) cEl.textContent = `${count} tagihan`;
      if (tEl) tEl.textContent = formatRupiah(sum);
      if (subBtn) subBtn.disabled = count === 0;
      if (qrisBtn) qrisBtn.disabled = count === 0;
    };

    container.querySelectorAll('.bill-check').forEach((chk) => {
      chk.addEventListener('change', (e) => {
        const id = Number(chk.dataset.id);
        const sisa = Number(chk.dataset.sisa);
        const amountInput = container.querySelector(`.pay-amount-input[data-id="${id}"]`);
        if (e.target.checked) {
          const val = Math.min(sisa, Math.max(1, Number(amountInput.value) || sisa));
          selections.set(id, val);
          amountInput.disabled = false;
          amountInput.value = val;
        } else {
          selections.delete(id);
          amountInput.disabled = true;
        }
        updateTotalsUi();
      });
    });

    container.querySelectorAll('.pay-amount-input').forEach((inp) => {
      inp.addEventListener('input', () => {
        const id = Number(inp.dataset.id);
        const sisa = Number(inp.dataset.sisa);
        let val = Number(inp.value);
        if (!Number.isFinite(val) || val < 0) val = 0;
        if (val > sisa) {
          val = sisa;
          inp.value = sisa;
        }
        if (selections.has(id)) {
          selections.set(id, Math.floor(val));
          updateTotalsUi();
        }
      });
    });

    const selectAllBtn = container.querySelector('#btn-select-all');
    if (selectAllBtn) {
      selectAllBtn.addEventListener('click', () => {
        for (const b of visibleBills) {
          selections.set(b.id, b.sisa);
        }
        render();
      });
    }

    const clearAllBtn = container.querySelector('#btn-clear-all');
    if (clearAllBtn) {
      clearAllBtn.addEventListener('click', () => {
        selections.clear();
        render();
      });
    }

    const form = container.querySelector('#kasir-form');

    const collectSelectedItems = () => {
      const items = [];
      for (const [tagihan_id, nominal_bayar] of selections.entries()) {
        if (nominal_bayar > 0) {
          items.push({ tagihan_id, nominal_bayar });
        }
      }
      return items;
    };

    const launchQrisPayment = async () => {
      const items = collectSelectedItems();
      if (items.length === 0) {
        showToast('Pilih minimal satu tagihan dengan nominal > 0.', 'error');
        return;
      }
      const fd = new FormData(form);
      const qrisBtn = container.querySelector('#btn-submit-qris');
      if (qrisBtn) {
        qrisBtn.disabled = true;
        qrisBtn.textContent = 'Membuat Kode QRIS...';
      }
      try {
        const qrisTx = await api.createQris({
          santri_id: selectedSantriId,
          penyetor: fd.get('penyetor'),
          petugas: fd.get('petugas'),
          catatan: fd.get('catatan'),
          items
        });
        openQrisModal(qrisTx, {
          onPaid: async () => {
            await loadSantriBills();
            render();
          }
        });
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        if (qrisBtn) {
          qrisBtn.disabled = collectSelectedItems().length === 0;
          qrisBtn.textContent = '📱 Buat Kode QRIS Otomatis';
        }
      }
    };

    const qrisBtn = container.querySelector('#btn-submit-qris');
    if (qrisBtn && form) {
      qrisBtn.addEventListener('click', launchQrisPayment);
    }

    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        if (fd.get('metode_bayar') === 'QRIS') {
          await launchQrisPayment();
          return;
        }
        const items = collectSelectedItems();
        if (items.length === 0) {
          showToast('Pilih minimal satu tagihan dengan nominal > 0.', 'error');
          return;
        }
        try {
          const result = await api.createPembayaran({
            santri_id: selectedSantriId,
            metode_bayar: fd.get('metode_bayar'),
            penyetor: fd.get('penyetor'),
            petugas: fd.get('petugas'),
            catatan: fd.get('catatan'),
            items
          });
          showToast(`Pembayaran berhasil! Kwitansi ${result.pembayaran.nomor_kwitansi}`);
          await loadSantriBills();
          render();
          await openReceiptModal(result.pembayaran.id);
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  }

  render();
}
