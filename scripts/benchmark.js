'use strict';

/**
 * Skrip Uji Performa — Sistem Pembayaran Pondok Pesantren Bettet
 * Mengukur:
 * 1. Inisialisasi & migrasi DB SQLite (in-memory & disk temp)
 * 2. Seeding & beban data besar (1000 santri + 9000 tagihan + pembayaran)
 * 3. Latensi query utama store (dashboard, listSantri, listTagihan, listPembayaran, getLaporan)
 * 4. Throughput & latensi generator QR Code ISO/IEC 18004 + EMVCo QRIS CRC16
 * 5. Uji beban HTTP REST API konkurensi (p50, p95, p99, req/sec) + penggunaan memori (RSS/Heap)
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { openDatabase } = require('../src/db');
const { createStore } = require('../src/store');
const { createServer } = require('../src/app');
const { renderQrSvg, encodeQrMatrix } = require('../src/qr');
const {
  crc16Ccitt,
  buildDynamicQrisFromStatic,
  buildSandboxQrisPayload
} = require('../src/qris');

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function summarizeMs(samples) {
  const sorted = samples.slice().sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  return {
    count: sorted.length,
    min: Number(sorted[0].toFixed(3)),
    avg: Number((sum / sorted.length).toFixed(3)),
    p50: Number(percentile(sorted, 50).toFixed(3)),
    p95: Number(percentile(sorted, 95).toFixed(3)),
    p99: Number(percentile(sorted, 99).toFixed(3)),
    max: Number(sorted[sorted.length - 1].toFixed(3))
  };
}

function measureSync(label, iterations, fn) {
  // Warmup
  fn(0);
  const samples = [];
  const tStart = performance.now();
  for (let i = 0; i < iterations; i++) {
    const t0 = performance.now();
    fn(i);
    samples.push(performance.now() - t0);
  }
  const totalMs = performance.now() - tStart;
  return {
    label,
    total_ms: Number(totalMs.toFixed(2)),
    ops_per_sec: Number(((iterations / totalMs) * 1000).toFixed(1)),
    ...summarizeMs(samples)
  };
}

async function benchHttp(baseUrl, pathname, totalRequests, concurrency) {
  const samples = [];
  let errors = 0;
  let nextIdx = 0;
  const tStart = performance.now();

  async function worker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= totalRequests) return;
      const t0 = performance.now();
      try {
        const res = await fetch(`${baseUrl}${pathname}`);
        await res.arrayBuffer();
        if (!res.ok) errors += 1;
      } catch {
        errors += 1;
      }
      samples.push(performance.now() - t0);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const totalMs = performance.now() - tStart;
  return {
    endpoint: pathname,
    concurrency,
    errors,
    total_ms: Number(totalMs.toFixed(2)),
    req_per_sec: Number(((totalRequests / totalMs) * 1000).toFixed(1)),
    ...summarizeMs(samples)
  };
}

function populateScaleData(db, store, santriCount) {
  const komplekList = ['Komplek Al-Hidayah', 'Komplek Darussalam', 'Komplek Az-Zahra', 'Komplek Al-Falah', 'Komplek Khadijah'];
  const jenjangList = ['Ibtidaiyah', 'Wustha', 'Tsanawiyah', 'Aliyah'];
  const types = store.listBillTypes();
  const typeByCode = Object.fromEntries(types.map((t) => [t.kode, t]));

  const insSantri = db.prepare(`
    INSERT INTO santri (nis, nama, jenis_kelamin, komplek, kamar, jenjang_madrasah, kelas_madrasah, nama_wali, no_hp_wali, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Aktif')
  `);
  const insTagihan = db.prepare(`
    INSERT INTO tagihan (santri_id, jenis_tagihan_id, tahun_ajaran, periode, deskripsi, nominal, terbayar, status)
    VALUES (?, ?, '2026/2027', ?, ?, ?, 0, 'belum_bayar')
  `);

  const periods = [
    { kode: 'spp_pondok', periode: 'November 2026' },
    { kode: 'spp_pondok', periode: 'Desember 2026' },
    { kode: 'spp_madrasah', periode: 'November 2026' },
    { kode: 'spp_madrasah', periode: 'Desember 2026' },
    { kode: 'uang_cawu', periode: 'Cawu 1 (2026/2027)' },
    { kode: 'uang_cawu', periode: 'Cawu 2 (2026/2027)' },
    { kode: 'uang_cawu', periode: 'Cawu 3 (2026/2027)' },
    { kode: 'uang_gabah', periode: 'Gabah 2026/2027' },
    { kode: 'uang_akhirussanah', periode: 'Akhirussanah 2026/2027' }
  ];

  const t0 = performance.now();
  db.exec('BEGIN IMMEDIATE');
  for (let i = 1; i <= santriCount; i++) {
    const nis = `PERF-${String(i).padStart(4, '0')}`;
    const res = insSantri.run(
      nis,
      `Santri Uji ${i}`,
      i % 2 === 0 ? 'Putri' : 'Putra',
      komplekList[i % komplekList.length],
      `K-${(i % 20) + 1}`,
      jenjangList[i % jenjangList.length],
      `Kelas ${(i % 3) + 1}`,
      `Wali ${i}`,
      `08120000${String(i).padStart(4, '0')}`
    );
    const santriId = Number(res.lastInsertRowid);
    for (const p of periods) {
      const jt = typeByCode[p.kode];
      insTagihan.run(santriId, jt.id, p.periode, `${jt.nama} - ${p.periode}`, jt.nominal_default);
    }
  }
  db.exec('COMMIT');

  // Record 300 realistic multi-item payments (~30% santri)
  const payCount = Math.min(300, Math.floor(santriCount * 0.3));
  const payStart = performance.now();
  for (let i = 1; i <= payCount; i++) {
    const bills = store.listTagihan({ santri_id: i }).slice(0, 3);
    if (bills.length) {
      store.createPembayaran({
        santri_id: i,
        metode_bayar: i % 3 === 0 ? 'QRIS' : i % 2 === 0 ? 'Transfer Bank' : 'Tunai',
        items: bills.map((b) => ({ tagihan_id: b.id, nominal_bayar: b.nominal }))
      });
    }
  }
  const seedMs = performance.now() - t0;
  const payMs = performance.now() - payStart;
  return {
    santri_count: santriCount,
    tagihan_count: santriCount * periods.length,
    pembayaran_count: payCount,
    seed_total_ms: Number(seedMs.toFixed(2)),
    payments_total_ms: Number(payMs.toFixed(2))
  };
}

async function main() {
  const memStart = process.memoryUsage();
  const tmpDbPath = path.join(os.tmpdir(), `bettet-perf-${Date.now()}.db`);

  const tInit0 = performance.now();
  const db = openDatabase(tmpDbPath);
  const store = createStore(db);
  const dbInitMs = Number((performance.now() - tInit0).toFixed(2));

  const scaleInfo = populateScaleData(db, store, 500);

  // Measure database/store read queries at 500 santri / 4500 tagihan / 150 pembayaran
  const storeBench = [
    measureSync('getDashboard()', 30, () => store.getDashboard('2026/2027')),
    measureSync('listSantri()', 30, () => store.listSantri({})),
    measureSync('listTagihan(aktif)', 30, () => store.listTagihan({ status: 'aktif' })),
    measureSync('listPembayaran()', 30, () => store.listPembayaran({})),
    measureSync('getLaporan()', 30, () => store.getLaporan({ tahun_ajaran: '2026/2027' })),
    measureSync('lookupSantriByNis()', 50, (i) => store.lookupSantriByNis(`PERF-${String((i % 500) + 1).padStart(4, '0')}`))
  ];

  // Measure QRIS & QR encoder
  const staticBody = '00020101021151390014ID.CO.QRIS.WWW0215ID2026BETTET0015204829953033605802ID5909PP BETTET6009PAMEKASAN6304';
  const staticQris = staticBody + crc16Ccitt(staticBody);
  const sampleDynamic = buildSandboxQrisPayload({
    merchantName: 'PP BETTET',
    merchantCity: 'PAMEKASAN',
    amount: 25000,
    referenceId: 'QRIS-20261225-0001'
  });

  const qrBench = [
    measureSync('crc16Ccitt()', 1000, () => crc16Ccitt(staticBody)),
    measureSync('buildDynamicQrisFromStatic()', 200, (i) => buildDynamicQrisFromStatic(staticQris, 25000 + i, `QRIS-20261225-${String(i).padStart(4, '0')}`)),
    measureSync('encodeQrMatrix()', 30, () => encodeQrMatrix(sampleDynamic)),
    measureSync('renderQrSvg()', 30, () => renderQrSvg(sampleDynamic, { pixelSize: 260 }))
  ];

  // HTTP concurrency benchmark
  const server = createServer(store, {
    publicDir: path.join(__dirname, '..', 'public')
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  let httpBench = [];
  try {
    // Benchmark QRIS status polling (real DB read + QR SVG render)
    const sampleBills = store.listTagihan({ santri_id: 1 }).filter((b) => b.status !== 'lunas');
    let qrisPollBench = null;
    if (sampleBills.length) {
      const qrisTx = store.createQrisTransaction({
        santri_id: 1,
        items: [{ tagihan_id: sampleBills[0].id, nominal_bayar: sampleBills[0].sisa }]
      });
      qrisPollBench = await benchHttp(baseUrl, `/api/qris/${qrisTx.order_id}/status`, 40, 10);
    }

    httpBench = [
      await benchHttp(baseUrl, '/api/health', 200, 20),
      await benchHttp(baseUrl, '/', 100, 10),
      await benchHttp(baseUrl, '/api/dashboard', 60, 10),
      await benchHttp(baseUrl, '/api/santri', 60, 10),
      await benchHttp(baseUrl, '/api/tagihan?status=aktif', 40, 10),
      await benchHttp(baseUrl, '/api/pembayaran', 60, 10),
      await benchHttp(baseUrl, '/api/laporan', 60, 10),
      await benchHttp(baseUrl, '/api/portal/santri?nis=PERF-0001', 100, 10),
      ...(qrisPollBench ? [qrisPollBench] : [])
    ];
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    for (const suffix of ['', '-wal', '-shm']) {
      try {
        fs.rmSync(tmpDbPath + suffix, { force: true });
      } catch {
        // ignore cleanup errors
      }
    }
  }

  const memEnd = process.memoryUsage();
  const report = {
    timestamp: new Date().toISOString(),
    environment: {
      node: process.version,
      platform: `${os.platform()} ${os.release()}`,
      arch: os.arch(),
      cpu: os.cpus()[0]?.model || 'unknown',
      cpu_cores: os.cpus().length,
      ram_total_gb: Number((os.totalmem() / (1024 ** 3)).toFixed(2))
    },
    db_init_ms: dbInitMs,
    scale: scaleInfo,
    memory_mb: {
      rss_start: Number((memStart.rss / (1024 ** 2)).toFixed(2)),
      rss_end: Number((memEnd.rss / (1024 ** 2)).toFixed(2)),
      heap_used_start: Number((memStart.heapUsed / (1024 ** 2)).toFixed(2)),
      heap_used_end: Number((memEnd.heapUsed / (1024 ** 2)).toFixed(2))
    },
    store_bench: storeBench,
    qr_bench: qrBench,
    http_bench: httpBench
  };

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
