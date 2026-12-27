import { api } from '../api.js';
import { escapeHtml, formatRupiah, formatTanggal, openModal, showToast, terbilang } from '../utils.js';

export function buildReceiptHtml(detail) {
  const { pembayaran, items, sisa_tunggakan_santri, pengaturan } = detail;
  const namaPesantren = pengaturan?.nama_pesantren || 'Pondok Pesantren Bettet';
  const alamat = pengaturan?.alamat_pesantren || 'Bettet, Pamekasan, Jawa Timur';
  const telepon = pengaturan?.telepon_pesantren || '';
  const catatanFooter = pengaturan?.catatan_kwitansi || '';
  const logoUrl = pengaturan?.logo_url || '/img/logo-bettet.png';
  const isVoid = pembayaran.status === 'dibatalkan';
  const words = terbilang(pembayaran.total_bayar);
  const capitalizedWords = words.charAt(0).toUpperCase() + words.slice(1) + ' rupiah';

  return `
    <div class="receipt-box">
      ${isVoid ? `<div class="void-banner">TRANSAKSI DIBATALKAN — ${escapeHtml(pembayaran.alasan_batal || 'Tanpa keterangan')}</div>` : ''}
      <div class="receipt-header">
        <div class="receipt-kop">
          <img src="${escapeHtml(logoUrl)}" alt="Logo Pondok Pesantren Bettet" class="receipt-logo" />
          <div>
            <h3>${escapeHtml(namaPesantren)}</h3>
            <p>${escapeHtml(alamat)}${telepon ? ` • Telp. ${escapeHtml(telepon)}` : ''}</p>
            <p><strong>KWITANSI PEMBAYARAN RESMI SANTRI</strong></p>
          </div>
        </div>
      </div>

      <div class="receipt-meta">
        <div><strong>No. Kwitansi:</strong> ${escapeHtml(pembayaran.nomor_kwitansi)}</div>
        <div><strong>Tanggal:</strong> ${escapeHtml(formatTanggal(pembayaran.tanggal_bayar, true))}</div>
        <div><strong>Nama Santri:</strong> ${escapeHtml(pembayaran.santri_nama)} (${escapeHtml(pembayaran.santri_nis)})</div>
        <div><strong>Metode Bayar:</strong> ${escapeHtml(pembayaran.metode_bayar)}</div>
        <div><strong>Asrama / Kelas:</strong> ${escapeHtml(pembayaran.santri_komplek || '-')} ${pembayaran.santri_kamar ? `/ ${escapeHtml(pembayaran.santri_kamar)}` : ''} • ${escapeHtml(pembayaran.santri_jenjang || '-')} ${escapeHtml(pembayaran.santri_kelas || '')}</div>
        <div><strong>Penyetor:</strong> ${escapeHtml(pembayaran.penyetor || '-')}</div>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>No</th>
              <th>Jenis Tagihan</th>
              <th>Periode</th>
              <th class="money">Tagihan</th>
              <th class="money">Dibayar</th>
              <th class="money">Sisa</th>
            </tr>
          </thead>
          <tbody>
            ${items.map((item, idx) => `
              <tr>
                <td>${idx + 1}</td>
                <td><strong>${escapeHtml(item.jenis_nama)}</strong></td>
                <td>${escapeHtml(item.periode)} <span class="small text-muted">(${escapeHtml(item.tahun_ajaran)})</span></td>
                <td class="money">${formatRupiah(item.nominal_tagihan)}</td>
                <td class="money"><strong>${formatRupiah(item.nominal_bayar)}</strong></td>
                <td class="money">${item.sisa_tagihan === 0 ? 'Lunas' : formatRupiah(item.sisa_tagihan)}</td>
              </tr>
            `).join('')}
          </tbody>
          <tfoot>
            <tr>
              <th colspan="4" style="text-align:right">TOTAL PEMBAYARAN</th>
              <th class="money" style="font-size:14.5px">${formatRupiah(pembayaran.total_bayar)}</th>
              <th></th>
            </tr>
          </tfoot>
        </table>
      </div>

      <div class="receipt-terbilang">
        Terbilang: <strong>${escapeHtml(capitalizedWords)}</strong>
      </div>

      ${pembayaran.catatan ? `<p class="small" style="margin-top:10px"><strong>Catatan:</strong> ${escapeHtml(pembayaran.catatan)}</p>` : ''}
      <p class="small text-muted" style="margin-top:8px">
        Total sisa tunggakan santri per saat ini: <strong>${formatRupiah(sisa_tunggakan_santri)}</strong>
      </p>

      <div class="receipt-signs">
        <div class="receipt-sign-box">
          <div>Penyetor / Wali Santri</div>
          <div class="receipt-sign-line">${escapeHtml(pembayaran.penyetor || 'Wali Santri')}</div>
        </div>
        <div class="receipt-sign-box">
          <div>Bendahara / Petugas</div>
          <div class="receipt-sign-line">${escapeHtml(pembayaran.petugas || 'Bendahara')}</div>
        </div>
      </div>

      ${catatanFooter ? `<p class="small text-muted" style="text-align:center;margin-top:18px;border-top:1px dashed #d1d5db;padding-top:8px">${escapeHtml(catatanFooter)}</p>` : ''}
    </div>
  `;
}

export async function openReceiptModal(pembayaranId) {
  try {
    const detail = await api.getPembayaranDetail(pembayaranId);
    const receiptHtml = buildReceiptHtml(detail);
    const body = openModal(`Kwitansi ${detail.pembayaran.nomor_kwitansi}`, `
      ${receiptHtml}
      <div class="form-actions">
        <button type="button" class="btn btn-outline" id="btn-receipt-close">Tutup</button>
        <button type="button" class="btn btn-primary" id="btn-receipt-print">🖨️ Cetak Kwitansi</button>
      </div>
    `, { wide: true });

    body.querySelector('#btn-receipt-close').addEventListener('click', () => {
      document.getElementById('modal-close').click();
    });
    body.querySelector('#btn-receipt-print').addEventListener('click', () => {
      const printArea = document.getElementById('print-area');
      printArea.innerHTML = receiptHtml;
      window.print();
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

export function printSantriStatement(detail, settings) {
  const { santri, tagihan, summary } = detail;
  const namaPesantren = settings?.nama_pesantren || 'Pondok Pesantren Bettet';
  const alamat = settings?.alamat_pesantren || 'Bettet, Pamekasan, Jawa Timur';
  const logoUrl = settings?.logo_url || '/img/logo-bettet.png';
  const unpaid = tagihan.filter((t) => t.status !== 'lunas');

  const html = `
    <div class="receipt-box">
      <div class="receipt-header">
        <div class="receipt-kop">
          <img src="${escapeHtml(logoUrl)}" alt="Logo Pondok Pesantren Bettet" class="receipt-logo" />
          <div>
            <h3>${escapeHtml(namaPesantren)}</h3>
            <p>${escapeHtml(alamat)}</p>
            <p><strong>KARTU RINCIAN TAGIHAN &amp; TUNGGAKAN SANTRI</strong></p>
          </div>
        </div>
      </div>
      <div class="receipt-meta">
        <div><strong>NIS:</strong> ${escapeHtml(santri.nis)}</div>
        <div><strong>Asrama:</strong> ${escapeHtml(santri.komplek || '-')} ${santri.kamar ? `/ ${escapeHtml(santri.kamar)}` : ''}</div>
        <div><strong>Nama Santri:</strong> ${escapeHtml(santri.nama)}</div>
        <div><strong>Madrasah:</strong> ${escapeHtml(santri.jenjang_madrasah || '-')} ${escapeHtml(santri.kelas_madrasah || '')}</div>
        <div><strong>Wali Santri:</strong> ${escapeHtml(santri.nama_wali || '-')}</div>
        <div><strong>Total Tunggakan:</strong> ${formatRupiah(summary.total_tunggakan)}</div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>No</th>
              <th>Jenis Tagihan</th>
              <th>Periode</th>
              <th class="money">Nominal</th>
              <th class="money">Terbayar</th>
              <th class="money">Sisa</th>
            </tr>
          </thead>
          <tbody>
            ${unpaid.length ? unpaid.map((t, i) => `
              <tr>
                <td>${i + 1}</td>
                <td>${escapeHtml(t.jenis_nama)}</td>
                <td>${escapeHtml(t.periode)} (${escapeHtml(t.tahun_ajaran)})</td>
                <td class="money">${formatRupiah(t.nominal)}</td>
                <td class="money">${formatRupiah(t.terbayar)}</td>
                <td class="money"><strong>${formatRupiah(t.sisa)}</strong></td>
              </tr>
            `).join('') : '<tr><td colspan="6" style="text-align:center">Tidak ada tunggakan aktif (Lunas semua).</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const printArea = document.getElementById('print-area');
  printArea.innerHTML = html;
  window.print();
}
