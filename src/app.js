'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { AppError } = require('./store');
const { validateQrisPayload } = require('./qris');

async function chargeMidtransQris(draft) {
  const serverKey = String(draft.settings.midtrans_server_key || '').trim();
  if (!serverKey) {
    throw new AppError('Midtrans Server Key belum diisi di Pengaturan QRIS.');
  }
  const isProd = draft.settings.midtrans_env === 'production';
  const endpoint = isProd
    ? 'https://api.midtrans.com/v2/charge'
    : 'https://api.sandbox.midtrans.com/v2/charge';
  const authHeader = 'Basic ' + Buffer.from(`${serverKey}:`).toString('base64');

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: authHeader
    },
    body: JSON.stringify({
      payment_type: 'qris',
      transaction_details: {
        order_id: draft.orderId,
        gross_amount: draft.totalBayar
      },
      item_details: draft.validatedItems.map((it) => ({
        id: String(it.tagihan_id),
        price: it.nominal_bayar,
        quantity: 1,
        name: `${it.jenis_nama} ${it.periode}`.slice(0, 50)
      })),
      customer_details: {
        first_name: draft.santri.nama.slice(0, 50),
        phone: draft.santri.no_hp_wali || ''
      },
      qris: {
        acquirer: 'gopay'
      }
    })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.qr_string) {
    throw new AppError(`Midtrans QRIS gagal: ${data.status_message || `HTTP ${res.status}`}`, 502);
  }
  return {
    qris_payload: data.qr_string,
    gateway_ref: data.transaction_id || '',
    provider: 'midtrans'
  };
}

function verifyWebhookSecret(req, body, settings) {
  const configured = String(settings.qris_webhook_secret || '').trim();
  if (!configured) return true;
  const provided =
    req.headers['x-webhook-secret'] ||
    (req.headers.authorization || '').replace(/^Bearer\s+/i, '') ||
    body.secret ||
    '';
  const a = Buffer.from(String(provided));
  const b = Buffer.from(configured);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

function sendJson(res, statusCode, data) {
  const payload = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(payload);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    const MAX_BYTES = 4 * 1024 * 1024;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BYTES) {
        reject(new AppError('Ukuran payload melebihi batas.', 413));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new AppError('Format JSON tidak valid.', 400));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

function queryToObject(searchParams) {
  const obj = {};
  for (const [k, v] of searchParams.entries()) {
    if (v !== '') obj[k] = v;
  }
  return obj;
}

function serveStatic(publicDir, reqPath, res) {
  const normalized = reqPath === '/' ? '/index.html' : reqPath;
  const relPath = normalized.replace(/^\/+/, '');
  const fullPath = path.resolve(publicDir, relPath);
  const rootPrefix = publicDir.endsWith(path.sep) ? publicDir : `${publicDir}${path.sep}`;

  if (fullPath !== publicDir && !fullPath.startsWith(rootPrefix)) {
    sendJson(res, 403, { error: 'Akses ditolak.' });
    return;
  }

  let target = fullPath;
  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    if (!path.extname(relPath)) {
      target = path.join(publicDir, 'index.html');
    } else {
      sendJson(res, 404, { error: 'Berkas tidak ditemukan.' });
      return;
    }
  }

  const ext = path.extname(target).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': mime });
  fs.createReadStream(target).pipe(res);
}

function createServer(store, options = {}) {
  const publicDir = path.resolve(options.publicDir || path.join(__dirname, '..', 'public'));

  return http.createServer(async (req, res) => {
    try {
      const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const pathname = parsedUrl.pathname;
      const method = req.method.toUpperCase();
      const query = queryToObject(parsedUrl.searchParams);

      if (!pathname.startsWith('/api/')) {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { error: 'Metode tidak diizinkan.' });
          return;
        }
        serveStatic(publicDir, pathname, res);
        return;
      }

      // API Routing
      if (pathname === '/api/health' && method === 'GET') {
        sendJson(res, 200, { ok: true, service: 'pembayaran-pp-bettet' });
        return;
      }

      if (pathname === '/api/dashboard' && method === 'GET') {
        sendJson(res, 200, store.getDashboard(query.tahun_ajaran));
        return;
      }

      if (pathname === '/api/filters' && method === 'GET') {
        sendJson(res, 200, store.getFilterOptions());
        return;
      }

      if (pathname === '/api/pengaturan') {
        if (method === 'GET') {
          sendJson(res, 200, store.getSettings());
          return;
        }
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          sendJson(res, 200, store.updateSettings(body));
          return;
        }
      }

      if (pathname === '/api/pengaturan/logo' && method === 'POST') {
        const body = await readJsonBody(req);
        const dataUrl = String(body.data_url || '');
        const match = dataUrl.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
        if (!match) {
          throw new AppError('Format gambar tidak didukung. Gunakan PNG, JPG, atau WebP.');
        }
        const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
        const buf = Buffer.from(match[2], 'base64');
        if (buf.length > 2 * 1024 * 1024) {
          throw new AppError('Ukuran file logo maksimal 2 MB.');
        }
        const imgDir = path.join(publicDir, 'img');
        fs.mkdirSync(imgDir, { recursive: true });
        const fileName = `logo-pesantren.${ext}`;
        fs.writeFileSync(path.join(imgDir, fileName), buf);
        const logoUrl = `/img/${fileName}?v=${Date.now()}`;
        const updated = store.updateSettings({ logo_url: logoUrl });
        sendJson(res, 200, { ok: true, logo_url: logoUrl, pengaturan: updated });
        return;
      }

      if (pathname === '/api/jenis-tagihan' && method === 'GET') {
        sendJson(res, 200, store.listBillTypes());
        return;
      }

      const jenisMatch = pathname.match(/^\/api\/jenis-tagihan\/(\d+)$/);
      if (jenisMatch && method === 'PUT') {
        const body = await readJsonBody(req);
        sendJson(res, 200, store.updateBillType(Number(jenisMatch[1]), body));
        return;
      }

      if (pathname === '/api/santri') {
        if (method === 'GET') {
          sendJson(res, 200, store.listSantri(query));
          return;
        }
        if (method === 'POST') {
          const body = await readJsonBody(req);
          sendJson(res, 201, store.createSantri(body));
          return;
        }
      }

      const santriMatch = pathname.match(/^\/api\/santri\/(\d+)$/);
      if (santriMatch) {
        const id = Number(santriMatch[1]);
        if (method === 'GET') {
          sendJson(res, 200, store.getSantriDetail(id));
          return;
        }
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          sendJson(res, 200, store.updateSantri(id, body));
          return;
        }
        if (method === 'DELETE') {
          sendJson(res, 200, store.deleteSantri(id));
          return;
        }
      }

      if (pathname === '/api/tagihan') {
        if (method === 'GET') {
          sendJson(res, 200, store.listTagihan(query));
          return;
        }
        if (method === 'POST') {
          const body = await readJsonBody(req);
          sendJson(res, 201, store.createTagihan(body));
          return;
        }
      }

      if (pathname === '/api/tagihan/bulk' && method === 'POST') {
        const body = await readJsonBody(req);
        sendJson(res, 201, store.generateBulkTagihan(body));
        return;
      }

      const tagihanMatch = pathname.match(/^\/api\/tagihan\/(\d+)$/);
      if (tagihanMatch) {
        const id = Number(tagihanMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          sendJson(res, 200, store.updateTagihan(id, body));
          return;
        }
        if (method === 'DELETE') {
          sendJson(res, 200, store.deleteTagihan(id));
          return;
        }
      }

      if (pathname === '/api/pembayaran') {
        if (method === 'GET') {
          sendJson(res, 200, store.listPembayaran(query));
          return;
        }
        if (method === 'POST') {
          const body = await readJsonBody(req);
          sendJson(res, 201, store.createPembayaran(body));
          return;
        }
      }

      const payMatch = pathname.match(/^\/api\/pembayaran\/(\d+)$/);
      if (payMatch && method === 'GET') {
        sendJson(res, 200, store.getPembayaranDetail(Number(payMatch[1])));
        return;
      }

      const voidMatch = pathname.match(/^\/api\/pembayaran\/(\d+)\/batal$/);
      if (voidMatch && method === 'POST') {
        const body = await readJsonBody(req);
        sendJson(res, 200, store.voidPembayaran(Number(voidMatch[1]), body.alasan));
        return;
      }

      if (pathname === '/api/laporan' && method === 'GET') {
        sendJson(res, 200, store.getLaporan(query));
        return;
      }

      // ===== QRIS AUTOMATIC PAYMENT ROUTES =====
      if (pathname === '/api/qris/validate-static' && method === 'POST') {
        const body = await readJsonBody(req);
        sendJson(res, 200, validateQrisPayload(body.payload));
        return;
      }

      if (pathname === '/api/qris/transactions' && method === 'GET') {
        sendJson(res, 200, store.listQrisTransactions(query));
        return;
      }

      if (pathname === '/api/qris/create' && method === 'POST') {
        const body = await readJsonBody(req);
        const draft = store.prepareQrisDraft(body);
        let override = { draft };
        if (draft.settings.qris_mode === 'midtrans' && draft.settings.midtrans_server_key) {
          const mt = await chargeMidtransQris(draft);
          override = { draft, ...mt };
        }
        sendJson(res, 201, store.createQrisTransaction(body, override));
        return;
      }

      const qrisStatusMatch = pathname.match(/^\/api\/qris\/([^/]+)\/status$/);
      if (qrisStatusMatch && method === 'GET') {
        const ref = decodeURIComponent(qrisStatusMatch[1]);
        sendJson(res, 200, store.getQrisTransaction(ref));
        return;
      }

      const qrisSimMatch = pathname.match(/^\/api\/qris\/([^/]+)\/simulate-pay$/);
      if (qrisSimMatch && method === 'POST') {
        const ref = decodeURIComponent(qrisSimMatch[1]);
        const settings = store.getSettings();
        if (settings.qris_mode === 'midtrans' && settings.midtrans_env === 'production') {
          throw new AppError('Simulasi pembayaran dinonaktifkan pada mode Midtrans Production.', 403);
        }
        sendJson(res, 200, store.settleQrisTransaction(ref, {
          source: 'Simulasi QRIS Otomatis',
          gateway_ref: `SIM-${Date.now()}`
        }));
        return;
      }

      const qrisCancelMatch = pathname.match(/^\/api\/qris\/([^/]+)\/cancel$/);
      if (qrisCancelMatch && method === 'POST') {
        const ref = decodeURIComponent(qrisCancelMatch[1]);
        sendJson(res, 200, store.cancelQrisTransaction(ref));
        return;
      }

      // Generic webhook for bank mutation / Android notification listeners / custom gateways
      if (pathname === '/api/qris/webhook' && method === 'POST') {
        const body = await readJsonBody(req);
        const settings = store.getSettings();
        if (!verifyWebhookSecret(req, body, settings)) {
          throw new AppError('Webhook secret tidak valid.', 401);
        }
        const gatewayRef = String(body.reference || body.transaction_id || '').trim();
        const source = String(body.source || 'Webhook QRIS Otomatis').trim();
        let settled;
        if (body.order_id) {
          settled = store.settleQrisTransaction(String(body.order_id), { gateway_ref: gatewayRef, source });
        } else if (body.amount !== undefined) {
          settled = store.matchAndSettleByAmount(body.amount, gatewayRef, source);
        } else {
          throw new AppError('Kirim order_id atau amount pada body webhook.');
        }
        sendJson(res, 200, { ok: true, status: settled.status, order_id: settled.order_id, pembayaran_id: settled.pembayaran_id });
        return;
      }

      // Midtrans official notification webhook (SHA-512 signature verified)
      if (pathname === '/api/qris/webhook/midtrans' && method === 'POST') {
        const body = await readJsonBody(req);
        const settings = store.getSettings();
        const serverKey = String(settings.midtrans_server_key || '').trim();
        if (!serverKey) {
          throw new AppError('Midtrans Server Key belum dikonfigurasi.', 400);
        }
        const expectedSig = crypto
          .createHash('sha512')
          .update(`${body.order_id || ''}${body.status_code || ''}${body.gross_amount || ''}${serverKey}`)
          .digest('hex');
        if (!body.signature_key || expectedSig !== String(body.signature_key).toLowerCase()) {
          throw new AppError('Signature Midtrans tidak valid.', 401);
        }
        const txStatus = String(body.transaction_status || '').toLowerCase();
        if (txStatus === 'settlement' || txStatus === 'capture') {
          const settled = store.settleQrisTransaction(String(body.order_id), {
            gateway_ref: body.transaction_id || '',
            source: 'Midtrans QRIS',
            allowExpired: true
          });
          sendJson(res, 200, { ok: true, status: settled.status, order_id: settled.order_id });
          return;
        }
        if (txStatus === 'expire' || txStatus === 'cancel' || txStatus === 'deny') {
          try {
            store.cancelQrisTransaction(String(body.order_id));
          } catch {
            // Ignore if already settled/cancelled
          }
        }
        sendJson(res, 200, { ok: true, received: txStatus });
        return;
      }

      // Public portal lookup for Wali Santri (/bayar.html)
      if (pathname === '/api/portal/santri' && method === 'GET') {
        sendJson(res, 200, store.lookupSantriByNis(query.nis));
        return;
      }

      sendJson(res, 404, { error: 'Endpoint API tidak ditemukan.' });
    } catch (err) {
      if (err instanceof AppError) {
        sendJson(res, err.statusCode, { error: err.message });
        return;
      }
      console.error('[API Error]', err);
      sendJson(res, 500, { error: 'Terjadi kesalahan internal server.' });
    }
  });
}

module.exports = {
  createServer
};
