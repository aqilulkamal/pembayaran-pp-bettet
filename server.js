'use strict';

const path = require('node:path');
const { openDatabase, seedDemoData } = require('./src/db');
const { createStore } = require('./src/store');
const { createServer } = require('./src/app');

const PORT = Number(process.env.PORT || 3000);
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'pesantren-bettet.db');

const db = openDatabase(DB_PATH);
seedDemoData(db);

const store = createStore(db);
const server = createServer(store, {
  publicDir: path.join(__dirname, 'public')
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Aplikasi Pembayaran Pondok Pesantren Bettet berjalan di http://localhost:${PORT}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);