# Sistem Pembayaran Santri — Pondok Pesantren Bettet

Aplikasi web manajemen tagihan dan loket pembayaran santri berbasis Node.js & SQLite dengan dukungan 5 jenis tagihan utama:
1. **SPP Pondok**
2. **SPP Madrasah**
3. **Uang Cawu**
4. **Uang Gabah**
5. **Uang Akhirussanah**

## Fitur Utama
- **Dashboard Keuangan**: Ringkasan pemasukan, tunggakan, dan progres pelunasan untuk ke-5 jenis tagihan.
- **Loket Kasir Pembayaran**: Pencarian santri cepat, bayar banyak tagihan sekaligus dalam 1 kwitansi, dukungan cicilan/angsuran, dan cetak kwitansi resmi.
- **Pembayaran Otomatis QRIS**:
  - Generator **QR Code ISO/IEC 18004 (SVG)** & **EMVCo Dynamic QRIS (CRC16-CCITT)** tanpa ketergantungan paket eksternal.
  - Mendukung 3 mode operasi di menu **Pengaturan & Tarif**:
    1. **Mode Simulasi / Uji Lokal** (siap langsung dicoba dengan tombol simulasi bayar masuk).
    2. **QRIS Dinamis dari QRIS Statis Pesantren + Webhook** (konversi otomatis string QRIS statis pesantren menjadi QRIS dinamis sesuai nominal + opsional kode unik 3 digit).
    3. **Midtrans Core API** (siap sambung Server Key Sandbox/Production + verifikasi webhook SHA-512 otomatis).
  - Polling status otomatis real-time: saat pembayaran diterima, tagihan santri otomatis lunas/cicilan dan kwitansi resmi langsung terbit.
- **Portal Bayar Mandiri Wali Santri (`/bayar.html`)**: Wali santri cukup memasukkan **NIS** untuk melihat 5 tagihan aktif dan membayar otomatis via QRIS.
- **Manajemen & Generate Tagihan Massal**: Buat tagihan otomatis untuk seluruh santri aktif atau per komplek/jenjang dengan pencegahan duplikasi.
- **Data Santri**: Kelola profil santri, asrama/komplek, kelas madrasah, data wali, dan rincian tunggakan per santri.
- **Riwayat Transaksi & Pembatalan (Void)**: Telusuri transaksi, cetak ulang kwitansi, atau batalkan transaksi salah input secara aman.
- **Laporan & Ekspor CSV**: Rekapitulasi penerimaan dan piutang per jenis tagihan serta ekspor laporan ke CSV (siap buka di Excel).

## Endpoint Webhook Otomatis QRIS
- **Custom / Mutasi Bank Listener**: `POST /api/qris/webhook` (header `x-webhook-secret` atau field `secret`, dengan `order_id` atau `amount` tepat).
- **Midtrans Notification**: `POST /api/qris/webhook/midtrans` (verifikasi `signature_key` SHA-512 otomatis).

## Cara Menjalankan
Membutuhkan **Node.js v22.5+** (diuji pada Node.js v24):

```bash
node server.js
```

Atau:
```bash
npm start
```

Buka browser dan akses `http://localhost:3000` (atau port sesuai variabel lingkungan `PORT`).

## Menjalankan Pengujian
```bash
node --test tests/app.test.js
```
