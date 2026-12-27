import { api } from './api.js';
import { closeModal, showToast } from './utils.js';
import { renderDashboard } from './views/dashboard.js';
import { renderKasir } from './views/kasir.js';
import { renderQris } from './views/qris.js';
import { openBulkTagihanModal, renderTagihan } from './views/tagihan.js';
import { renderSantri } from './views/santri.js';
import { renderRiwayat } from './views/riwayat.js';
import { renderLaporan } from './views/laporan.js';
import { renderPengaturan } from './views/pengaturan.js';

const ROUTES = {
  dashboard: {
    title: 'Dashboard Keuangan',
    subtitle: 'Ringkasan pemasukan & 5 jenis tagihan Pondok Pesantren Bettet',
    render: renderDashboard
  },
  kasir: {
    title: 'Loket Kasir Pembayaran',
    subtitle: 'Terima pembayaran tunai, transfer, QRIS otomatis, maupun cicilan santri',
    render: renderKasir
  },
  qris: {
    title: 'Pembayaran Otomatis QRIS',
    subtitle: 'Monitor kode QRIS dinamis, portal wali santri, dan webhook konfirmasi otomatis',
    render: renderQris
  },
  tagihan: {
    title: 'Manajemen Data Tagihan',
    subtitle: 'Kelola SPP Pondok, SPP Madrasah, Uang Cawu, Uang Gabah, dan Uang Akhirussanah',
    render: renderTagihan
  },
  santri: {
    title: 'Data Santri',
    subtitle: 'Kelola profil santri, komplek asrama, kelas madrasah, dan wali santri',
    render: renderSantri
  },
  riwayat: {
    title: 'Riwayat Transaksi',
    subtitle: 'Telusuri kwitansi pembayaran dan kelola pembatalan transaksi',
    render: renderRiwayat
  },
  laporan: {
    title: 'Laporan & Tunggakan',
    subtitle: 'Rekapitulasi per 5 jenis tagihan, metode bayar, dan ekspor CSV Excel',
    render: renderLaporan
  },
  pengaturan: {
    title: 'Pengaturan & Tarif Tagihan',
    subtitle: 'Identitas Pondok Pesantren Bettet dan nominal default 5 jenis tagihan',
    render: renderPengaturan
  }
};

const app = {
  currentRoute: 'dashboard',
  state: {
    dashboardYear: '',
    kasirSantriId: null,
    tagihanJenisKode: ''
  },
  refreshShellBrand(settings) {
    if (!settings) return;
    const nameEl = document.getElementById('sidebar-pesantren-name');
    const yearEl = document.getElementById('sidebar-tahun-ajaran');
    if (nameEl && settings.nama_pesantren) nameEl.textContent = settings.nama_pesantren;
    if (yearEl && settings.tahun_ajaran_aktif) yearEl.textContent = settings.tahun_ajaran_aktif;
    if (settings.logo_url) {
      document.querySelectorAll('.brand-logo-img').forEach((img) => {
        img.src = settings.logo_url;
      });
      const favicon = document.querySelector('link[rel="icon"]');
      if (favicon) favicon.href = settings.logo_url;
    }
  },
  async navigate(routeName) {
    const route = ROUTES[routeName] || ROUTES.dashboard;
    this.currentRoute = ROUTES[routeName] ? routeName : 'dashboard';

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.route === this.currentRoute);
    });

    document.getElementById('page-title').textContent = route.title;
    document.getElementById('page-subtitle').textContent = route.subtitle;

    // Close mobile sidebar if open
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-backdrop').classList.remove('open');

    const content = document.getElementById('app-content');
    content.innerHTML = '<div class="loading-state">Memuat data...</div>';
    try {
      await route.render(content, this);
    } catch (err) {
      content.innerHTML = `<div class="card empty-state">Gagal memuat halaman: ${err.message}</div>`;
      showToast(err.message, 'error');
    }
  }
};

async function init() {
  document.getElementById('sidebar-nav').addEventListener('click', (e) => {
    const btn = e.target.closest('.nav-item');
    if (btn && btn.dataset.route) {
      app.navigate(btn.dataset.route);
    }
  });

  document.getElementById('btn-quick-kasir').addEventListener('click', () => {
    app.navigate('kasir');
  });

  document.getElementById('btn-quick-bulk').addEventListener('click', () => {
    openBulkTagihanModal(async () => {
      if (['dashboard', 'tagihan', 'santri', 'laporan'].includes(app.currentRoute)) {
        await app.navigate(app.currentRoute);
      }
    });
  });

  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('modal-overlay').addEventListener('click', (e) => {
    if (e.target.id === 'modal-overlay') closeModal();
  });

  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    sidebar.classList.add('open');
    backdrop.classList.add('open');
  });
  backdrop.addEventListener('click', () => {
    sidebar.classList.remove('open');
    backdrop.classList.remove('open');
  });

  try {
    const settings = await api.getSettings();
    app.refreshShellBrand(settings);
  } catch {
    // Ignore initial brand fetch error; view will surface if backend down
  }

  await app.navigate('dashboard');
}

init();
