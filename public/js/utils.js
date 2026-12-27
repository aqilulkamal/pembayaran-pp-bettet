export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatRupiah(amount) {
  const n = Number(amount || 0);
  return 'Rp ' + n.toLocaleString('id-ID');
}

export function formatTanggal(dateStr, withTime = false) {
  if (!dateStr) return '-';
  const clean = String(dateStr).replace(' ', 'T');
  const d = new Date(clean);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  const opts = { day: '2-digit', month: 'short', year: 'numeric' };
  if (withTime) {
    opts.hour = '2-digit';
    opts.minute = '2-digit';
  }
  return d.toLocaleDateString('id-ID', opts);
}

const COLOR_MAP = {
  spp_pondok: 'emerald',
  spp_madrasah: 'teal',
  uang_cawu: 'amber',
  uang_gabah: 'sky',
  uang_akhirussanah: 'indigo'
};

export function billBadgeHtml(kode, nama, warna) {
  const cls = warna || COLOR_MAP[kode] || 'emerald';
  return `<span class="badge badge-${escapeHtml(cls)}">${escapeHtml(nama)}</span>`;
}

export function statusBadgeHtml(status) {
  switch (status) {
    case 'lunas':
      return '<span class="badge badge-success">Lunas</span>';
    case 'cicilan':
      return '<span class="badge badge-warning">Cicilan</span>';
    case 'belum_bayar':
      return '<span class="badge badge-danger">Belum Bayar</span>';
    case 'berhasil':
      return '<span class="badge badge-success">Berhasil</span>';
    case 'dibatalkan':
      return '<span class="badge badge-danger">Dibatalkan</span>';
    case 'Aktif':
      return '<span class="badge badge-success">Aktif</span>';
    default:
      return `<span class="badge badge-neutral">${escapeHtml(status || '-')}</span>`;
  }
}

export function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3600);
}

export function openModal(title, html, options = {}) {
  const overlay = document.getElementById('modal-overlay');
  const dialog = document.getElementById('modal-dialog');
  document.getElementById('modal-title').textContent = title;
  const body = document.getElementById('modal-body');
  body.innerHTML = html;
  dialog.classList.toggle('modal-wide', Boolean(options.wide));
  overlay.classList.remove('hidden');
  return body;
}

export function closeModal() {
  document.getElementById('modal-overlay').classList.add('hidden');
  document.getElementById('modal-body').innerHTML = '';
}

export function downloadCsv(filename, headers, rows) {
  const escapeCsv = (val) => {
    const s = String(val ?? '');
    if (s.includes('"') || s.includes(',') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [
    headers.map(escapeCsv).join(','),
    ...rows.map((r) => r.map(escapeCsv).join(','))
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function terbilang(n) {
  const num = Math.floor(Number(n || 0));
  if (num === 0) return 'nol';
  const satuan = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
  function convert(x) {
    if (x < 12) return satuan[x];
    if (x < 20) return convert(x - 10) + ' belas';
    if (x < 100) return convert(Math.floor(x / 10)) + ' puluh' + (x % 10 ? ' ' + convert(x % 10) : '');
    if (x < 200) return 'seratus' + (x - 100 ? ' ' + convert(x - 100) : '');
    if (x < 1000) return convert(Math.floor(x / 100)) + ' ratus' + (x % 100 ? ' ' + convert(x % 100) : '');
    if (x < 2000) return 'seribu' + (x - 1000 ? ' ' + convert(x - 1000) : '');
    if (x < 1000000) return convert(Math.floor(x / 1000)) + ' ribu' + (x % 1000 ? ' ' + convert(x % 1000) : '');
    if (x < 1000000000) return convert(Math.floor(x / 1000000)) + ' juta' + (x % 1000000 ? ' ' + convert(x % 1000000) : '');
    return convert(Math.floor(x / 1000000000)) + ' miliar' + (x % 1000000000 ? ' ' + convert(x % 1000000000) : '');
  }
  return convert(num).replace(/\s+/g, ' ').trim();
}
