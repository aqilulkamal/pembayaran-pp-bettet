'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');
const { openDatabase, seedDemoData } = require('../src/db');
const { createStore } = require('../src/store');
const { createServer } = require('../src/app');
const { encodeQrMatrix, renderQrSvg, _internals: qrInt } = require('../src/qr');
const {
  crc16Ccitt,
  validateQrisPayload,
  buildDynamicQrisFromStatic,
  buildSandboxQrisPayload
} = require('../src/qris');

test('database initializes exact 5 pesantren bill types and tariffs', () => {
  const db = openDatabase(':memory:');
  const store = createStore(db);
  const types = store.listBillTypes();

  assert.equal(types.length, 5);
  assert.deepEqual(
    types.map((t) => ({ nama: t.nama, siklus: t.siklus, nominal_default: t.nominal_default })),
    [
      { nama: 'SPP Pondok', siklus: 'Bulanan', nominal_default: 25000 },
      { nama: 'SPP Madrasah', siklus: 'Bulanan', nominal_default: 25000 },
      { nama: 'Uang Cawu', siklus: 'Caturwulan', nominal_default: 20000 },
      { nama: 'Uang Gabah', siklus: 'Tahunan', nominal_default: 100000 },
      { nama: 'Uang Akhirussanah', siklus: 'Tahunan', nominal_default: 100000 }
    ]
  );

  // Verify demo seed never produces overpayment / negative sisa
  seedDemoData(db);
  const allBills = store.listTagihan({});
  assert.ok(allBills.length > 0);
  for (const bill of allBills) {
    assert.ok(bill.terbayar <= bill.nominal, `overpaid demo bill: ${bill.jenis_nama} ${bill.periode}`);
    assert.ok(bill.sisa >= 0, `negative sisa: ${bill.jenis_nama} ${bill.periode}`);
  }
  db.close();
});

test('bulk bill generation, multi-bill partial payment, and void rollback work atomically', () => {
  const db = openDatabase(':memory:');
  const store = createStore(db);

  const s1 = store.createSantri({
    nis: 'BT-001',
    nama: 'Zaidul Khoir',
    komplek: 'Komplek Al-Hidayah',
    jenjang_madrasah: 'Tsanawiyah',
    nama_wali: 'Bpk. Hasan'
  });
  const s2 = store.createSantri({
    nis: 'BT-002',
    nama: 'Umar Faruq',
    komplek: 'Komplek Darussalam',
    jenjang_madrasah: 'Aliyah',
    nama_wali: 'Bpk. Salim'
  });

  // Generate SPP Pondok and Uang Akhirussanah
  const bulk1 = store.generateBulkTagihan({
    jenis_kode: 'spp_pondok',
    tahun_ajaran: '2026/2027',
    periode: 'Januari 2027',
    nominal: 25000
  });
  assert.equal(bulk1.created, 2);
  assert.equal(bulk1.skipped, 0);

  // Re-run same bulk should skip duplicates
  const bulkDup = store.generateBulkTagihan({
    jenis_kode: 'spp_pondok',
    tahun_ajaran: '2026/2027',
    periode: 'Januari 2027',
    nominal: 25000
  });
  assert.equal(bulkDup.created, 0);
  assert.equal(bulkDup.skipped, 2);

  // Generate Uang Akhirussanah for all active santri
  const bulk2 = store.generateBulkTagihan({
    jenis_kode: 'uang_akhirussanah',
    tahun_ajaran: '2026/2027',
    periode: 'Akhirussanah 2026/2027',
    nominal: 100000
  });
  assert.equal(bulk2.created, 2);

  const s1Bills = store.listTagihan({ santri_id: s1.id });
  assert.equal(s1Bills.length, 2);
  const sppBill = s1Bills.find((b) => b.jenis_kode === 'spp_pondok');
  const akhirBill = s1Bills.find((b) => b.jenis_kode === 'uang_akhirussanah');

  // Overpayment must fail
  assert.throws(() => {
    store.createPembayaran({
      santri_id: s1.id,
      items: [{ tagihan_id: sppBill.id, nominal_bayar: 50000 }]
    });
  }, /melebihi sisa tagihan/);

  // Pay SPP Pondok in full (25k) + partial Uang Akhirussanah (40k)
  const payment = store.createPembayaran({
    santri_id: s1.id,
    metode_bayar: 'Tunai',
    items: [
      { tagihan_id: sppBill.id, nominal_bayar: 25000 },
      { tagihan_id: akhirBill.id, nominal_bayar: 40000 }
    ]
  });

  assert.equal(payment.pembayaran.total_bayar, 65000);
  assert.match(payment.pembayaran.nomor_kwitansi, /^KWT-\d{8}-\d{4}$/);
  assert.equal(payment.items.length, 2);
  assert.equal(payment.sisa_tunggakan_santri, 60000);

  const detailAfterPay = store.getSantriDetail(s1.id);
  const sppUpdated = detailAfterPay.tagihan.find((b) => b.id === sppBill.id);
  const akhirUpdated = detailAfterPay.tagihan.find((b) => b.id === akhirBill.id);
  assert.equal(sppUpdated.status, 'lunas');
  assert.equal(akhirUpdated.status, 'cicilan');
  assert.equal(akhirUpdated.sisa, 60000);

  // Void payment -> balances must roll back
  const voided = store.voidPembayaran(payment.pembayaran.id, 'Salah input');
  assert.equal(voided.pembayaran.status, 'dibatalkan');
  assert.equal(voided.sisa_tunggakan_santri, 125000);

  const detailAfterVoid = store.getSantriDetail(s1.id);
  assert.equal(detailAfterVoid.tagihan.find((b) => b.id === sppBill.id).status, 'belum_bayar');
  assert.equal(detailAfterVoid.tagihan.find((b) => b.id === akhirBill.id).status, 'belum_bayar');

  // Cannot delete santri with payment history
  assert.throws(() => store.deleteSantri(s1.id), /tidak dapat dihapus/);
  // Can delete santri without payment history
  assert.deepEqual(store.deleteSantri(s2.id), { deleted: true, id: s2.id });

  db.close();
});

test('HTTP server serves HTML and REST API endpoints for 5 bill types', async () => {
  const db = openDatabase(':memory:');
  seedDemoData(db);
  const store = createStore(db);
  const server = createServer(store, {
    publicDir: path.join(__dirname, '..', 'public')
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const htmlText = await htmlRes.text();
    assert.match(htmlText, /Pondok Pesantren Bettet/);

    const dashRes = await fetch(`${baseUrl}/api/dashboard`);
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();
    assert.equal(dash.per_jenis.length, 5);
    assert.deepEqual(
      dash.per_jenis.map((j) => j.nama),
      ['SPP Pondok', 'SPP Madrasah', 'Uang Cawu', 'Uang Gabah', 'Uang Akhirussanah']
    );

    const lapRes = await fetch(`${baseUrl}/api/laporan`);
    assert.equal(lapRes.status, 200);
    const lap = await lapRes.json();
    assert.equal(lap.rekap_jenis.length, 5);
    assert.ok(lap.tunggakan_santri.length > 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
});

test('ISO/IEC 18004 QR encoder satisfies BCH, capacity, and Reed-Solomon invariants', () => {
  // Known ISO format/version BCH vectors
  assert.equal(qrInt.getFormatBits(0b00, 0), 0x5412); // EC Level M, mask 0
  assert.equal(qrInt.getFormatBits(0b01, 0), 0x77c4); // EC Level L, mask 0
  assert.equal(qrInt.getVersionBits(7), 0x07c94);     // Version 7

  // Verify raw free modules match totalCodewords * 8 + remainder for versions 1..14
  const expectedRemainder = { 1: 0, 2: 7, 3: 7, 4: 7, 5: 7, 6: 7, 7: 0, 8: 0, 9: 0, 10: 0, 11: 0, 12: 0, 13: 0, 14: 3 };
  for (let v = 1; v <= 14; v++) {
    const [totalCw] = qrInt.VERSION_EC_M[v];
    const { size, isFunc } = qrInt.buildMatrixBase(v);
    let freeModules = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r][c]) freeModules += 1;
      }
    }
    assert.equal(freeModules, totalCw * 8 + expectedRemainder[v], `capacity mismatch at version ${v}`);
  }

  // Reed-Solomon syndrome test (evaluate codeword polynomial at α^0..α^(ec-1))
  const qrisSample = buildSandboxQrisPayload({
    merchantName: 'PP BETTET',
    merchantCity: 'PAMEKASAN',
    amount: 225000,
    referenceId: 'QRIS-20261225-0001'
  });
  const bytes = Array.from(Buffer.from(qrisSample, 'utf8'));
  const matrix = encodeQrMatrix(qrisSample);
  const dataCw = qrInt.encodeDataCodewords(bytes, matrix.version);
  const { blocks, ecBlocks } = qrInt.interleaveCodewords(dataCw, matrix.version);

  const gfPow = (exp) => {
    let x = 1;
    for (let i = 0; i < exp; i++) {
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    return x;
  };

  for (let b = 0; b < blocks.length; b++) {
    const codeword = blocks[b].concat(ecBlocks[b]);
    const ecCount = ecBlocks[b].length;
    for (let rootIdx = 0; rootIdx < ecCount; rootIdx++) {
      const alpha = gfPow(rootIdx);
      let acc = 0;
      for (const coeff of codeword) {
        acc = qrInt.gfMul(acc, alpha) ^ coeff;
      }
      assert.equal(acc, 0, `RS syndrome non-zero at block ${b}, root ${rootIdx}`);
    }
  }

  const svg = renderQrSvg(qrisSample, { pixelSize: 240 });
  assert.match(svg, /^<svg /);
  assert.match(svg, /<\/svg>$/);
});

test('EMVCo QRIS CRC16, static-to-dynamic conversion, and webhook settlement work end-to-end', async () => {
  // Standard CRC16-CCITT (0xFFFF, 0x1021) test vector
  assert.equal(crc16Ccitt('123456789'), '29B1');

  // Build valid static QRIS (POI 11, no Tag 54) and convert to Dynamic (POI 12, Tag 54)
  const staticBody =
    '000201' +
    '010211' +
    '51390014ID.CO.QRIS.WWW0215ID2026BETTET001' +
    '52048299' +
    '5303360' +
    '5802ID' +
    '5909PP BETTET' +
    '6009PAMEKASAN' +
    '6304';
  const staticQris = staticBody + crc16Ccitt(staticBody);
  assert.equal(validateQrisPayload(staticQris).valid, true);

  const dynamicQris = buildDynamicQrisFromStatic(staticQris, 150000, 'QRIS-20261225-0001');
  const parsedDynamic = validateQrisPayload(dynamicQris);
  assert.equal(parsedDynamic.valid, true);
  assert.equal(parsedDynamic.poi, '12');
  assert.equal(parsedDynamic.amount, 150000);
  assert.equal(parsedDynamic.merchant_name, 'PP BETTET');

  // End-to-end HTTP test for QRIS create, unique code, webhook settle, idempotency, portal, and Midtrans signature
  const db = openDatabase(':memory:');
  seedDemoData(db);
  const store = createStore(db);
  store.updateSettings({
    qris_mode: 'dinamis_lokal',
    qris_static_payload: staticQris,
    qris_use_unique_code: 'true',
    qris_webhook_secret: 'secret-test-123',
    midtrans_server_key: 'SB-Mid-server-TESTKEY'
  });

  const server = createServer(store, {
    publicDir: path.join(__dirname, '..', 'public')
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Public portal page + lookup
    const portalHtmlRes = await fetch(`${baseUrl}/bayar.html`);
    assert.equal(portalHtmlRes.status, 200);
    const portalRes = await fetch(`${baseUrl}/api/portal/santri?nis=BT-2026-001`);
    assert.equal(portalRes.status, 200);
    const portalData = await portalRes.json();
    const unpaidBill = portalData.tagihan.find((t) => t.status !== 'lunas');
    assert.ok(unpaidBill);

    // Create QRIS payment automatically
    const createRes = await fetch(`${baseUrl}/api/qris/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        santri_id: portalData.santri.id,
        items: [{ tagihan_id: unpaidBill.id, nominal_bayar: unpaidBill.sisa }]
      })
    });
    assert.equal(createRes.status, 201);
    const qrisTx = await createRes.json();
    assert.equal(qrisTx.status, 'pending');
    assert.equal(qrisTx.provider, 'dinamis_lokal');
    assert.ok(qrisTx.kode_unik >= 1 && qrisTx.kode_unik <= 999);
    assert.equal(qrisTx.total_bayar, unpaidBill.sisa + qrisTx.kode_unik);
    assert.match(qrisTx.qr_svg, /^<svg /);
    assert.equal(validateQrisPayload(qrisTx.qris_payload).valid, true);

    // Reject webhook with bad secret
    const badHook = await fetch(`${baseUrl}/api/qris/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: qrisTx.total_bayar, secret: 'wrong' })
    });
    assert.equal(badHook.status, 401);

    // Auto-settle via exact unique amount matching (no order_id needed!)
    const okHook = await fetch(`${baseUrl}/api/qris/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-secret': 'secret-test-123'
      },
      body: JSON.stringify({ amount: qrisTx.total_bayar, reference: 'MUTASI-001' })
    });
    assert.equal(okHook.status, 200);
    const hookJson = await okHook.json();
    assert.equal(hookJson.status, 'paid');
    assert.ok(hookJson.pembayaran_id);

    // Verify status polling returns paid + kwitansi
    const statusRes = await fetch(`${baseUrl}/api/qris/${qrisTx.order_id}/status`);
    const statusJson = await statusRes.json();
    assert.equal(statusJson.status, 'paid');
    assert.ok(statusJson.kwitansi.pembayaran.nomor_kwitansi);

    // Verify idempotency via Midtrans webhook signature check on a second bill
    const secondBill = portalData.tagihan.find((t) => t.status !== 'lunas' && t.id !== unpaidBill.id);
    const tx2Res = await fetch(`${baseUrl}/api/qris/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        santri_id: portalData.santri.id,
        items: [{ tagihan_id: secondBill.id, nominal_bayar: secondBill.sisa }]
      })
    });
    const tx2 = await tx2Res.json();
    const grossStr = `${tx2.total_bayar}.00`;
    const validSig = crypto
      .createHash('sha512')
      .update(`${tx2.order_id}200${grossStr}SB-Mid-server-TESTKEY`)
      .digest('hex');

    const badMt = await fetch(`${baseUrl}/api/qris/webhook/midtrans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_id: tx2.order_id, status_code: '200', gross_amount: grossStr, signature_key: 'bad', transaction_status: 'settlement' })
    });
    assert.equal(badMt.status, 401);

    const okMt = await fetch(`${baseUrl}/api/qris/webhook/midtrans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_id: tx2.order_id, status_code: '200', gross_amount: grossStr, signature_key: validSig, transaction_status: 'settlement', transaction_id: 'MT-TX-99' })
    });
    assert.equal(okMt.status, 200);
    const okMtJson = await okMt.json();
    assert.equal(okMtJson.status, 'paid');

    // Duplicate Midtrans webhook must stay idempotent
    const dupMt = await fetch(`${baseUrl}/api/qris/webhook/midtrans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_id: tx2.order_id, status_code: '200', gross_amount: grossStr, signature_key: validSig, transaction_status: 'settlement', transaction_id: 'MT-TX-99' })
    });
    assert.equal(dupMt.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
});
