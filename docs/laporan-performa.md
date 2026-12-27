# Laporan Uji & Audit Performa — Aplikasi Pembayaran Pondok Pesantren Bettet

**Tanggal:** 25 Desember 2026  
**Proyek:** `pembayaran-pp-bettet` (Node.js `v24.22.0` + `node:sqlite` + Vanilla ES Modules)  
**Cakupan:** Backend REST API (`src/app.js`), lapisan database & logika transaksi (`src/db.js`, `src/store.js`), generator QR/QRIS (`src/qr.js`, `src/qris.js`), serta antarmuka frontend (`public/js/*`).

---

## 1. Ringkasan Eksekutif & Status Pengujian

Aplikasi memiliki fondasi arsitektur yang **ringan dan cepat untuk skala lokal pesantren** (tanpa dependensi npm runtime, menggunakan SQLite mode `WAL` dan transaksi atomik `BEGIN IMMEDIATE`). Namun, audit kode statis menemukan beberapa **bottleneck skalabilitas** yang akan terasa ketika data berkembang di atas **500–2.000 santri** atau ribuan riwayat transaksi pembayaran.

### Status Eksekusi Benchmark Otomatis
| Komponen | Status | Keterangan |
| --- | --- | --- |
| Skrip benchmark [scripts/benchmark.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/scripts/benchmark.js) | **Siap dipakai** | Mengukur 500 santri, 4.500 tagihan, 150 transaksi pembayaran, encoder QR/QRIS, memori, dan beban konkurensi HTTP. |
| Eksekusi awal `node scripts/benchmark.js` | **Berhenti pada warmup** | Berhasil membuat DB, mengisi 500 santri + 4.500 tagihan + 150 pembayaran (±15 dtk total termasuk cold start Windows/OneDrive), lalu berhenti di `lookupSantriByNis("PERF-0NaN")` karena panggilan warmup `fn()` belum mengirim argumen `0`. Bug sudah diperbaiki menjadi `fn(0)`. |
| Eksekusi ulang benchmark & unit test | **Belum dijalankan** | Izin perintah lanjutan ditolak pada sesi ini, sehingga **metrik angka live (p50/p95/p99, req/s, ops/s, RSS/Heap) belum dapat dilaporkan**. |

> **Catatan Kejujuran Pengukuran:** Seluruh temuan di Bagian 2 merupakan hasil **audit statis langsung dari kode sumber proyek**, bukan angka estimasi yang diklaim sebagai hasil benchmark live.

---

## 2. Temuan Audit Performa (Berdasarkan Kode Aktual)

### Ringkasan Prioritas

| ID | Prioritas | Komponen | Masalah Utama | Dampak Skalabilitas |
| --- | --- | --- | --- | --- |
| **P-01** | **Kritis** | [store.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/src/store.js#L646-L716) | Query **N+1** pada `listPembayaran()` tanpa `LIMIT` | 1 + N kueri SQLite setiap buka Riwayat/Dashboard |
| **P-02** | **Kritis** | [store.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/src/store.js#L901) | `getDashboard()` memanggil `listPembayaran({ status: 'berhasil' }).slice(0, 6)` | Memuat & N+1 seluruh riwayat transaksi hanya untuk menampilkan 6 baris |
| **P-03** | **Tinggi** | [db.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/src/db.js#L180-L186) | Index database kurang pada `pembayaran_detail` & index komposit | Full-table scan saat join, filter status, dan cek kedaluwarsa QRIS |
| **P-04** | **Tinggi** | [store.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/src/store.js#L1141-L1180) & [qrisModal.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/public/js/components/qrisModal.js#L186-L202) | `renderQrSvg()` dihitung ulang setiap polling status 2 detik | Beban CPU sinkron berulang untuk setiap klien QRIS aktif |
| **P-05** | **Tinggi** | [store.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/src/store.js#L359-L401) & `public/js/views/*` | Tidak ada **pagination** di `listSantri`, `listTagihan`, `listPembayaran`, `getLaporan` | Payload JSON & jumlah node DOM membesar linear dengan data |
| **P-06** | **Sedang** | [app.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/src/app.js#L130-L157) | Tidak ada `Cache-Control`/`ETag` statis & tanpa kompresi `gzip`/`brotli` | Transfer file statis & JSON besar berulang setiap refresh |
| **P-07** | **Sedang** | [store.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/src/store.js) | `db.prepare()` dipanggil ulang di setiap request | Overhead kompilasi statement SQLite berulang |
| **P-08** | **Sedang** | [kasir.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/public/js/views/kasir.js#L244-L253) | Re-render seluruh DOM Kasir pada setiap ketikan pencarian santri | Layout thrashing & lag input saat daftar tagihan panjang |
| **P-09** | **Sedang** | [store.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/src/store.js#L1178) & [store.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/src/store.js#L1395-L1401) | `expireOverdueQris()` mengeksekusi `UPDATE` pada tiap request baca status QRIS | Lock tulis SQLite tidak perlu saat polling baca |
| **P-10** | **Rendah** | [qr.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/src/qr.js#L345-L398) | `penaltyScore()` mengalokasi array kolom baru di tiap mask (8×2) | Alokasi GC ekstra saat generate QR Code |
| **P-11** | **Rendah** | [app.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/src/app.js#L140-L147) | `fs.existsSync` + `fs.statSync` sinkron pada setiap request statis | Sedikit overhead I/O sinkron di Windows/OneDrive |

---

### Detail Temuan Utama

#### P-01 & P-02 — Pola N+1 di `listPembayaran()` dan Dashboard
Pada [store.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/src/store.js#L698-L716):
- Query utama mengambil **seluruh** transaksi `pembayaran` tanpa `LIMIT/OFFSET`.
- Di dalam loop `for (const row of rows)`, query `SELECT ... FROM pembayaran_detail` dijalankan ulang per transaksi.
- Lebih parah lagi, `getDashboard()` memanggil `listPembayaran({ status: 'berhasil' }).slice(0, 6)` sehingga **semua transaksi historis** di-query lengkap beserta N+1 detailnya hanya untuk mengambil 6 baris terbaru.

**Rekomendasi:**
1. Tambahkan opsi `limit`/`offset` pada `listPembayaran()` dan kirim `limit: 6` dari `getDashboard()`.
2. Ganti loop N+1 dengan 1 query batch `WHERE pd.pembayaran_id IN (?, ?, ...)` lalu kelompokkan di `Map` JS.

#### P-03 — Kekurangan Index Komposit & Index Foreign Key
Index yang ada saat ini di [db.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/src/db.js#L180-L186) baru mencakup kolom tunggal (`santri_id`, `jenis_tagihan_id`, `status`, `tanggal_bayar`, `total_bayar`).

**Index tambahan yang disarankan:**
```sql
CREATE INDEX IF NOT EXISTS idx_pembayaran_detail_pembayaran ON pembayaran_detail(pembayaran_id);
CREATE INDEX IF NOT EXISTS idx_pembayaran_detail_tagihan ON pembayaran_detail(tagihan_id);
CREATE INDEX IF NOT EXISTS idx_tagihan_tahun_status ON tagihan(tahun_ajaran, status);
CREATE INDEX IF NOT EXISTS idx_tagihan_santri_status ON tagihan(santri_id, status);
CREATE INDEX IF NOT EXISTS idx_pembayaran_status_tanggal ON pembayaran(status, tanggal_bayar);
CREATE INDEX IF NOT EXISTS idx_qris_status_expired ON transaksi_qris(status, expired_at);
```

#### P-04 & P-09 — Beban Polling Status QRIS Real-Time
Saat modal QRIS terbuka ([qrisModal.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/public/js/components/qrisModal.js#L186-L202)), browser memanggil `GET /api/qris/:orderId/status` setiap **2 detik**.
Di server:
- `getQrisTransaction()` memanggil `expireOverdueQris()` (operasi `UPDATE` tulis pada SQLite).
- `enrichQrisRow()` selalu memanggil `renderQrSvg(row.qris_payload)` (menjalankan encoder ISO/IEC 18004 + evaluasi 8 mask!) serta `getSettings()` meskipun klien **sudah memegang SVG QR**.

**Rekomendasi:**
1. Tambahkan query parameter `?include_qr=0` untuk polling status dari `qrisModal.js` agar SVG tidak dibuat & dikirim ulang setiap 2 detik.
2. Tambahkan cache in-memory (`Map`) sederhana untuk hasil `renderQrSvg(payload)` (maks. 200 entri).
3. Batasi `expireOverdueQris()` dengan interval minimal (mis. maks. 1× per 10 detik) atau jalankan di background timer agar polling baca murni *read-only*.

#### P-05 — Pagination & Skalabilitas DOM Frontend
Pada **Data Tagihan**, **Data Santri**, dan **Riwayat Transaksi**, seluruh baris dirender langsung via string template `innerHTML` dalam satu `<table>`. Pada skala 1.000 santri × 9 tagihan/tahun = **9.000 baris** (`> 70.000` elemen DOM), browser akan melambat saat membuka tab tagihan maupun memfilter.

**Rekomendasi:** Terapkan server-side pagination (`page`, `page_size` default 50–100 baris) beserta metadata `{ items, total, page, page_size }`.

#### P-06 — Caching HTTP & Kompresi Response
[app.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/src/app.js) belum mengirim:
- `Cache-Control` / `ETag` untuk aset statis (`.js`, `.css`, `.png`).
- Kompresi `gzip` (`node:zlib`) untuk response JSON > 1 KB (bisa memangkas ukuran payload API daftar tagihan/laporan sebesar 70–85%).

#### P-08 — Optimasi Input Pencarian Kasir
Di [kasir.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/public/js/views/kasir.js#L244-L253), setiap ketikan di `#kasir-search-santri` memanggil `render()` penuh sehingga seluruh tabel tagihan dan form pembayaran dibangun ulang lalu fokus kursor dipulihkan manual.

**Rekomendasi:** Perbarui hanya kontainer `.santri-picker-list` saat `input` pencarian berubah.

#### Faktor Lingkungan: Folder OneDrive
Workspace dan database SQLite (`data/pesantren-bettet.db`, `-wal`, `-shm`) berada di dalam folder **OneDrive** (`c:\Users\ronal\OneDrive\pembayaran pp bettet`). Sinkronisasi otomatis OneDrive terhadap file `-wal` dan `-shm` SQLite dapat menimbulkan **latensi I/O ekstra** maupun risiko *file lock conflict* saat transaksi padat.

**Rekomendasi:** Pada lingkungan produksi/operasional pondok, arahkan variabel lingkungan `DB_PATH` ke folder lokal di luar OneDrive (misalnya `C:\DataPesantren\pesantren-bettet.db`), dan jadwalkan backup rutin ke OneDrive.

---

## 3. Cara Menjalankan Uji Performa Live & Mencatat Hasil

Skrip benchmark siap pakai sudah tersedia di [scripts/benchmark.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/scripts/benchmark.js) (sudah diperbaiki bug warmup `fn(0)`). Jalankan di PowerShell dari folder proyek:

```powershell
node scripts/benchmark.js
```

Skrip menggunakan database SQLite sementara di `os.tmpdir()` (aman, **tidak menyentuh** `data/pesantren-bettet.db`) dan mencetak JSON lengkap berisi metrik berikut:

| Kategori Pengujian | Beban Uji | Metrik yang Dilaporkan |
| --- | --- | --- |
| Inisialisasi & Seeding | 500 santri, 4.500 tagihan, 150 pembayaran | `db_init_ms`, `seed_total_ms`, `payments_total_ms` |
| Kueri Store SQLite | 30–50 iterasi per kueri | `avg`, `p50`, `p95`, `p99`, `ops_per_sec` |
| Encoder QR & EMVCo QRIS | 30–1.000 iterasi | `avg`, `p50`, `p95`, `ops_per_sec` |
| HTTP REST API Konkuren | 40–200 req (10–20 koneksi paralel) | `req_per_sec`, `p50`, `p95`, `p99`, `errors` |
| Memori Proses Node.js | Awal vs akhir benchmark | `rss_start/end`, `heap_used_start/end` (MB) |

### Target SLA Ideal (Skala Pondok ≤ 1.000 Santri)
| Endpoint / Operasi | Target p95 | Target Error Rate |
| --- | --- | --- |
| `GET /api/health` | < 5 ms | 0% |
| `GET /api/dashboard` | < 30 ms | 0% |
| `GET /api/portal/santri?nis=...` | < 20 ms | 0% |
| `GET /api/qris/:orderId/status` (tanpa re-render SVG) | < 10 ms | 0% |
| `GET /api/tagihan` (dengan pagination 50 baris) | < 25 ms | 0% |
| `GET /api/laporan` | < 50 ms | 0% |
| `renderQrSvg()` | < 15 ms | 0% |

---

## 4. Rencana Optimasi yang Direkomendasikan

1. **Tahap 1 — Dampak Terbesar & Risiko Rendah (Quick Wins):**
   - Hilangkan N+1 di `listPembayaran()` + batasi `getDashboard()` hanya mengambil 6 transaksi terbaru.
   - Tambahkan 6 index SQLite baru di [db.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/src/db.js).
   - Pisahkan `?include_qr=0` pada polling QRIS dan cache hasil `renderQrSvg()`.
2. **Tahap 2 — Skalabilitas Menengah (1.000–5.000 Santri):**
   - Tambahkan server-side pagination untuk tagihan, santri, dan riwayat.
   - Tambahkan kompresi `gzip` (`node:zlib`) & header `Cache-Control`/`ETag` di [app.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/src/app.js).
   - Perbarui DOM parsial pada pencarian santri di [kasir.js](file:///c:/Users/ronal/OneDrive/pembayaran%20pp%20bettet/public/js/views/kasir.js).
3. **Tahap 3 — Ketahanan Operasional:**
   - Pindahkan lokasi file database produksi (`DB_PATH`) ke luar folder sinkronisasi OneDrive.
   - Siapkan backup terjadwal SQLite (`VACUUM INTO ...`).
