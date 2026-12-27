> **Sistemasi: Jurnal Sistem Informasi**  
> **Volume [XX], Nomor [X], 2026: [Halaman Awal]–[Halaman Akhir]**  
> **ISSN: 2302-8149 | e-ISSN: 2540-9719 | http://sistemasi.ftik.unisi.ac.id**

---

# Analisa Performa Terhadap Ekosistem Ruang Modal Berbasis Web

## *Performance Analysis of the Web-Based Ruang Modal Ecosystem*

**¹[Nama Penulis 1]\*, ²[Nama Penulis 2], ³[Nama Penulis 3]**  
¹˒²˒³[Program Studi Teknik Informatika / Sistem Informasi], Fakultas Teknik, Universitas Islam Madura  
[Alamat Lengkap Institusi], Kab. Pamekasan, Prov. Jawa Timur, Indonesia  
*\*e-mail: [alamat-email@domain.ac.id]*

*(received: [DD Month YYYY], revised: [DD Month YYYY], accepted: [DD Month YYYY])*

---

### Abstrak
Digitalisasi layanan kewirausahaan dan fasilitasi permodalan Usaha Mikro, Kecil, dan Menengah (UMKM) melalui ekosistem **Ruang Modal** berbasis web menuntut keandalan performa aplikasi, baik pada sisi *frontend* maupun layanan *backend* (API), guna menjamin kelancaran akses bagi pelaku usaha, alumni, mentor, dan pengelola program. Kompleksitas fitur multi-peran serta variasi kualitas jaringan internet berpotensi menurunkan kecepatan pemuatan halaman, responsivitas interaksi, serta kestabilan layanan saat beban akses meningkat. Penelitian ini bertujuan untuk menganalisis performa ekosistem Ruang Modal berbasis web secara menyeluruh (*end-to-end*) melalui evaluasi metrik *Core Web Vitals* pada sisi klien dan pengujian beban (*load testing*) pada sisi server/API. Penelitian menggunakan pendekatan deskriptif kuantitatif dengan metode *laboratory testing* (lab testing) dan *automated testing*. Evaluasi *frontend* dilakukan menggunakan *Google Lighthouse* dan *GTmetrix* dengan variasi kondisi jaringan internet (4G, 5G, dan Wi-Fi) pada tiga waktu pengamatan (pagi, sore, dan malam) dengan pengulangan tiga kali pada tiap kondisi, sedangkan evaluasi *backend*/API dilakukan menggunakan *k6* (atau *Apache JMeter*) melalui skenario beban bertahap. Kontribusi penelitian ini terletak pada penyediaan bukti empiris serta pemetaan celah optimasi lintas lapisan (*client-side* dan *server-side*) pada platform ekosistem permodalan usaha berbasis web. Hasil pengujian menunjukkan nilai rata-rata *Largest Contentful Paint* (LCP) sebesar **[ISI DATA]** detik, *Cumulative Layout Shift* (CLS) sebesar **[ISI DATA]**, *Total Blocking Time* (TBT) sebesar **[ISI DATA]** ms, skor *Performance* sebesar **[ISI DATA]**, serta waktu respons API (p95) sebesar **[ISI DATA]** ms pada beban **[ISI DATA]** *virtual users* dengan *error rate* sebesar **[ISI DATA]**%. Berdasarkan temuan tersebut, disusun rekomendasi optimasi teknis guna meningkatkan stabilitas dan kualitas pengalaman pengguna (*User Experience*) ekosistem Ruang Modal.

**Kata kunci:** *core web vitals*, ekosistem ruang modal, *google lighthouse*, *load testing*, performa website.

### Abstract
*The digitalization of entrepreneurship services and capital facilitation for Micro, Small, and Medium Enterprises (MSMEs) through the web-based **Ruang Modal** ecosystem demands reliable application performance across both frontend interfaces and backend API services to ensure seamless access for entrepreneurs, alumni, mentors, and program administrators. Multi-role feature complexity and varying internet network conditions can degrade page loading speed, interactive responsiveness, and service stability under concurrent user load. This study aims to perform an end-to-end performance analysis of the web-based Ruang Modal ecosystem by evaluating client-side Core Web Vitals metrics and server-side/API load behavior. A quantitative descriptive approach is employed using laboratory testing and automated software testing methods. Frontend performance is audited using Google Lighthouse and GTmetrix across diverse network environments (4G, 5G, and Wi-Fi) at three daily observation periods (morning, afternoon, and evening) with three repetitions per condition, while backend/API scalability is evaluated using k6 (or Apache JMeter) under staged concurrent loads. The primary contribution of this research lies in delivering empirical evidence and cross-layer optimization recommendations (client-side and server-side) tailored to a web-based business capital ecosystem platform. The results show an average Largest Contentful Paint (LCP) of **[INSERT DATA]** seconds, Cumulative Layout Shift (CLS) of **[INSERT DATA]**, Total Blocking Time (TBT) of **[INSERT DATA]** ms, Lighthouse Performance score of **[INSERT DATA]**, and API p95 response time of **[INSERT DATA]** ms under **[INSERT DATA]** virtual users with an error rate of **[INSERT DATA]**%. These findings establish a practical baseline for optimizing rendering efficiency, caching, and system stability in web-based capital ecosystems.*

**Keywords:** *core web vitals*, *google lighthouse*, *load testing*, *ruang modal ecosystem*, *web performance*.

---

## 1 Pendahuluan

Perkembangan teknologi web telah mendorong transformasi digital pada ekosistem kewirausahaan dan pemberdayaan Usaha Mikro, Kecil, dan Menengah (UMKM), salah satunya melalui platform terpadu **Ruang Modal** berbasis web. Platform ini berfungsi sebagai wadah ekosistem yang memfasilitasi layanan informasi, pendampingan mentor, pendaftaran, hingga pengelolaan fasilitasi modal usaha bagi lulusan program pelatihan vokasional dan pelaku usaha [13]. Seiring bertambahnya jumlah pengguna aktif serta kompleksitas fitur multi-peran di dalam satu ekosistem, keberhasilan sebuah aplikasi web tidak hanya ditentukan oleh kelengkapan fungsionalitasnya, tetapi juga sangat dipengaruhi oleh performa sistem, stabilitas rendering antarmuka, dan keandalan layanan *backend* [1], [7].

Dalam praktiknya, penurunan performa website dapat berdampak langsung pada kualitas pengalaman pengguna (*User Experience* / UX) dan *Quality of Experience* (QoE) [2]. Penelitian Widi dkk. [7] menegaskan bahwa performa website memiliki korelasi yang signifikan terhadap tingkat kepuasan pengguna, sehingga keterlambatan waktu muat halaman (*page load time*), pemblokiran *main thread* oleh skrip JavaScript, atau lonjakan latensi API dapat menyebabkan frustrasi pengguna hingga menurunkan tingkat adopsi layanan. Selain itu, riset industri oleh van Riet dkk. [1] menunjukkan bahwa rekayasa performa pada aplikasi web berskala besar memerlukan evaluasi yang sistematis dan berkelanjutan agar setiap intervensi teknis memberikan dampak terukur terhadap kecepatan akses.

Sejumlah penelitian terdahulu telah mengkaji evaluasi performa aplikasi web dari berbagai sudut pandang. Aluri [3] menganalisis optimasi performa *frontend* pada halaman *e-commerce* berskala besar menggunakan *Google Lighthouse* dan *Core Web Vitals*. Cahyono dkk. [12] mengevaluasi kinerja *Client-Side Rendering* (CSR) pada platform *Hybrid Learning Management System* (H-LMS) di berbagai kondisi jaringan internet menggunakan *Google Lighthouse*. Sementara itu, perbandingan metode rendering CSR, *Server-Side Rendering* (SSR), dan *Static Site Generation* (SSG) telah diteliti oleh Hanafi dkk. [5] serta Clapton dkk. [4], sedangkan evaluasi komparatif alat uji performa (*GTmetrix*, *Lighthouse*, *Pingdom*, dan *PageSpeed Insights*) dilakukan oleh Cahyono dan Kamarudin [6]. Pada sisi *backend*, Prilyansyah dan Susanto [8] serta Dipraja dan Rahman [9] membuktikan efektivitas *caching* berbasis Redis untuk menurunkan waktu respons REST API di bawah beban konkurensi menggunakan pengujian beban (*load testing*) dengan *k6*.

Meskipun demikian, mengacu pada sistematika kajian literatur dan identifikasi penelitian terdahulu sesuai pedoman akademik Fakultas Teknik Universitas Islam Madura [13], masih terdapat **celah penelitian (*research gap*)** yang jelas:
1. Sebagian besar penelitian performa web di jurnal nasional masih berfokus pada **satu lapisan saja**, yakni audit *frontend* berbasis *lab testing* (seperti LMS [12] atau website organisasi/profil [6], [7]) **tanpa** menggabungkannya dengan pengujian beban (*load testing*) pada sisi *backend*/API.
2. Penelitian yang membahas optimasi API/server [8], [9] umumnya berfokus pada studi kasus *e-commerce* atau *microservices* umum, sehingga belum mengintegrasikan evaluasi *Core Web Vitals* lintas kondisi jaringan pada **ekosistem layanan permodalan dan pemberdayaan usaha (*Ruang Modal*)** berbasis web.
3. Belum tersedia pemetaan komprehensif yang menghubungkan variasi kualitas jaringan pengguna (4G, 5G, Wi-Fi), stabilitas rendering antarmuka, dan daya tahan endpoint aplikasi terhadap skenario konkurensi pengguna secara simultan pada objek ekosistem Ruang Modal.

Berdasarkan celah penelitian tersebut, **rumusan masalah** yang diangkat dalam penelitian ini adalah:
1. Bagaimana tingkat performa sisi *frontend* ekosistem Ruang Modal berbasis web berdasarkan metrik *Core Web Vitals* (LCP, TBT, CLS, FCP, dan *Speed Index*) serta skor audit *Google Lighthouse* dan *GTmetrix* pada berbagai kondisi jaringan?
2. Bagaimana performa dan stabilitas sisi *backend*/API ekosistem Ruang Modal berbasis web saat menerima beban pengguna konkuren (*virtual users*) berdasarkan metrik waktu respons (*average*, p95, p99), *throughput*, dan *error rate*?
3. Rekomendasi optimasi teknis apa yang paling prioritas untuk meningkatkan efisiensi rendering dan skalabilitas ekosistem Ruang Modal berbasis web?

**Batasan masalah** dalam penelitian ini meliputi: (a) objek penelitian difokuskan pada halaman publik dan layanan utama ekosistem Ruang Modal berbasis web (`[ISI URL / MODUL UJI]`); (b) pengukuran *frontend* menggunakan data laboratorium (*lab data*) dengan *Google Lighthouse* dan *GTmetrix* (menggunakan TBT sebagai proksi interaktivitas sebelum data lapangan *Chrome UX Report* / INP memadai, sebagaimana pendekatan [12]); serta (c) pengujian beban API dilakukan pada skenario *read-heavy* dan/atau *sandbox/staging* sehingga tidak mengganggu transaksi pengguna produksi.

**Kebaruan (*novelty*)** penelitian ini terletak pada integrasi metodologi evaluasi performa *end-to-end*—menggabungkan audit *Core Web Vitals* lintas kondisi jaringan internet dengan *load testing* API—pada domain ekosistem permodalan usaha berbasis web (**Ruang Modal**). **Tujuan penelitian** ini adalah mengukur, memetakan *bottleneck*, dan menyusun rekomendasi optimasi performa berbasis bukti empiris guna mendukung layanan digitalisasi permodalan yang cepat, stabil, dan adaptif. **Manfaat penelitian** secara teoretis memperkaya literatur evaluasi performa web multi-lapisan, sedangkan secara praktis menjadi rujukan teknis bagi pengembang dan pengelola ekosistem Ruang Modal.

---

## 2 Tinjauan Literatur

### 2.1 Ekosistem Ruang Modal Berbasis Web dan Performa Aplikasi Web
Ekosistem Ruang Modal berbasis web merupakan platform digital terintegrasi yang menjembatani pelaku usaha rintisan/UMKM, mentor, alumni pelatihan, dan pengelola program dalam proses pendampingan serta fasilitasi modal usaha [13]. Karena melayani berbagai peran pengguna secara terpusat—mulai dari portal informasi publik, pendaftaran, unggah dokumen usaha, hingga pemantauan status layanan—aplikasi jenis ini menuntut keseimbangan antara interaktivitas antarmuka dan ketangguhan pemrosesan data pada server.

Menurut Wehner dkk. [2], Google *Core Web Vitals* memiliki keterkaitan yang kuat dengan *Quality of Experience* (QoE) aktual pengguna dibandingkan metrik teknis tradisional. Tiga pilar utamanya meliputi:
1. **Loading** — diwakili oleh *Largest Contentful Paint* (LCP) dan didukung oleh *First Contentful Paint* (FCP) serta *Speed Index* (SI).
2. **Interactivity** — diwakili oleh *Interaction to Next Paint* (INP) pada data lapangan (*field data*) atau *Total Blocking Time* (TBT) pada pengujian laboratorium (*lab data*) [12].
3. **Visual Stability** — diwakili oleh *Cumulative Layout Shift* (CLS).

### 2.2 Strategi Rendering dan Optimasi *Backend*
Pilihan arsitektur rendering sangat memengaruhi metrik performa pada kondisi jaringan yang beragam. Clapton dkk. [4] serta Gangishetti dan Jain [11] menunjukkan bahwa *Server-Side Rendering* (SSR) unggul pada kecepatan tampil awal (*LCP* dan *TTI*) untuk beban data besar dan perangkat berdaya rendah, sedangkan *Client-Side Rendering* (CSR) menawarkan transisi navigasi sisi klien yang responsif namun rentan meningkatkan beban *main thread* serta penggunaan memori apabila ukuran bundel JavaScript tidak dioptimalkan [10], [12]. Hanafi dkk. [5] mengonfirmasi adanya *trade-off* antara kecepatan *Static Site Generation* (SSG), efisiensi server CSR, dan kestabilan waktu muat awal SSR pada kerangka kerja Next.js.

Di sisi *backend*, optimasi *query* basis data, pengindeksan, serta penerapan lapisan *caching* (seperti Redis atau *in-memory cache*) terbukti menekan waktu respons REST API secara signifikan. Studi Prilyansyah dan Susanto [8] mencatat penurunan waktu respons rata-rata hingga 69% dengan peningkatan *throughput* tiga kali lipat menggunakan Redis *caching* pada pengujian beban *k6*, sementara Dipraja dan Rahman [9] menunjukkan peran *Redis Cluster* dalam mengurangi latensi komunikasi layanan terdistribusi.

### 2.3 Evaluasi Alat Uji Performa Web
Cahyono dan Kamarudin [6] membandingkan empat alat evaluasi performa populer—*GTmetrix*, *Lighthouse*, *Pingdom*, dan *PageSpeed Insights*—dan menyimpulkan bahwa setiap alat memiliki bobot penekanan yang berbeda: *GTmetrix* dan *Pingdom* menonjolkan aspek waktu muat halaman (*page load time*), sedangkan *Lighthouse* dan *PageSpeed Insights* menekankan stabilitas visual dan aksesibilitas. Oleh karena itu, kombinasi alat audit *frontend* (*Google Lighthouse* dan *GTmetrix*) bersama alat uji beban *backend* (*k6* / *Apache JMeter*) memberikan gambaran performa yang jauh lebih komprehensif.

### 2.4 Penelitian Terdahulu dan Celah Penelitian (*Research Gap*)
Sesuai panduan penyusunan tinjauan pustaka Fakultas Teknik UIM [13], sintesis penelitian terdahulu digunakan untuk mengidentifikasi posisi kebaruan dan celah penelitian. Tabel 1 menyajikan perbandingan langsung antara studi sebelumnya dan penelitian yang diajukan.

**Tabel 1. Perbandingan Penelitian Terdahulu dan Celah Penelitian**

| No | Peneliti & Tahun | Objek Penelitian | Fokus Lapisan | Alat & Metrik Utama | Variasi Jaringan | Keterbatasan / Celah Penelitian |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | van Riet dkk. (2023) [1] | Dasbor web industri AgTech | *Frontend* (intervensi berkelanjutan) | Benchmark kustom (11 metrik: FCP, SI, dll.) | Terkontrol | Berfokus pada aplikasi industri internal; belum menguji layanan permodalan UMKM multi-peran |
| 2 | Wehner dkk. (2022) [2] | Halaman web umum (uji QoE) | *Frontend* & QoE pengguna | *Core Web Vitals* vs. MOS/QoE | Bervariasi | Kajian korelasi metrik; belum melakukan evaluasi beban server/API |
| 3 | Hanafi dkk. (2024) [5] | Aplikasi web Filmku (Next.js) | *Frontend* (CSR vs SSR vs SSG) | *Page Loading Time* | Tunggal | Tidak menguji variasi jaringan seluler maupun beban konkurensi server |
| 4 | Cahyono & Kamarudin (2024) [6] | 10 website PMB universitas | *Frontend* | *GTmetrix*, *Lighthouse*, *Pingdom*, *PSI* | Tunggal | Komparasi alat pada portal akademik; tidak ada *load testing* API |
| 5 | Widi dkk. (2024) [7] | Website organisasi akuatik | *Frontend* | *GTmetrix* (*automated testing*) | Tunggal | Evaluasi satu alat tanpa variasi jaringan atau pengujian beban *backend* |
| 6 | Aluri (2025) [3] | *Landing page e-commerce* | *Frontend* | *Google Lighthouse* & *CWV* | Tidak dirinci | Terbatas pada *landing page* ritel, belum mencakup alur aplikasi transaksional |
| 7 | Clapton dkk. (2025) [4] | Aplikasi galeri berbasis web | *Frontend* (CSR vs SSR) | *LCP*, *TTI*, memori *JS heap* | Terkontrol | Tidak mengevaluasi ketahanan *throughput* API pada beban tinggi |
| 8 | Prilyansyah & Susanto (2025) [8] | REST API *e-commerce* | *Backend* / API | *k6* (*Redis caching*, RT, *throughput*) | Lokal / uji | Tidak mengukur dampak performa rendering sisi klien (*Core Web Vitals*) |
| 9 | Cahyono dkk. (2026) [12] | Website *Hybrid LMS* | *Frontend* (CSR) | *Google Lighthouse*, *SpeedTest*, *CWV* | 4G & 5G (7 lokasi) | Fokus *lab data* sisi klien; belum menguji beban server/API dan domain non-pendidikan |
| **10** | **Penelitian ini (2026)** | **Ekosistem Ruang Modal berbasis web** | ***End-to-end* (*Frontend* + *Backend*/API)** | ***Google Lighthouse*, *GTmetrix*, *k6* (*CWV*, RT p95/p99, TPS, *error rate*)** | **4G, 5G, & Wi-Fi (3 waktu)** | **Menutup celah evaluasi terpadu *CWV* + *load testing* pada domain ekosistem permodalan usaha** |

---

## 3 Metode Penelitian

Penelitian ini menggunakan pendekatan **deskriptif kuantitatif** dengan metode *laboratory testing* (*lab testing*) dan *automated performance testing*, mengadaptasi struktur pengujian *Core Web Vitals* dari template *Sistemasi* [12] serta rancangan penelitian pada Pedoman Penulisan Proposal TA Fakultas Teknik UIM [13]. Alur pelaksanaan penelitian ditampilkan pada Gambar 1.

```mermaid
flowchart TD
    A(["Mulai"]) --> B["Studi Literatur<br/>(CWV, CSR/SSR, Load Testing & Gap)"]
    B --> C["Konfigurasi LAB & Lingkungan Uji"]
    C --> D["Tahap Pengujian Performa"]
    D --> E["Tahap Analisis & Evaluasi"]
    E --> F["Rekomendasi Optimasi"]
    F --> G(["Selesai"])

    C -.-> C1["Penyiapan Alat:<br/>- Lighthouse & GTmetrix<br/>- SpeedTest<br/>- k6 / Apache JMeter"]
    C -.-> C2["Parameter Uji:<br/>- Jaringan 4G, 5G, Wi-Fi<br/>- Waktu: Pagi, Sore, Malam<br/>- Beban VU: 10–200 VU"]
    D -.-> D1["Pengumpulan Data:<br/>- CWV (LCP, TBT, CLS, FCP, SI)<br/>- Latency p50/p95/p99, RPS, Error"]
    E -.-> E1["Analisis Deskriptif Kuantitatif<br/>& Pemetaan Bottleneck"]
```

**Gambar 1.** Alur penelitian analisa performa ekosistem Ruang Modal berbasis web.

### 3.1 Studi Literatur
Tahap studi literatur menghimpun referensi mutakhir dari jurnal ilmiah bereputasi nasional (terakreditasi SINTA) dan internasional (Scopus/IEEE/prosiding bereputasi) mengenai *Core Web Vitals*, optimasi *frontend* dan strategi rendering (CSR/SSR/SSG), optimasi REST API/*caching*, serta metodologi pengujian beban menggunakan *k6* dan *Apache JMeter* [1]–[12]. Penelusuran dilakukan melalui basis data DOI.org, Google Scholar, IEEE Xplore, dan ScienceDirect.

### 3.2 Konfigurasi LAB dan Lingkungan Pengujian
Tahap persiapan lingkungan pengujian mencakup perangkat uji, penentuan objek halaman/endpoint pada ekosistem Ruang Modal berbasis web, serta parameter jaringan yang seragam untuk menjaga validitas data:
1. **Perangkat & Perangkat Lunak Uji (*Penyiapan Alat*):**
   - Spesifikasi perangkat keras: `[ISI SPESIFIKASI: Prosesor, RAM, OS, contoh Intel Core i5 / 16 GB RAM / Windows 11]`.
   - *Browser*: Google Chrome versi `[ISI VERSI]` dalam mode *Incognito* dengan *cache* dibersihkan sebelum setiap iterasi pengujian [12].
   - Alat audit *frontend*: *Google Lighthouse* (melalui Chrome DevTools) dan *GTmetrix* [6], [7], [12].
   - Alat ukur jaringan: *SpeedTest* untuk mencatat *download*, *upload*, dan *latency* sebelum setiap sesi uji [12].
   - Alat uji beban *backend*/API: *k6* (atau *Apache JMeter*) [8].
2. **Parameter Jaringan & Pengulangan:**
   Pengujian sisi *frontend* dilakukan pada lokasi/kategori jaringan yang bervariasi (4G, 5G, dan Wi-Fi) pada tiga jendela waktu (**pagi, sore, dan malam**), masing-masing diulang sebanyak **3 kali** untuk mengurangi bias fluktuasi jaringan sesaat [12].

**Tabel 2. Simbol Lokasi dan Kategori Jaringan Pengujian**

| Simbol Lokasi | Lokasi Pengujian | Kategori Jaringan | Jumlah Pengulangan |
| --- | --- | --- | --- |
| L1 | `[ISI LOKASI 1]` | 4G | 3× (Pagi, Sore, Malam) |
| L2 | `[ISI LOKASI 2]` | 5G | 3× (Pagi, Sore, Malam) |
| L3 | `[ISI LOKASI 3]` | Wi-Fi | 3× (Pagi, Sore, Malam) |

### 3.3 Tahap Pengujian
Pengujian dibagi menjadi dua lapisan utama:
1. **Pengujian *Frontend* (*Core Web Vitals* & Kualitas Web):**
   Mengukur empat kategori *Google Lighthouse* (*Performance*, *Accessibility*, *Best Practices*, dan *SEO*) serta lima metrik performa (*FCP*, *LCP*, *TBT*, *CLS*, dan *Speed Index*) pada halaman utama dan halaman layanan kritis ekosistem Ruang Modal, divalidasi silang dengan hasil *GTmetrix* [6], [7]. Mengacu pada kategori standar Google Lighthouse [3], [12], ambang penilaian disajikan pada Tabel 3.
2. **Pengujian Beban *Backend*/API (*Load & Stress Testing*):**
   Menggunakan skenario bertahap pada lingkungan *staging/sandbox* (contoh: **10 VU**, **50 VU**, **100 VU**, dan **200 VU** selama `[ISI DURASI, mis. 60 detik per tahap]`) untuk mengamati waktu respons rata-rata (*avg*), persentil **p50**, **p95**, **p99**, *throughput* (*requests per second* / RPS), serta tingkat kegagalan (*error rate*).

**Tabel 3. Parameter dan Kategori Penilaian *Google Lighthouse* [12]**

| Aspek / Metrik | Cepat (Hijau) | Sedang (Kuning) | Lambat (Merah) |
| --- | --- | --- | --- |
| *First Contentful Paint* (FCP) | 0 – 1,8 s | 1,9 – 3,0 s | > 3,0 s |
| *Largest Contentful Paint* (LCP) | 0 – 2,5 s | 2,6 – 4,0 s | > 4,0 s |
| *Total Blocking Time* (TBT) | 0 – 200 ms | 201 – 600 ms | > 600 ms |
| *Cumulative Layout Shift* (CLS) | 0 – 0,1 | 0,11 – 0,25 | > 0,25 |
| *Speed Index* (SI) | 0 – 3,4 s | 3,5 – 5,8 s | > 5,8 s |
| *Final Performance Score* | 90 – 100 | 50 – 89 | 0 – 49 |

### 3.4 Tahap Analisis
Seluruh data hasil pengujian direkapitulasi menggunakan statistik deskriptif kuantitatif (nilai rata-rata, minimum, maksimum, dan persentil p50/p95/p99). Analisis dilakukan dengan:
1. Membandingkan kestabilan nilai metrik *Core Web Vitals* antar kategori jaringan (4G, 5G, Wi-Fi).
2. Mengkorelasikan temuan *bottleneck* sisi klien (ukuran aset, *render-blocking JavaScript/CSS*, beban *main thread*) dengan degradasi latensi API di bawah beban konkurensi.
3. Menyusun matriks rekomendasi optimasi prioritas beserta perbandingan terhadap hasil penelitian terdahulu [1], [3], [5], [8], [12].

---

## 4 Hasil dan Pembahasan

> **Catatan Penyusunan Data:** Bagian ini disiapkan mengikuti format tabel dan pembahasan *Sistemasi: Jurnal Sistem Informasi* tanpa menyisipkan angka fiktif. Ganti seluruh penanda `[ISI DATA]` dengan hasil pengukuran aktual dari *SpeedTest*, *Google Lighthouse*, *GTmetrix*, dan *k6*/*JMeter* sebelum naskah dikirim (*submit*).

### 4.1 Rekapitulasi Kondisi Jaringan Pengujian
Sebelum audit performa dijalankan, karakteristik kecepatan koneksi diukur pada setiap lokasi dan waktu pengamatan guna mendokumentasikan variasi lingkungan jaringan (Tabel 4).

**Tabel 4. Rata-rata Parameter Jaringan Pengujian**

| Simbol Lokasi | Kategori Jaringan | Rata-rata *Download* (Mbps) | Rata-rata *Upload* (Mbps) | Rata-rata *Latency* (ms) |
| --- | --- | --- | --- | --- |
| L1 | 4G | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` |
| L2 | 5G | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` |
| L3 | Wi-Fi | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` |

*(Sertakan grafik garis perbandingan Download, Upload, dan Latency antar lokasi L1–L3 sebagai **Gambar 2**.)*

### 4.2 Hasil Pengujian Performa *Frontend* (*Google Lighthouse* dan *GTmetrix*)
Pengujian sisi klien dilakukan pada halaman utama/dasbor ekosistem Ruang Modal dengan kondisi *cache* bersih. Ringkasan nilai rata-rata dari tiga kali pengulangan disajikan pada Tabel 5.

**Tabel 5. Hasil Rata-rata Audit *Google Lighthouse* pada Ekosistem Ruang Modal**

| Aspek / Metrik | L1 (4G) | L2 (5G) | L3 (Wi-Fi) | Kategori Dominan |
| --- | --- | --- | --- | --- |
| *First Contentful Paint* (s) | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[Cepat/Sedang/Lambat]` |
| *Largest Contentful Paint* (s) | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[Cepat/Sedang/Lambat]` |
| *Total Blocking Time* (ms) | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[Cepat/Sedang/Lambat]` |
| *Cumulative Layout Shift* | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[Cepat/Sedang/Lambat]` |
| *Speed Index* (s) | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[Cepat/Sedang/Lambat]` |
| *Performance Score* | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[Cepat/Sedang/Lambat]` |
| *Accessibility* | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[Skor 0–100]` |
| *Best Practices* | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[Skor 0–100]` |
| *SEO* | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[Skor 0–100]` |

*(Sertakan tangkapan layar contoh hasil Lighthouse sebagai **Gambar 3** serta diagram batang perbandingan nilai LCP, TBT, dan CLS antar jaringan sebagai **Gambar 4–6** mengikuti tata letak template [12].)*

**Validasi Silang dengan *GTmetrix*:** Nilai *Performance Grade* (`[ISI DATA]`), *Structure Grade* (`[ISI DATA]`), *Fully Loaded Time* (`[ISI DATA]` s), serta *Total Page Size* (`[ISI DATA]` MB) dicatat untuk melengkapi perspektif waktu muat total sebagaimana disarankan Cahyono dan Kamarudin [6].

### 4.3 Hasil Pengujian Beban *Backend*/API (*Load Testing*)
Pengujian beban dilakukan untuk mengevaluasi ketahanan endpoint utama ekosistem Ruang Modal ketika diakses secara simultan (Tabel 6).

**Tabel 6. Hasil Uji Beban API Ekosistem Ruang Modal (*k6* / *Apache JMeter*)**

| Skenario Beban | Endpoint Uji | Rata-rata (ms) | p95 (ms) | p99 (ms) | *Throughput* (RPS) | *Error Rate* (%) |
| --- | --- | --- | --- | --- | --- | --- |
| 10 VU | `[ISI ENDPOINT]` | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` |
| 50 VU | `[ISI ENDPOINT]` | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` |
| 100 VU | `[ISI ENDPOINT]` | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` |
| 200 VU | `[ISI ENDPOINT]` | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` | `[ISI DATA]` |

### 4.4 Evaluasi Performa dan Perbandingan dengan Penelitian Terdahulu
Pada bagian pembahasan, analisis difokuskan pada empat poin evaluasi:
1. **Stabilitas *Core Web Vitals* Lintas Jaringan:** Bandingkan apakah nilai LCP dan CLS tetap stabil di kategori *Hijau* di seluruh jaringan (4G, 5G, Wi-Fi), serta identifikasi apakah fluktuasi terbesar terjadi pada TBT akibat eksekusi JavaScript di *main thread*—fenomena yang sebelumnya juga diamati oleh Cahyono dkk. [12] pada *Hybrid LMS*.
2. **Dampak Strategi Rendering dan Aset:** Kaitkan hasil pemuatan awal dan *Speed Index* dengan mekanisme rendering yang dipakai ekosistem Ruang Modal (CSR/SSR/SSG) merujuk temuan Hanafi dkk. [5] dan Clapton dkk. [4], serta identifikasi peluang kompresi gambar, *lazy loading*, dan *code splitting* seperti yang direkomendasikan Aluri [3] dan van Riet dkk. [1].
3. **Skalabilitas API di Bawah Beban Konkuren:** Evaluasi titik jenuh (*saturation point*) tempat nilai p95/p99 dan *error rate* mulai melonjak, lalu rumuskan strategi mitigasi melalui *indexing* basis data, penghilangan *query* berulang (N+1), dan *caching* Redis sebagaimana dibuktikan Prilyansyah dan Susanto [8] serta Dipraja dan Rahman [9].
4. **Kontribusi Terhadap Celah Penelitian:** Berbeda dari [6], [7], dan [12] yang berhenti pada audit *frontend* tunggal atau [8] yang hanya menguji API, penelitian ini memberikan potret performa **terpadu lintas lapisan** khusus bagi ekosistem permodalan usaha berbasis web sehingga prioritas optimasi pengembang menjadi lebih tepat sasaran.

---

## 5 Kesimpulan

Berdasarkan rancangan dan evaluasi performa *end-to-end* terhadap ekosistem Ruang Modal berbasis web menggunakan *Google Lighthouse*, *GTmetrix*, dan pengujian beban API (*k6*/*Apache JMeter*), dapat disimpulkan bahwa:
1. Pada sisi *frontend*, performa ekosistem Ruang Modal menunjukkan nilai rata-rata LCP sebesar **[ISI DATA]** detik, CLS sebesar **[ISI DATA]**, TBT sebesar **[ISI DATA]** ms, dan skor *Performance* sebesar **[ISI DATA]** pada kondisi jaringan 4G, 5G, dan Wi-Fi (**[ISI SIMPULAN KATEGORI: optimal / cukup stabil / perlu optimasi]**).
2. Pada sisi *backend*/API, sistem mampu melayani beban hingga **[ISI DATA]** *virtual users* dengan waktu respons p95 sebesar **[ISI DATA]** ms, *throughput* **[ISI DATA]** RPS, dan *error rate* sebesar **[ISI DATA]**%.
3. Faktor prioritas yang perlu dioptimalkan meliputi **[ISI TEMUAN UTAMA, mis. optimasi aset & skrip pemblokir render untuk menurunkan TBT, penerapan *caching*/Redis, *pagination*, serta pengindeksan *query* basis data]**.

**Keterbatasan Penelitian:** Penelitian ini mengandalkan data laboratorium (*lab data*) menggunakan TBT sebagai pendekatan interaktivitas dan belum mengintegrasikan *field data* jangka panjang (INP dari *Chrome UX Report*), variasi spesifikasi perangkat seluler kelas bawah (*low-end devices*), serta pengujian statistik inferensial (seperti ANOVA/Uji *t*) antar skenario jaringan. **Penelitian selanjutnya** disarankan untuk melakukan pengujian *before–after* pasca-implementasi optimasi (seperti *code splitting*, SSR/ISR hibrida, dan *Redis caching*) dengan penambahan uji statistik inferensial serta pemantauan *Real User Monitoring* (RUM).

---

## Ucapan Terima Kasih

Penulis mengucapkan terima kasih kepada pengelola ekosistem Ruang Modal serta sivitas akademika Fakultas Teknik Universitas Islam Madura yang telah memberikan dukungan, arahan, dan fasilitas selama penyusunan serta pelaksanaan penelitian ini.

---

## Referensi

[1] J. van Riet, I. Malavolta, and T. A. Ghaleb, “Optimise along the way: An industrial case study on web performance,” *Journal of Systems and Software*, vol. 198, Art. no. 111593, 2023, doi: 10.1016/j.jss.2022.111593.  
[2] N. Wehner, M. Amir, M. Seufert, R. Schatz, and T. Hoßfeld, “A Vital Improvement? Relating Google’s Core Web Vitals to Actual Web QoE,” in *Proc. 2022 14th Int. Conf. Quality of Multimedia Experience (QoMEX)*, 2022, doi: 10.1109/QoMEX55416.2022.9900881.  
[3] Y. S. Aluri, “Frontend Performance Optimization of Large-Scale E-commerce Landing Pages: A Comprehensive Analysis,” *International Journal of Computational and Experimental Science and Engineering (IJCESEN)*, vol. 11, no. 4, pp. 9123–9134, 2025, doi: 10.22399/ijcesen.4372.  
[4] J. Clapton *et al.*, “Client-Side vs Server-Side Rendering: Impacts on Performance and User Experience in Web Applications,” in *Anais do XXIV Simpósio Brasileiro de Qualidade de Software (SBQS)*, 2025, doi: 10.5753/sbqs.2025.15078.  
[5] R. Hanafi, A. Haq, and N. Agustin, “Comparison of Web Page Rendering Methods Based on Next.js Framework Using Page Loading Time Test,” *Teknika*, vol. 13, no. 1, pp. 102–108, Mar. 2024, doi: 10.34148/teknika.v13i1.769.  
[6] N. Cahyono and Kamarudin, “Perbandingan Gtmetrix, Lighthouse, Pingdom dan Pagespeed Insight dalam Evaluasi Performa Website,” *Jurnal Ilmiah Media Sisfo*, vol. 18, no. 2, pp. 201–210, Oct. 2024, doi: 10.33998/mediasisfo.2024.18.2.1901.  
[7] A. Widi, E. Sediyono, and Hendry, “Analisa Performa Website Organisasi Akuatik menggunakan Automated Software Testing GTmetrix,” *Jurnal Teknologi Sistem Informasi (JTSI)*, vol. 5, no. 2, pp. 25–33, 2024, doi: 10.35957/jtsi.v5i2.5925.  
[8] Y. Prilyansyah and Susanto, “Optimasi Performa API Aplikasi E-Commerce Menggunakan Redis Caching,” *STRING (Satuan Tulisan Riset dan Inovasi Teknologi)*, vol. 10, no. 2, Dec. 2025, doi: 10.30998/string.v10i2.957.  
[9] F. Dipraja and A. Rahman, “Penerapan Redis Cluster Meningkatkan Efisiensi Caching Arsitektur Microservices,” *Intellect: Indonesian Journal of Learning and Technological Innovation*, vol. 4, no. 1, Oct. 2025, doi: 10.57255/intellect.v4i1.1445.  
[10] N. Sabbag Filho, “Comparison between Client-Side Rendering and Server-Side Rendering: Impacts on Performance and User Experience,” *Leaders.Tec.Br*, 2025, doi: 10.5281/zenodo.14914792.  
[11] S. Gangishetti and V. Jain, “Comparative Analysis of Client-Side vs. Server-Side Rendering for Large-Scale Content Platforms,” *IJAIBDCMS*, vol. 7, no. 1, 2026, doi: 10.63282/3050-9416.IJAIBDCMS-V7I1P112.  
[12] N. P. P. Cahyono, Hoiriyah, A. K. Darmawan, and Rofiuddin, “Analisis Kinerja Client-Side Rendering pada Hybrid LMS menggunakan Metrik Core Web Vitals di berbagai Kondisi Jaringan,” *Sistemasi: Jurnal Sistem Informasi*, vol. 15, no. 7, pp. 2602–2617, 2026.  
[13] Fakultas Teknik Universitas Islam Madura, *Panduan Penulisan Proposal Skripsi/TA Fakultas Teknik UIM (FT-UIM) Pamekasan Tahun 2023/2024*. Pamekasan: FT-UIM, 2024.
