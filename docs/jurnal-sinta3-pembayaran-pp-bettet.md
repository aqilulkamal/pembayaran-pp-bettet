> [!IMPORTANT]
> **Catatan Penyiapan Naskah (Hapus blok ini sebelum dikirim ke jurnal)**
> 1. **Keselarasan Template (`document.pdf`):** Naskah ini disusun mengikuti struktur dan gaya *Sistemasi: Jurnal Sistem Informasi* (ISSN: 2302-8149, e-ISSN: 2540-9719, terakreditasi **Sinta 3**) sesuai file `document.pdf`: Judul (ID/EN), Penulis & Afiliasi, Abstrak/Abstract, Kata kunci/Keywords, Bagian 1–5 tanpa sub-bab di Pendahuluan & Kesimpulan, Ucapan Terima Kasih, dan Referensi gaya **IEEE**.
> 2. **Klarifikasi `document.doc`:** File `document.doc` yang terlampir berisi **Panduan Penulisan Proposal Skripsi/TA Fakultas Teknik UIM (FT-UIM) Pamekasan Tahun 2023/2024**, bukan naskah kajian literatur/celah penelitian khusus pembayaran pesantren. Oleh karena itu, celah penelitian (*research gap*) pada naskah ini dirumuskan dari perbandingan literatur ilmiah bereputasi terkini mengenai sistem pembayaran pesantren, integrasi *payment gateway*/QRIS, keamanan *webhook*, dan basis data ringan, sedangkan afiliasi penulis diselaraskan dengan FT-UIM Pamekasan. Apabila ada file kajian literatur lain yang sebenarnya dimaksud, silakan kirimkan agar bagian *gap* dapat disesuaikan.
> 3. **Kejujuran Data Pengujian Live:** Seluruh spesifikasi arsitektur, skema basis data, *endpoint* REST API, algoritma QR/QRIS, kasus uji di `tests/app.test.js`, dan temuan audit statis (P-01 s.d. P-11) berasal langsung dari kode sumber proyek ini. Karena eksekusi perintah `node --test` dan `node scripts/benchmark.js` belum dijalankan pada sesi ini, angka eksekusi *live* (status *pass/fail* aktual, latensi p50/p95/p99, throughput req/s, RSS/Heap, serta skor SUS/UAT responden lapangan) diberi penanda `[ISI HASIL ...]` agar dapat dilengkapi dari pengukuran nyata sebelum pengiriman (*submission*).
> 4. **Identitas & Tanggal:** Identitas penulis (`Moh. Aqilul Kamal`, `aqilulkamal@gmail.com`) dan tanggal (`29 December 2026`) sudah diisi; tanggal `revised` dan `accepted` nantinya akan diperbarui oleh editor jurnal saat proses *review*. Hapus blok catatan penyiapan ini sebelum *submit*.

---

# Sistemasi: Jurnal Sistem Informasi

*Volume XX, Nomor X, 2026: 1–16* | *ISSN: 2302-8149* | *e-ISSN: 2540-9719*  
*http://sistemasi.ftik.unisi.ac.id*

<div align="center">

# **Rancang Bangun Website untuk Pembayaran Tagihan Pondok Pesantren Bettet**

### ***Design and Development of a Web-Based Billing Payment System for Pondok Pesantren Bettet***

**Moh. Aqilul Kamal\***  
Program Studi Teknik Informatika, Fakultas Teknik, Universitas Islam Madura  
Jl. Bettet, Kec. Pamekasan, Kab. Pamekasan, Prov. Jawa Timur, Indonesia  
*\*e-mail: aqilulkamal@gmail.com*

*(received: 29 December 2026, revised: 29 December 2026, accepted: 29 December 2026)*

</div>

---

## **Abstrak**

Pengelolaan pembayaran tagihan santri di pondok pesantren umumnya melibatkan beragam jenis iuran dengan siklus penagihan berbeda—mulai dari bulanan, caturwulan, hingga tahunan—sehingga pencatatan manual rentan menimbulkan kesalahan perhitungan, keterlambatan rekonsiliasi, dan kurangnya transparansi bagi wali santri. Selain itu, banyak sistem pembayaran pendidikan yang telah dikembangkan masih bergantung pada tumpukan perangkat lunak berat, mengandalkan konfirmasi bukti transfer secara manual, atau menyerahkan seluruh pembuatan kode pembayaran kepada layanan pihak ketiga berbiaya. Penelitian ini bertujuan merancang dan membangun aplikasi *website* pembayaran tagihan khusus Pondok Pesantren Bettet yang mencakup lima jenis tagihan (SPP Pondok, SPP Madrasah, Uang Cawu, Uang Gabah, dan Uang Akhirussanah) dengan dukungan transaksi atomik, pembangkitan QRIS dinamis mandiri berstandar EMVCo, serta verifikasi *webhook* otomatis. Pengembangan sistem menggunakan pendekatan *Waterfall* dengan arsitektur ringan tanpa dependensi *runtime* eksternal berbasis Node.js (`node:sqlite` mode *Write-Ahead Logging*/WAL, `node:http`, `node:crypto`) dan *frontend* *Single Page Application* (SPA) menggunakan Vanilla ES Modules. Evaluasi kualitas sistem dirancang melalui pengujian unit dan integrasi otomatis (*automated testing*) terhadap integritas transaksi, invarian matematis *encoder* QR ISO/IEC 18004 dan CRC16-CCITT, verifikasi keamanan *webhook* (SHA-512 dan perbandingan *timing-safe*), serta audit statis performa arsitektur. Hasil perancangan menghasilkan tujuh tabel relasional ternormalisasi, delapan modul administrasi bendahara, portal mandiri wali santri, serta 32 *endpoint* REST API yang terhubung ke dua skema *webhook* otomatis yang bersifat idempoten. Audit statis performa turut mengidentifikasi 11 temuan skalabilitas (P-01 hingga P-11), dengan prioritas utama pada pola kueri N+1 di riwayat pembayaran, ketiadaan indeks komposit, dan pembangkitan ulang SVG QR pada siklus *polling* 2 detik. Penelitian ini memberikan kontribusi praktis berupa arsitektur referensi pembayaran pesantren yang hemat sumber daya, mudah dipelihara, dan mendukung kesiapan operasional QRIS dinamis.

**Kata kunci:** *emvco qris*, *node.js*, *pembayaran tagihan pesantren*, *sqlite wal*, *webhook otomatis*.

## ***Abstract***

*Managing student tuition and fee payments in Islamic boarding schools (pondok pesantren) typically involves multiple fee categories with heterogeneous billing cycles—monthly, four-monthly, and annual—making manual bookkeeping prone to calculation errors, delayed reconciliation, and limited transparency for guardians. Furthermore, existing educational payment systems frequently rely on heavy runtime stacks, manual transfer-receipt verification, or full dependence on paid third-party payment services. This study aims to design and develop a web-based billing payment system tailored for Pondok Pesantren Bettet covering five institutional fee types (SPP Pondok, SPP Madrasah, Uang Cawu, Uang Gabah, and Uang Akhirussanah), featuring atomic transaction processing, self-contained EMVCo-compliant dynamic QRIS generation, and automated webhook verification. The system was developed using the Waterfall methodology with a zero-runtime-dependency architecture built on Node.js (`node:sqlite` in Write-Ahead Logging/WAL mode, `node:http`, `node:crypto`) and a modular Vanilla ES Modules Single Page Application (SPA). System evaluation combines automated unit and integration test suites covering transactional integrity, ISO/IEC 18004 QR and CRC16-CCITT mathematical invariants, webhook security verification (SHA-512 and timing-safe secret comparison), and static architectural performance auditing. The resulting platform comprises seven normalized relational tables, eight treasurer administration modules, a guardian self-service portal, and 32 REST API endpoints integrated with two idempotent webhook handlers. Static performance auditing additionally identified 11 scalability findings (P-01 to P-11), prioritized around an N+1 query pattern in payment history, missing composite indexes, and redundant QR SVG re-rendering during 2-second status polling. This study contributes a lightweight, maintainable reference architecture for pesantren digital payment systems ready for dynamic QRIS deployment.*

***Keywords:*** *automated webhook*, *emvco qris*, *node.js*, *pesantren billing payment*, *sqlite wal*.

---

## **1 Pendahuluan**

Transformasi digital di sektor pendidikan Islam, khususnya pondok pesantren, menjadi kebutuhan mendesak untuk meningkatkan akurasi pencatatan keuangan, efisiensi layanan administrasi, dan akuntabilitas terhadap wali santri. Berbeda dari sekolah umum yang umumnya hanya mengelola Sumbangan Pembinaan Pendidikan (SPP) bulanan, operasional pondok pesantren melibatkan struktur iuran yang lebih majemuk karena memadukan pengelolaan asrama, pendidikan madrasah, kegiatan evaluasi belajar, kebutuhan konsumsi pokok, serta peringatan tahunan pesantren [1], [2]. Di Pondok Pesantren Bettet, Pamekasan, kompleksitas tersebut tecermin pada lima jenis tagihan inti dengan siklus yang berbeda, yaitu SPP Pondok (bulanan), SPP Madrasah (bulanan), Uang Cawu (caturwulan), Uang Gabah (tahunan), dan Uang Akhirussanah (tahunan).

Pengelolaan tagihan majemuk secara konvensional menggunakan buku besar atau lembar kerja terpisah menimbulkan sejumlah kendala operasional. Bendahara membutuhkan waktu lama untuk menerbitkan tagihan massal, melacak cicilan parsial per jenis iuran, menerbitkan kwitansi bernomor urut, serta menyusun rekapitulasi tunggakan per santri maupun per komplek asrama. Risiko pencatatan ganda, selisih hitung sisa tagihan, dan kesulitan pembatalan transaksi (*void*) tanpa merusak histori saldo juga meningkat seiring bertambahnya jumlah santri [3], [4]. Di sisi wali santri, ketiadaan portal mandiri menyebabkan proses pengecekan tunggakan dan konfirmasi pembayaran masih bergantung pada kehadiran fisik di loket atau pengiriman bukti transfer secara manual.

Berbagai penelitian terdahulu telah berupaya mendigitalisasi sistem pembayaran pendidikan berbasis web. Pada lingkup pondok pesantren, Ma'arif et al. [1] merancang sistem pembayaran syahriyah berbasis web menggunakan PHP dan MySQL dengan metode *Waterfall*, sedangkan Meishanti et al. [2] serta Rusmiati et al. [3] membangun sistem pengelolaan keuangan dan pembayaran SPP pesantren berbasis web untuk menggantikan pembukuan fisik. Pada jenjang sekolah umum, Apriansyah Z. et al. [4] mengembangkan sistem pembayaran SPP berbasis web guna mempermudah pelaporan administrasi, sementara Sabara dan Heriyanto [7] menerapkan *Virtual Account* untuk membantu rekonsiliasi otomatis. Selanjutnya, integrasi *payment gateway* pihak ketiga seperti Midtrans telah diadopsi oleh Anwar et al. [5], Pramita et al. [6], dan Rikardo [8] untuk memfasilitasi kanal pembayaran digital secara waktu nyata (*real-time*).

Meskipun demikian, sintesis terhadap penelitian terdahulu tersebut mengungkap beberapa celah penelitian (*research gap*) yang belum terjawab secara terpadu. Pertama, mayoritas sistem pembayaran pesantren [1]–[3] masih terbatas pada pencatatan pembayaran oleh bendahara atau validasi manual, belum mengintegrasikan mekanisme pembayaran *Quick Response Code Indonesian Standard* (QRIS) dinamis dengan rekonsiliasi otomatis melalui *webhook*. Kedua, penelitian yang telah mengadopsi *payment gateway* [5], [6], [8] umumnya bergantung penuh pada ekosistem berbayar pihak ketiga dan tumpukan server PHP–MySQL konvensional, tanpa menyediakan mekanisme konversi QRIS statis milik pesantren menjadi QRIS dinamis berstandar EMVCo secara mandiri maupun alternatif kode unik untuk pencocokan mutasi lokal. Ketiga, aspek keandalan teknis tingkat sistem—seperti penjaminan atomisitas transaksi pada pembayaran *multi-bill* dan pembatalan kwitansi (*rollback*), verifikasi kriptografi *webhook* yang tahan serangan *timing* dan idempoten, pemodelan QR Code ISO/IEC 18004 tanpa dependensi pustaka eksternal, serta audit skalabilitas kueri basis data ringan—jarang dibahas secara eksplisit dalam publikasi sistem pembayaran pesantren [1]–[4].

Berdasarkan celah penelitian tersebut, kebaruan (*novelty*) penelitian ini terletak pada integrasi empat kapabilitas dalam satu arsitektur aplikasi web ringan tanpa dependensi *runtime* eksternal (*zero-runtime-dependency*): (1) pemodelan lima jenis tagihan multi-siklus spesifik pesantren dengan transaksi atomik SQLite mode *Write-Ahead Logging* (WAL) untuk pembayaran gabungan, cicilan parsial, dan pembatalan (*void*); (2) implementasi mandiri *encoder* QR Code ISO/IEC 18004 dan konverter EMVCo QRIS statis-ke-dinamis dengan *checksum* CRC16-CCITT; (3) dukungan *dual-mode* verifikasi otomatis *webhook*—baik *webhook* mutasi/kustom berproteksi `timingSafeEqual` dengan kode unik 3 digit maupun *webhook* Midtrans terverifikasi SHA-512 yang bersifat idempoten; serta (4) evaluasi arsitektur berbasis pengujian otomatis dan audit performa statis untuk memetakan *bottleneck* skalabilitas sejak tahap awal.

Urgensi penelitian ini terletak pada kebutuhan pondok pesantren berskala kecil hingga menengah akan sistem pembayaran yang akurat, aman, mudah dioperasikan pada infrastruktur lokal sederhana, namun tetap siap terhubung dengan ekosistem pembayaran digital nasional (QRIS). Oleh karena itu, tujuan penelitian ini adalah merancang, membangun, dan mengevaluasi *website* pembayaran tagihan Pondok Pesantren Bettet yang mendukung pengelolaan lima jenis tagihan multi-siklus, layanan portal cek dan bayar mandiri wali santri, otomatisasi rekonsiliasi QRIS, serta identifikasi rekomendasi optimasi performa untuk skalabilitas jangka panjang.

---

## **2 Tinjauan Literatur**

### 2.1 Penelitian Terdahulu

Kajian terhadap penelitian sebelumnya dilakukan untuk memetakan perkembangan sistem informasi pembayaran pendidikan, khususnya di lingkungan pondok pesantren dan integrasi gerbang pembayaran digital. Pada konteks pesantren, Ma'arif et al. [1] mengembangkan sistem informasi pembayaran syahriyah berbasis web menggunakan metode *Waterfall*, PHP, dan MySQL yang mampu mempercepat pencatatan iuran bulanan dibandingkan buku besar manual. Senada dengan itu, Meishanti et al. [2] merancang sistem informasi pengelolaan keuangan berbasis web di Pondok Pesantren Al-Hidayah Rantau Rasau untuk mengintegrasikan data transaksi antara bendahara dan pihak yayasan. Rusmiati et al. [3] juga membangun sistem pembayaran SPP berbasis web bagi Pondok Pesantren Darul Musthofa untuk meminimalkan kehilangan arsip fisik serta duplikasi pencatatan. Meskipun ketiga studi tersebut berhasil mendigitalisasi proses pencatatan, mekanisme pelunasan masih berpusat pada input petugas bendahara tanpa integrasi QRIS dinamis ataupun *webhook* rekonsiliasi otomatis.

Pada domain sekolah menengah, Apriansyah Z. et al. [4] menerbitkan rancang bangun sistem informasi pembayaran SPP berbasis web pada jurnal *Sistemasi* yang berfokus pada ketepatan pencatatan dan penyusunan laporan keuangan. Perkembangan berikutnya mengarah pada otomatisasi transaksi nontunai. Sabara dan Heriyanto [7] menerapkan *Virtual Account* berbasis web untuk mempercepat pencocokan pembayaran siswa. Selanjutnya, Rikardo [8] memanfaatkan *payment gateway* Midtrans berbasis web (PHP/MySQL) untuk memproses pembayaran SPP, Pramita et al. [6] mengintegrasikan Midtrans pada platform Android dengan metode *Agile*, dan Anwar et al. [5] menggabungkan Midtrans *payment gateway* dengan *WhatsApp gateway* berbasis *mobile web* untuk meningkatkan jangkauan notifikasi kepada orang tua siswa.

Dari sisi keamanan pembayaran berbasis kode QR, Maretmy et al. [9] menyoroti bahwa standar QRIS yang mengacu pada format EMVCo dan *checksum* CRC16-CCITT terutama menjamin integritas struktural data terhadap kesalahan baca, namun tetap memerlukan mekanisme kriptografi tambahan (seperti HMAC dan tokenisasi) pada alur transaksi untuk mencegah manipulasi dan serangan *phishing*. Sementara itu, pada aspek penyimpanan data ringan, Gaffney et al. [10] menjelaskan evolusi arsitektur SQLite beserta mode *Write-Ahead Logging* (WAL) yang memungkinkan pembacaan dan penulisan berlangsung lebih konkuren dengan beban operasional rendah, sedangkan Park et al. [11] mengkaji biaya I/O serta mekanisme konsistensi transaksional pada SQLite WAL. Pada ranah evaluasi performa aplikasi web modern, Cahyono et al. [17] menekankan bahwa kualitas pengalaman pengguna tidak hanya dipengaruhi oleh ketersediaan fitur, melainkan juga efisiensi proses *rendering* dan manajemen sumber daya pada arsitektur *client-side*. Ringkasan posisi penelitian ini dibandingkan studi terdahulu disajikan pada Tabel 1.

**Tabel 1 Perbandingan posisi penelitian terhadap studi terdahulu**

| Peneliti (Tahun) | Objek & Domain | Tagihan Multi-Siklus | Stack Arsitektur | QRIS Dinamis Mandiri (EMVCo/ISO 18004) | Webhook & Verifikasi Keamanan | Audit Skalabilitas |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Apriansyah Z. et al. (2019) [4] | SMA Negeri 1 Gaung | SPP tunggal | Web (konvensional) | Tidak | Tidak | Tidak |
| Sabara & Heriyanto (2023) [7] | Sekolah Imam Muslim | SPP | Web + Virtual Account | Tidak (VA) | Callback VA | Tidak |
| Rikardo (2023) [8] | SMK Taruna Terpadu 2 | SPP | PHP + MySQL + Midtrans | Tidak (pihak ke-3) | Midtrans | Tidak |
| Rusmiati et al. (2024) [3] | PP Darul Musthofa | SPP pesantren | Web + MySQL | Tidak | Tidak | Tidak |
| Pramita et al. (2024) [6] | SMAN 1 Bangun Purba | SPP | Android + Midtrans | Tidak (pihak ke-3) | Midtrans | Tidak |
| Anwar et al. (2025) [5] | SMK Al Fatah | SPP | PHP + MySQL + Midtrans + WA | Tidak (pihak ke-3) | Midtrans | Tidak |
| Meishanti et al. (2025) [2] | PP Al-Hidayah | Keuangan pondok | Web konvensional | Tidak | Tidak | Tidak |
| Ma'arif et al. (2026) [1] | PP Miftahul Ulum | Syahriyah bulanan | PHP + MySQL | Tidak | Tidak | Tidak |
| **Penelitian ini (2026)** | **PP Bettet** | **5 jenis (bulanan, cawu, tahunan)** | **Node.js + SQLite WAL (*zero-dependency*) + SPA** | **Ya (EMVCo + CRC16 + ISO 18004 SVG)** | **Ya (*dual webhook*: SHA-512 & *timing-safe*)** | **Ya (11 temuan statis + skrip *benchmark*)** |

### 2.2 Landasan Teori

1. **Standar QR Code (ISO/IEC 18004) dan Spesifikasi EMVCo QRIS.**  
   Simbologi QR Code diatur oleh standar internasional ISO/IEC 18004:2015 yang mendefinisikan struktur matriks modul, pola pencari (*finder pattern*), pola waktu (*timing pattern*), pengodean mode *Byte*, koreksi kesalahan Reed-Solomon pada medan hingga $\mathrm{GF}(2^8)$, serta pemilihan delapan pola *masking* berdasarkan empat aturan penalti untuk menjamin keterbacaan optimal [13]. Pada lapisan aplikasi pembayaran, *Quick Response Code Indonesian Standard* (QRIS) mengikuti struktur *Tag-Length-Value* (TLV) dari spesifikasi *EMV® QR Code Specification for Payment Systems — Merchant-Presented Mode* [12], di mana Tag `00` menandakan versi format (`01`), Tag `01` membedakan kode statis (`11`) dan dinamis (`12`), Tag `53` menetapkan mata uang IDR (`360`), Tag `54` menyematkan nominal transaksi tepat, Tag `62` menyimpan nomor referensi tagihan, serta Tag `63` memuat *checksum* CRC16-CCITT (polinomial `0x1021`, nilai awal `0xFFFF`) [9].

2. **SQLite dengan Mode *Write-Ahead Logging* (WAL) dan Atomisitas Transaksi.**  
   SQLite adalah mesin basis data relasional *embedded* yang tidak memerlukan proses server terpisah sehingga cocok untuk implementasi instansi pendidikan dengan sumber daya infrastruktur terbatas [10]. Pada mode WAL, perubahan halaman ditulis secara berurutan ke berkas `-wal` terlebih dahulu sebelum digabungkan ke berkas basis data utama (*checkpoint*), sehingga pembacaan tetap dapat berlangsung bersamaan tanpa terblokir oleh transaksi tulis tunggal [10], [11]. Penggunaan blok transaksi `BEGIN IMMEDIATE` menjamin sifat atomisitas dan mencegah *race condition* ketika beberapa permintaan pembayaran atau notifikasi *webhook* masuk secara bersamaan.

3. **Model Kualitas Perangkat Lunak ISO/IEC 25010 dan Evaluasi *Usability*.**  
   Standar ISO/IEC 25010:2011 menetapkan karakteristik kualitas perangkat lunak yang mencakup kesesuaian fungsional (*functional suitability*), efisiensi kinerja (*performance efficiency*), keamanan (*security*), keandalan (*reliability*), dan kegunaan (*usability*) [14]. Evaluasi kegunaan antarmuka pada sistem web dapat dilengkapi dengan instrumen *System Usability Scale* (SUS) yang dikembangkan Brooke [15] dan divalidasi lintas konteks sistem oleh Grier et al. [18] untuk mengukur persepsi kemudahan penggunaan oleh operator maupun wali santri.

---

## **3 Metode Penelitian**

Penelitian ini menggunakan pendekatan rekayasa perangkat lunak berbasis model *Waterfall* [16] yang dipadukan dengan pengujian otomatis (*automated testing*) serta audit performa statis untuk menghasilkan artefak sistem yang terverifikasi secara fungsional dan arsitektural. Alur penelitian terdiri atas lima tahapan utama sebagaimana ditunjukkan pada Gambar 1.

```mermaid
flowchart LR
    A["Mulai"] --> B["Studi Literatur & Analisis Kebutuhan"]
    B --> C["Perancangan Arsitektur & Basis Data"]
    C --> D["Implementasi Sistem (Backend, QR/QRIS, Frontend)"]
    D --> E["Pengujian Otomatis & Audit Performa Statis"]
    E --> F["Evaluasi & Rekomendasi Optimasi"]
    F --> G["Selesai"]
```

**Gambar 1 Alur penelitian rancang bangun sistem pembayaran Pondok Pesantren Bettet**

### 3.1 Studi Literatur dan Analisis Kebutuhan

Tahap pertama mencakup penelaahan literatur ilmiah dari jurnal terakreditasi nasional dan internasional terkait sistem pembayaran pesantren, integrasi *payment gateway*/QRIS, keamanan *webhook*, dan basis data ringan SQLite WAL [1]–[11]. Pada tahap analisis kebutuhan domain Pondok Pesantren Bettet, teridentifikasi dua aktor utama, yaitu **Bendahara/Administrator** dan **Wali Santri**, serta lima jenis tagihan dengan siklus dan nominal standar berbeda sebagaimana dirangkum pada Tabel 2.

**Tabel 2 Struktur lima jenis tagihan standar Pondok Pesantren Bettet**

| Kode | Nama Jenis Tagihan | Siklus Penagihan | Nominal Default (Rp) | Keterangan Operasional |
| :--- | :--- | :--- | ---: | :--- |
| `spp_pondok` | SPP Pondok | Bulanan | 25.000 | Syahriyah, pembinaan asrama, dan fasilitas pondok |
| `spp_madrasah` | SPP Madrasah | Bulanan | 25.000 | Biaya pendidikan Madrasah Diniyah/formal |
| `uang_cawu` | Uang Cawu | Caturwulan (3×/tahun) | 20.000 | Biaya evaluasi/ulangan Cawu 1, Cawu 2, dan Cawu 3 |
| `uang_gabah` | Uang Gabah | Tahunan | 100.000 | Iuran konsumsi pokok/beras/gabah santri per tahun |
| `uang_akhirussanah` | Uang Akhirussanah | Tahunan | 100.000 | Iuran peringatan Haflatul Imtihan/Akhirussanah |

### 3.2 Perancangan Sistem dan Basis Data

Arsitektur sistem dirancang menggunakan pola *client–server* berlapis yang seluruhnya memanfaatkan modul bawaan Node.js versi 22.5+ (didokumentasikan untuk pengujian pada Node.js v24) tanpa dependensi paket *runtime* pihak ketiga (`npm`), guna memperkecil permukaan kerentanan pasokan (*supply chain*), mempermudah instalasi lokal, dan menekan konsumsi memori. Lapisan arsitektur sistem diilustrasikan pada Gambar 2.

```mermaid
flowchart TB
    subgraph Client["Lapisan Klien (Browser — Vanilla ES Modules)"]
        UI1["Aplikasi Admin SPA (index.html)<br/>8 Modul: Dashboard, Kasir, QRIS, Tagihan,<br/>Santri, Riwayat, Laporan, Pengaturan"]
        UI2["Portal Wali Santri (bayar.html)<br/>Cek Tagihan via NIS & Bayar QRIS"]
    end

    subgraph Server["Lapisan Server (Node.js Built-in Modules)"]
        HTTP["HTTP Router & Static Server (src/app.js)<br/>32 Endpoint REST API + Guard Path Traversal"]
        STORE["Logika Bisnis & Transaksi (src/store.js)<br/>BEGIN IMMEDIATE + Idempotensi + Void Rollback"]
        QRIS["Modul EMVCo QRIS (src/qris.js)<br/>TLV Parser, Statis→Dinamis, CRC16-CCITT"]
        QR["Encoder QR ISO/IEC 18004 (src/qr.js)<br/>GF(256), Reed-Solomon, 8-Mask Penalty, SVG"]
    end

    subgraph Data["Lapisan Data & Integrasi Eksternal"]
        DB[("SQLite (node:sqlite)<br/>Mode WAL + Foreign Keys ON<br/>7 Tabel Relasional")]
        MT["Midtrans QRIS API / Webhook<br/>(Opsional, SHA-512 Verified)"]
        HOOK["Listener Mutasi / Custom Webhook<br/>(x-webhook-secret, timingSafeEqual)"]
    end

    UI1 -->|JSON / REST| HTTP
    UI2 -->|JSON / REST| HTTP
    HTTP --> STORE
    HTTP --> QRIS
    HTTP -->|Mode Midtrans| MT
    MT -->|POST /api/qris/webhook/midtrans| HTTP
    HOOK -->|POST /api/qris/webhook| HTTP
    STORE --> QRIS
    STORE --> QR
    STORE --> DB
```

**Gambar 2 Arsitektur berlapis aplikasi pembayaran Pondok Pesantren Bettet**

Basis data relasional dirancang dengan tujuh tabel utama yang mengaktifkan `PRAGMA foreign_keys = ON` dan `PRAGMA journal_mode = WAL`, meliputi `pengaturan`, `jenis_tagihan`, `santri`, `tagihan`, `pembayaran`, `pembayaran_detail`, dan `transaksi_qris`. Batasan integritas (*constraints*) diterapkan langsung di tingkat skema untuk mencegah duplikasi tagihan (`UNIQUE(santri_id, jenis_tagihan_id, tahun_ajaran, periode)`), nilai status tidak valid (`CHECK`), dan penghapusan santri atau jenis tagihan yang masih terikat pada riwayat transaksi (`ON DELETE RESTRICT`).

### 3.3 Lingkungan dan Instrumen Pengujian

Strategi evaluasi sistem mengacu pada karakteristik *functional suitability*, *security*, *reliability*, dan *performance efficiency* dalam ISO/IEC 25010:2011 [14] melalui tiga instrumen:

1. **Suite Pengujian Otomatis (`tests/app.test.js`):** Menggunakan *test runner* bawaan `node --test` dengan basis data SQLite `:memory:` yang terisolasi untuk memvalidasi lima skenario utama (Tabel 3).
2. **Audit Performa Statis dan Skrip Benchmark (`scripts/benchmark.js`):** Mengaudit pola kueri, indeks, *caching*, kompresi, mekanisme *polling* QRIS, serta *re-render* DOM pada kode sumber, disertai skrip *benchmark* terisolasi pada skala 500 santri, 4.500 tagihan, dan 150 transaksi pembayaran konkuren untuk mengukur metrik `avg`, `p50`, `p95`, `p99`, *throughput* (`ops/s`, `req/s`), serta konsumsi memori (`RSS`/`Heap`).
3. **Rencana Evaluasi Lapangan (UAT/SUS):** Instrumen kuesioner 10 butir SUS [15], [18] untuk mengukur tingkat penerimaan pengguna oleh bendahara dan wali santri pada tahap implementasi operasional di Pondok Pesantren Bettet.

**Tabel 3 Rancangan kasus uji otomatis pada `tests/app.test.js`**

| ID Uji | Nama Pengujian | Aspek ISO/IEC 25010 | Kriteria Keberhasilan |
| :--- | :--- | :--- | :--- |
| **T-01** | Inisialisasi 5 jenis tagihan & *seed* demo | *Functional Suitability* | Tepat 5 jenis tagihan sesuai tarif standar; tidak ada *overpayment* (`terbayar <= nominal`, `sisa >= 0`) |
| **T-02** | *Bulk billing*, pembayaran *multi-bill* parsial, & *void rollback* | *Reliability & Atomicity* | Tagihan duplikat dilewati; *overpayment* ditolak; kwitansi format `KWT-YYYYMMDD-XXXX`; *void* mengembalikan status ke `belum_bayar`; santri berriwayat transaksi tidak dapat dihapus |
| **T-03** | Layanan HTTP HTML & REST API 5 jenis tagihan | *Functional Suitability* | `GET /`, `GET /api/dashboard`, dan `GET /api/laporan` mengembalikan HTTP 200 dengan 5 jenis tagihan lengkap |
| **T-04** | Invarian matematis *encoder* QR ISO/IEC 18004 | *Accuracy & Compliance* | Vektor BCH format (`0x5412`, `0x77C4`) dan versi 7 (`0x07C94`) cocok; kapasitas modul bebas sesuai Versi 1–14; *syndrome* Reed-Solomon bernilai `0` pada seluruh blok; output SVG valid |
| **T-05** | EMVCo QRIS CRC16, konversi dinamis, *webhook* & idempotensi | *Security & Reliability* | Vektor CRC16 `'123456789'` menghasilkan `'29B1'`; Tag `01` berubah `11→12` dengan Tag `54` tepat; *webhook* secret/signature salah ditolak HTTP 401; pencocokan nominal unik berhasil; *webhook* duplikat tetap idempoten (HTTP 200) |

### 3.4 Tahap Analisis

Data hasil audit statis diklasifikasikan berdasarkan tingkat prioritas dampak skalabilitas (*Kritis*, *Tinggi*, *Sedang*, *Rendah*) untuk menyusun peta jalan optimasi bertahap. Selain itu, alur transaksi pembayaran dan *webhook* dianalisis untuk memverifikasi ketahanan terhadap kondisi balap (*race condition*), duplikasi notifikasi, dan risiko *path traversal* maupun serangan *timing*.

---

## **4 Hasil dan Pembahasan**

### 4.1 Implementasi Arsitektur Basis Data dan REST API

Sistem berhasil diimplementasikan pada struktur direktori modular yang memisahkan *entrypoint* server (`server.js`), lapisan basis data dan migrasi (`src/db.js`), logika transaksi (`src/store.js`), *routing* HTTP (`src/app.js`), utilitas QRIS (`src/qris.js`), serta *encoder* QR (`src/qr.js`). Tujuh indeks basis data awal telah diterapkan pada tabel operasional (`idx_tagihan_santri`, `idx_tagihan_jenis`, `idx_tagihan_status`, `idx_pembayaran_santri`, `idx_pembayaran_tanggal`, `idx_qris_status`, dan `idx_qris_total`). Skema tabel utama beserta relasinya dirangkum pada Gambar 3.

```mermaid
erDiagram
    SANTRI ||--o{ TAGIHAN : "memiliki"
    JENIS_TAGIHAN ||--o{ TAGIHAN : "mengklasifikasi"
    SANTRI ||--o{ PEMBAYARAN : "melakukan"
    PEMBAYARAN ||--|{ PEMBAYARAN_DETAIL : "memuat"
    TAGIHAN ||--o{ PEMBAYARAN_DETAIL : "dibayar_pada"
    SANTRI ||--o{ TRANSAKSI_QRIS : "membuat"
    PEMBAYARAN ||--o| TRANSAKSI_QRIS : "melunasi"

    SANTRI {
        int id PK
        text nis UK
        text nama
        text komplek
        text kamar
        text jenjang_madrasah
        text status
    }
    JENIS_TAGIHAN {
        int id PK
        text kode UK
        text nama
        text siklus
        int nominal_default
    }
    TAGIHAN {
        int id PK
        int santri_id FK
        int jenis_tagihan_id FK
        text tahun_ajaran
        text periode
        int nominal
        int terbayar
        text status
    }
    PEMBAYARAN {
        int id PK
        text nomor_kwitansi UK
        int santri_id FK
        text tanggal_bayar
        int total_bayar
        text metode_bayar
        text status
    }
    PEMBAYARAN_DETAIL {
        int id PK
        int pembayaran_id FK
        int tagihan_id FK
        int nominal_bayar
    }
    TRANSAKSI_QRIS {
        int id PK
        text order_id UK
        int santri_id FK
        int pembayaran_id FK
        int nominal_tagihan
        int kode_unik
        int total_bayar
        text status
        text provider
    }
```

**Gambar 3 *Entity-Relationship Diagram* (ERD) basis data pembayaran Pondok Pesantren Bettet**

Pada lapisan layanan, `src/app.js` menyediakan 32 *endpoint* REST API yang dikelompokkan dalam sembilan domain fungsional (Tabel 4), dilengkapi proteksi keamanan meliputi validasi *path traversal* pada penyajian berkas statis (`serveStatic`), pembatasan ukuran *payload* JSON maksimal 4 MB, pembatasan unggah logo Base64 PNG/JPG/WebP maksimal 2 MB, serta penanganan galat terstruktur melalui kelas `AppError`.

**Tabel 4 Daftar *endpoint* REST API yang diimplementasikan (`src/app.js`)**

| Modul / Domain | Metode & *Endpoint* | Fungsi Utama |
| :--- | :--- | :--- |
| Sistem & Dashboard | `GET /api/health`, `GET /api/dashboard`, `GET /api/filters` | Pemeriksaan layanan, ringkasan KPI 5 jenis tagihan, dan opsi filter |
| Pengaturan & Identitas | `GET/PUT /api/pengaturan`, `POST /api/pengaturan/logo` | Konfigurasi profil pesantren, mode QRIS, secret webhook, dan unggah logo |
| Jenis Tagihan | `GET /api/jenis-tagihan`, `PUT /api/jenis-tagihan/:id` | Daftar dan pembaruan tarif default 5 jenis tagihan |
| Data Santri | `GET/POST /api/santri`, `GET/PUT/DELETE /api/santri/:id` | CRUD santri beserta ringkasan tunggakan dan histori bayar |
| Data Tagihan | `GET/POST /api/tagihan`, `POST /api/tagihan/bulk`, `PUT/DELETE /api/tagihan/:id` | Manajemen tagihan individu dan penerbitan tagihan massal bebas duplikasi |
| Pembayaran & Kwitansi | `GET/POST /api/pembayaran`, `GET /api/pembayaran/:id`, `POST /api/pembayaran/:id/batal` | Pencatatan transaksi *multi-bill*/cicilan, detail kwitansi, dan pembatalan (*void rollback*) |
| Laporan | `GET /api/laporan` | Rekapitulasi per jenis tagihan, metode bayar, dan matriks tunggakan santri |
| QRIS & Webhook | `POST /api/qris/validate-static`, `GET /api/qris/transactions`, `POST /api/qris/create`, `GET /api/qris/:ref/status`, `POST /api/qris/:ref/simulate-pay`, `POST /api/qris/:ref/cancel`, `POST /api/qris/webhook`, `POST /api/qris/webhook/midtrans` | Validasi QRIS statis, pembuatan QR dinamis (simulasi/dinamis lokal/Midtrans), *polling* status, pembatalan, dan rekonsiliasi otomatis dua jalur *webhook* |
| Portal Wali Santri | `GET /api/portal/santri?nis=...` | Pencarian tagihan publik berbasis NIS dan inisiasi pembayaran QRIS mandiri |

### 4.2 Implementasi Mekanisme QRIS Dinamis Mandiri dan Rekonsiliasi Webhook

Salah satu kontribusi utama sistem ini adalah dukungan tiga mode pembayaran QRIS yang dapat dikonfigurasi melalui menu pengaturan: (1) **Mode Simulasi** untuk pengujian lokal menggunakan payload EMVCo *sandbox* berpenanda khusus; (2) **Mode Dinamis Lokal** yang mengonversi string QRIS statis asli milik pesantren (Tag `01=11`) menjadi string QRIS dinamis (Tag `01=12`) dengan menyuntikkan nominal tagihan tepat (Tag `54`), nomor referensi pesanan pada Tag `62` subtag `01`, serta penghitungan ulang *checksum* CRC16-CCITT (Tag `63`); dan (3) **Mode Midtrans** yang memanggil API *charge* QRIS resmi (`sandbox`/`production`).

Untuk mengubah string QRIS menjadi kode matriks visual yang dapat dipindai tanpa pustaka pihak ketiga, `src/qr.js` mengimplementasikan spesifikasi ISO/IEC 18004 secara penuh pada mode *Byte* dengan *Error Correction Level* M (Versi 1 hingga 14, kapasitas hingga 362 byte). Proses meliputi pengisian *codewords*, *Reed-Solomon error correction* menggunakan tabel logaritma dan eksponensial $\mathrm{GF}(2^8)$ (`0x11d`), *interleaving* blok, penempatan pola *finder*, *timing*, *alignment*, serta pemilihan *mask* terbaik dari delapan kandidat berdasarkan skor penalti terendah sebelum dirender sebagai vektor inline SVG (`shape-rendering="crispEdges"`).

Pada sisi rekonsiliasi otomatis, alur penyelesaian pembayaran QRIS menjaga idempotensi dan ketahanan terhadap manipulasi notifikasi. Pada jalur *webhook* kustom/listener mutasi bank (`POST /api/qris/webhook`), nilai `x-webhook-secret` diverifikasi menggunakan `crypto.timingSafeEqual` untuk mencegah serangan *timing side-channel* [9], lalu sistem dapat mencocokkan transaksi berdasarkan `order_id` eksplisit ataupun nominal tepat unik (ketika fitur **Kode Unik 3 Digit** bernilai 1–999 diaktifkan). Pada jalur Midtrans (`POST /api/qris/webhook/midtrans`), server menghitung ulang *hash* SHA-512 atas gabungan `order_id + status_code + gross_amount + serverKey` dan menolak permintaan tidak sah dengan status HTTP 401. Di dalam `settleQrisTransaction()`, pemeriksaan ulang status (`pending` vs `paid`) dilakukan di dalam transaksi `BEGIN IMMEDIATE` sehingga pengiriman *webhook* ganda tidak pernah menghasilkan pencatatan kwitansi duplikat.

```mermaid
sequenceDiagram
    participant W as Wali Santri (bayar.html)
    participant S as Server Node.js (src/app.js)
    participant DB as SQLite WAL (src/store.js)
    participant G as Gateway / Listener Mutasi

    W->>S: POST /api/qris/create (santri_id, items)
    S->>DB: Validasi tagihan + kode unik + simpan transaksi_qris (pending)
    S-->>W: 201 Created (order_id, total_bayar, qris_payload, qr_svg)
    loop Polling tiap 2 detik (qrisModal.js)
        W->>S: GET /api/qris/{order_id}/status
        S-->>W: Status transaksi (pending)
    end
    Note over W,G: Wali memindai & melunasi QRIS di aplikasi bank/e-wallet
    G->>S: POST /api/qris/webhook(/midtrans) + secret/signature SHA-512
    S->>S: Verifikasi timingSafeEqual / SHA-512
    S->>DB: BEGIN IMMEDIATE → cek idempotensi → insert pembayaran & detail → update tagihan (lunas/cicilan) → status paid → COMMIT
    S-->>G: 200 OK (status: paid, order_id)
    W->>S: GET /api/qris/{order_id}/status
    S-->>W: Status paid + data kwitansi (KWT-YYYYMMDD-XXXX)
```

**Gambar 4 Diagram sekuens pembayaran otomatis QRIS dan rekonsiliasi *webhook* idempoten**

### 4.3 Antarmuka Pengguna Admin dan Portal Wali Santri

Antarmuka sisi klien dibangun sebagai *Single Page Application* (SPA) berbasis Vanilla ES Modules tanpa langkah *build* eksternal, sehingga waktu pemuatan awal ringan dan kode mudah dipelihara. Portal administrator (`public/index.html` dan `public/js/app.js`) mengintegrasikan delapan modul terpadu: **Dashboard Keuangan**, **Loket Kasir** (pembayaran tunai, transfer, QRIS, maupun cicilan parsial *multi-bill*), **QRIS Otomatis** (pemantauan status transaksi *pending/paid/expired/cancelled*), **Manajemen Data Tagihan** (termasuk penerbitan tagihan massal dengan filter komplek/jenjang), **Data Santri**, **Riwayat Transaksi** (pencarian kwitansi dan *void*), **Laporan & Tunggakan** (matriks 5 jenis tagihan dan ekspor CSV), serta **Pengaturan & Tarif**. Portal mandiri wali santri (`public/bayar.html` dan `public/js/portal.js`) memisahkan akses publik berbasis pencarian NIS sehingga wali santri dapat memeriksa rincian tunggakan dan membuat kode QRIS secara mandiri melalui modal interaktif (`qrisModal.js`) lengkap dengan hitung mundur kedaluwarsa, tombol salin nominal/string QRIS, serta pratinjau kwitansi cetak otomatis.

### 4.4 Hasil Pengujian, Audit Performa Statis, dan Pembahasan

#### 4.4.1 Verifikasi Pengujian Otomatis dan Rencana Data *Live*

Seluruh lima kelompok pengujian otomatis pada `tests/app.test.js` telah dirancang untuk memverifikasi akurasi matematis, atomisitas transaksi, keamanan *webhook*, dan respons REST API. Karena izin eksekusi *runtime* pada sesi penyusunan naskah ini belum tersedia, Tabel 5 menyajikan format pelaporan resmi untuk diisi langsung dari keluaran perintah `node --test tests/app.test.js` dan `node scripts/benchmark.js` pada lingkungan uji penulis sebelum publikasi.

**Tabel 5 Rekapitulasi pengujian otomatis dan tolok ukur *live* (lengkapi dari eksekusi lokal)**

| Jenis Pengujian | Perintah Eksekusi | Cakupan Metrik | Status / Hasil Aktual |
| :--- | :--- | :--- | :--- |
| Suite Unit & Integrasi (T-01 s.d. T-05) | `node --test tests/app.test.js` | Kelulusan 5 kasus uji utama, durasi eksekusi | `[ISI: mis. 5/5 pass, ... ms]` |
| Benchmark Inisialisasi & Seeding | `node scripts/benchmark.js` | 500 santri, 4.500 tagihan, 150 pembayaran (`db_init_ms`, `seed_total_ms`) | `[ISI HASIL]` |
| Benchmark Kueri Store SQLite | `node scripts/benchmark.js` | `p50`/`p95`/`p99` untuk `getDashboard()`, `listTagihan()`, `getLaporan()`, `lookupSantriByNis()` | `[ISI HASIL]` |
| Benchmark QR/QRIS | `node scripts/benchmark.js` | `ops/s` untuk `crc16Ccitt()`, `buildDynamicQrisFromStatic()`, `renderQrSvg()` | `[ISI HASIL]` |
| Benchmark HTTP Konkuren | `node scripts/benchmark.js` | `req/s`, `p95`, `errors` pada 10–20 koneksi paralel & memori RSS/Heap | `[ISI HASIL]` |
| Evaluasi Usability (SUS) | Kuesioner lapangan 10 butir [15] | Skor rata-rata SUS bendahara & wali santri (n = `[ISI]`) | `[ISI HASIL]` |

#### 4.4.2 Temuan Audit Performa Statis Arsitektur

Sambil menunggu pencatatan angka *live*, audit statis mendalam terhadap kode sumber aktual (`src/db.js`, `src/store.js`, `src/app.js`, `src/qr.js`, dan `public/js/*`) sebagaimana didokumentasikan dalam repositori proyek (`docs/laporan-performa.md`) berhasil memetakan 11 temuan skalabilitas yang berpengaruh apabila data berkembang di atas 500–2.000 santri (Tabel 6).

**Tabel 6 Temuan audit performa statis berdasarkan kode sumber aktual**

| ID | Prioritas | Lokasi Komponen | Temuan Teknis | Rekomendasi Optimasi |
| :--- | :--- | :--- | :--- | :--- |
| **P-01** | Kritis | `src/store.js` (`listPembayaran`) | Pola kueri **N+1** tanpa `LIMIT`: 1 kueri utama + 1 kueri detail per baris transaksi | Ganti dengan *batch query* `IN (...)` dan kelompokkan via `Map`, tambahkan `LIMIT/OFFSET` |
| **P-02** | Kritis | `src/store.js` (`getDashboard`) | Memanggil `listPembayaran({ status: 'berhasil' }).slice(0, 6)` sehingga memuat seluruh histori untuk mengambil 6 baris | Teruskan parameter `limit: 6` langsung ke kueri SQL |
| **P-03** | Tinggi | `src/db.js` (Indeks) | Indeks baru mencakup kolom tunggal; belum ada indeks pada `pembayaran_detail` dan indeks komposit | Tambahkan 6 indeks baru (FK `pembayaran_detail`, komposit `(tahun_ajaran, status)`, `(santri_id, status)`, `(status, tanggal_bayar)`, `(status, expired_at)`) |
| **P-04** | Tinggi | `src/store.js` & `qrisModal.js` | `renderQrSvg()` dihitung ulang setiap *polling* status 2 detik meskipun klien sudah memegang SVG | Tambahkan `?include_qr=0` untuk *polling* dan *cache* SVG in-memory (`Map`) |
| **P-05** | Tinggi | `src/store.js` & `public/js/views/*` | Belum ada *server-side pagination*; pada 1.000 santri × 9 tagihan menghasilkan 9.000 baris (>70.000 node DOM) | Terapkan paginasi server (`page`, `page_size` 50–100) beserta metadata total |
| **P-06** | Sedang | `src/app.js` | Ketiadaan header `Cache-Control`/`ETag` statis dan kompresi `gzip`/`brotli` | Tambahkan `ETag`/`Cache-Control` dan kompresi `node:zlib` untuk JSON > 1 KB |
| **P-07** | Sedang | `src/store.js` | `db.prepare()` dikompilasi ulang di setiap permintaan | Cache *prepared statements* pada inisialisasi `createStore()` |
| **P-08** | Sedang | `public/js/views/kasir.js` | *Re-render* penuh DOM kasir pada setiap ketikan pencarian santri | Perbarui secara parsial hanya kontainer `.santri-picker-list` |
| **P-09** | Sedang | `src/store.js` (`expireOverdueQris`) | Operasi `UPDATE` tulis dijalankan di setiap *polling* baca status QRIS | Terapkan *throttling* minimal (mis. maks. 1×/10 detik) atau *background timer* |
| **P-10** | Rendah | `src/qr.js` (`penaltyScore`) | Alokasi array kolom baru di tiap evaluasi 8 *mask* (8×2) | Iterasi langsung indeks baris–kolom tanpa alokasi array sementara |
| **P-11** | Rendah | `src/app.js` (`serveStatic`) | Panggilan sinkron `fs.existsSync` + `fs.statSync` pada setiap aset statis | Gunakan pembacaan asinkron atau *cache* metadata statis |

Selain temuan kode, faktor lingkungan operasional turut menjadi catatan penting: apabila berkas basis data SQLite WAL (`-wal`, `-shm`) ditempatkan di dalam folder sinkronisasi awan seperti OneDrive, potensi *file lock conflict* dan latensi I/O ekstra dapat terjadi saat transaksi padat. Oleh karena itu, variabel lingkungan `DB_PATH` direkomendasikan diarahkan ke direktori lokal di luar folder sinkronisasi otomatis, sementara pencadangan rutin dilakukan secara terjadwal menggunakan `VACUUM INTO`.

#### 4.4.3 Pembahasan dan Perbandingan dengan Penelitian Terdahulu

Dibandingkan sistem pembayaran pesantren berbasis PHP–MySQL konvensional yang dirancang Ma'arif et al. [1], Meishanti et al. [2], dan Rusmiati et al. [3], arsitektur Node.js + SQLite WAL pada penelitian ini mengurangi kompleksitas instalasi sekaligus mendukung lima jenis tagihan multi-siklus dalam satu mekanisme transaksi atomik. Jika dibandingkan dengan sistem terintegrasi Midtrans oleh Anwar et al. [5], Pramita et al. [6], dan Rikardo [8], penelitian ini tidak hanya menyediakan kompatibilitas *webhook* Midtrans terverifikasi SHA-512, tetapi juga menghadirkan fleksibilitas konversi QRIS statis-ke-dinamis mandiri berstandar EMVCo serta pencocokan kode unik 3 digit sehingga pesantren tetap memiliki opsi biaya operasional yang lebih terkendali. Dari sudut pandang keamanan QR Code yang ditekankan Maretmy et al. [9], penerapan validasi CRC16-CCITT di sisi server dikombinasikan dengan autentikasi `timingSafeEqual`, tanda tangan SHA-512, batas waktu kedaluwarsa, dan idempotensi transaksi memberikan perlindungan berlapis terhadap manipulasi status bayar. Lebih lanjut, temuan audit P-04 dan P-08 selaras dengan prinsip yang dikemukakan Cahyono et al. [17], bahwa performa aplikasi web sangat dipengaruhi oleh efisiensi komputasi dan *rendering* di sisi klien maupun server, bukan semata-mata kualitas jaringan.

---

## **5 Kesimpulan**

Penelitian ini telah merancang dan membangun *website* pembayaran tagihan Pondok Pesantren Bettet dengan arsitektur ringan tanpa dependensi *runtime* eksternal berbasis Node.js (`node:sqlite` mode WAL, `node:http`, `node:crypto`) dan Vanilla ES Modules SPA. Sistem berhasil memodelkan lima jenis tagihan multi-siklus spesifik pesantren (SPP Pondok, SPP Madrasah, Uang Cawu, Uang Gabah, dan Uang Akhirussanah) dalam tujuh tabel relasional ternormalisasi, delapan modul administrasi bendahara, portal mandiri wali santri, serta 32 *endpoint* REST API. Inovasi utama mencakup implementasi mandiri *encoder* QR Code ISO/IEC 18004 dan konverter QRIS dinamis EMVCo ber-*checksum* CRC16-CCITT, serta rekonsiliasi otomatis dua jalur *webhook* (listener mutasi berproteksi `timingSafeEqual` dengan kode unik 3 digit dan Midtrans berverifikasi SHA-512) yang dijamin idempoten melalui transaksi atomik `BEGIN IMMEDIATE`. Hasil audit performa statis berhasil mengidentifikasi 11 temuan skalabilitas (P-01 hingga P-11) dengan prioritas utama eliminasi kueri N+1 pada riwayat pembayaran dan *dashboard*, penambahan enam indeks komposit, serta optimasi *polling* SVG QRIS.

Keterbatasan penelitian ini meliputi belum terlaksananya pencatatan angka *live* dari skrip `node --test` dan `scripts/benchmark.js`, belum dilakukannya evaluasi *usability* (SUS) bersama responden bendahara dan wali santri secara langsung, serta belum diterapkannya modul autentikasi berbasis peran (*Role-Based Access Control*/RBAC) untuk memisahkan hak akses antarpetugas bendahara. Untuk penelitian selanjutnya, disarankan: (1) mengimplementasikan optimasi tahap pertama atas temuan P-01 hingga P-09 lalu melaporkan perbandingan metrik *benchmark* sebelum dan sesudah optimasi (`p50`, `p95`, `p99`, `req/s`, `RSS/Heap`); (2) menambahkan autentikasi sesi/JWT berbasis RBAC dan notifikasi pengingat otomatis via *WhatsApp gateway* [5]; serta (3) melaksanakan pengujian penerimaan pengguna menggunakan instrumen SUS [15] dan *Core Web Vitals* pada variasi kondisi jaringan seluler wali santri [17].

---

## **Ucapan Terima Kasih**

Penulis mengucapkan terima kasih kepada Pimpinan dan Pengurus Pondok Pesantren Bettet Pamekasan atas informasi kebutuhan pengelolaan lima jenis tagihan santri, serta Fakultas Teknik Universitas Islam Madura (FT-UIM) Pamekasan atas dukungan akademik dan arahan dalam penyusunan penelitian ini.

---

## **Referensi**

[1] S. Ma'arif, A. N. Izzati, C. Adipradana, and I. Taufik, “Rancang Bangun Sistem Informasi Pembayaran Syahriyah Pondok Pesantren Miftahul Ulum Kediri Berbasis Web,” *Modem: J. Inform. dan Sains Teknol.*, Vol. 4, No. 4, pp. 18–33, 2026, DOI: 10.62951/modem.v4i4.1039.

[2] A. Meishanti, A. Yudertha, and Sepriano, “Perancangan Sistem Informasi Pengelolaan Data Keuangan Berbasis Web Studi Kasus Pondok Pesantren Al-Hidayah Rantau Rasau,” *JUKTISI (J. Komput. Teknol. Inf. Sist. Komput.)*, Vol. 4, No. 2, pp. 1070–1079, 2025, DOI: 10.62712/juktisi.v4i2.565.

[3] A. Rusmiati, M. U. Dewi, S. Kholifah, and Siswanto, “Perancangan Sistem Informasi Pembayaran SPP Berbasis Web: Studi Kasus Pada Pondok Pesantren Darul Musthofa Wirosari-Grobogan,” *Saturnus: J. Teknol. dan Sist. Inf.*, Vol. 2, No. 2, pp. 05–14, 2024, DOI: 10.61132/saturnus.v2i3.329.

[4] Apriansyah Z., U. Usman, and I. Ilyas, “Sistem Informasi Pembayaran Sumbangan Pembinaan Pendidikan (SPP) Pada SMA Negeri 1 Gaung Berbasis Web,” *Sistemasi: J. Sist. Inf.*, Vol. 8, No. 1, pp. 153–160, 2019, DOI: 10.32520/stmsi.v8i1.444.

[5] M. K. Anwar, T. Haryanti, and L. N. Azizah, “Aplikasi Pembayaran SPP Terintegrasi Midtrans Payment Gateway Dan WhatsApp Gateway Berbasis Mobile Web Studi Kasus SMK Al Fatah Banjarnegara,” *J. Inform. and Bus. (JIBS)*, Vol. 3, No. 3, pp. 178–184, 2025, DOI: 10.47233/jibs.v3i3.3537.

[6] I. Pramita, A. M. Harahap, and A. B. Nasution, “Penerapan Payment Gateway Midtrans Pada Sistem Pembayaran SPP Berbasis Android di SMAN 1 Bangun Purba,” *JURSISTEKNI (J. Riset Sist. Inf. dan Teknol. Inf.)*, Vol. 6, No. 3, pp. 479–490, 2024, DOI: 10.52005/jursistekni.v6i3.367.

[7] E. Sabara and Heriyanto, “Sistem Informasi Pembayaran SPP Menggunakan Virtual Account Berbasis Website Pada Sekolah Imam Muslim Bekasi,” *INFOTECH J.*, Vol. 9, No. 1, pp. 62–68, 2023, DOI: 10.31949/infotech.v9i1.4648.

[8] R. Rikardo, “Sistem Pembayaran SPP Berbasis Web Menggunakan Payment Gateway Midtrans: Studi Kasus Pada SMK Taruna Terpadu 2,” *LOGIC: J. Ilmu Komput. dan Pendidik.*, Vol. 1, No. 5, pp. 1046–1050, 2023.

[9] A. Maretmy, R. Maulina, Z. Nisa, E. T. Hapsari, and H. Yanti, “QR Code Payment Security Against Phishing Attacks Using HMAC Cryptographic Model and Tokenization,” *Install: Inf. Syst. and Technol. J.*, Vol. 2, No. 2, pp. 24–34, 2025, DOI: 10.33859/install.v2i2.997.

[10] K. P. Gaffney *et al.*, “SQLite: Past, Present, and Future,” *Proc. VLDB Endow.*, Vol. 15, No. 12, pp. 3535–3547, 2022, DOI: 10.14778/3554821.3554842.

[11] J.-H. Park, G. Oh, and S.-W. Lee, “SQL Statement Logging for Making SQLite Truly Lite,” *Proc. VLDB Endow.*, Vol. 11, No. 4, pp. 513–525, 2018, DOI: 10.1145/3164135.3164146.

[12] EMVCo, *EMV® QR Code Specification for Payment Systems (EMV QRCPS): Merchant-Presented Mode*, EMVCo Technical Specification.

[13] ISO/IEC, *ISO/IEC 18004:2015 Information Technology — Automatic Identification and Data Capture Techniques — QR Code Bar Code Symbology Specification*, International Organization for Standardization, 2015.

[14] ISO/IEC, *ISO/IEC 25010:2011 Systems and Software Engineering — Systems and Software Quality Requirements and Evaluation (SQuaRE) — System and Software Quality Models*, International Organization for Standardization, 2011.

[15] J. Brooke, “SUS: A Retrospective,” *J. Usability Stud.*, Vol. 8, No. 2, pp. 29–40, 2013.

[16] R. S. Pressman and B. R. Maxim, *Software Engineering: A Practitioner’s Approach*, 9th ed., McGraw-Hill Education.

[17] N. P. P. Cahyono, Hoiriyah, A. K. Darmawan, and Rofiuddin, “Analisis Kinerja Client-Side Rendering pada Hybrid LMS menggunakan Metrik Core Web Vitals di berbagai Kondisi Jaringan,” *Sistemasi: J. Sist. Inf.*, Vol. 15, No. 7, pp. 2602–2617, 2026.

[18] R. A. Grier, A. Bangor, P. Kortum, and S. C. Peres, “The System Usability Scale: Beyond Standard Usability Testing,” *Proc. Hum. Factors Ergon. Soc. Annu. Meet.*, Vol. 57, No. 1, pp. 187–191, 2013, DOI: 10.1177/1541931213571042.
