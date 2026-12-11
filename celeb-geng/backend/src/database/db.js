// Database access for the whole backend.
//
// Two modes, same code everywhere else:
//  - LOCAL (default, for your computer): a SQLite file in backend/data, using Node's built-in SQLite.
//  - TURSO (when TURSO_DATABASE_URL is set, e.g. on Render's free plan): a free hosted SQLite database, so
//    nothing is lost when the server restarts or sleeps. Product photos and payment receipts are stored in the
//    database too (table `files`), so there is no disk to lose.
//
// API (all async):  await all(sql, ...params)  await get(sql, ...params)  await run(sql, ...params) → { changes, id }
//                   await tx(async () => { ...same calls... })   — a transaction; everything inside uses it.
import { DatabaseSync } from 'node:sqlite';
import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTursoClient } from './turso.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const REMOTE = !!process.env.TURSO_DATABASE_URL;
// Local mode only. Always absolute: relative values (e.g. ./data) are taken from the backend folder.
export const DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || 'data');
// Older versions kept photos/receipts on disk; those files are still served if present (local mode).
export const UPLOAD_DIR = path.resolve(ROOT, process.env.UPLOAD_DIR || 'uploads');
export const RECEIPT_DIR = path.join(DATA_DIR, 'receipts');

const norm = (p) => p.map((v) => (v === undefined ? null : typeof v === 'boolean' ? +v : v));
const fixRow = (r) => { if (r) for (const k in r) if (r[k] instanceof Uint8Array && !Buffer.isBuffer(r[k])) r[k] = Buffer.from(r[k]); return r; };

/* ---------- drivers ---------- */
function localDriver() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(path.join(DATA_DIR, 'celebgeng.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const exec1 = (sql) => db.exec(sql);
  const conn = {
    all: async (sql, p) => db.prepare(sql).all(...norm(p)).map(fixRow),
    get: async (sql, p) => fixRow(db.prepare(sql).get(...norm(p))) ?? undefined,
    run: async (sql, p) => { const r = db.prepare(sql).run(...norm(p)); return { changes: Number(r.changes), id: Number(r.lastInsertRowid) }; },
  };
  return {
    ...conn,
    script: async (sql) => exec1(sql),
    // node:sqlite has one connection, so a transaction just brackets statements on it (writes are serialized below).
    begin: async () => { exec1('BEGIN IMMEDIATE'); return { ...conn, commit: async () => exec1('COMMIT'), rollback: async () => exec1('ROLLBACK') }; },
  };
}

function tursoDriver() {
  const client = createTursoClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
  const wrap = (exec) => ({
    all: async (sql, p) => (await exec(sql, norm(p))).rows,
    get: async (sql, p) => (await exec(sql, norm(p))).rows[0],
    run: async (sql, p) => { const r = await exec(sql, norm(p)); return { changes: r.changes, id: r.id }; },
  });
  return {
    ...wrap((sql, p) => client.execute(sql, p)),
    script: async (sql) => client.executeMany(splitSql(sql)),
    begin: async () => {
      const s = await client.openStream();
      try { await s.execute('BEGIN IMMEDIATE'); } catch (e) { await s.close(); throw e; }
      const c = wrap((sql, p) => s.execute(sql, p));
      return {
        ...c,
        commit: async () => { try { await s.execute('COMMIT'); } finally { await s.close(); } },
        rollback: async () => { try { await s.execute('ROLLBACK'); } catch { /* already rolled back */ } finally { await s.close(); } },
      };
    },
  };
}
const splitSql = (sql) => sql.split(/;\s*\n/).map((x) => x.trim().replace(/;$/, '')).filter(Boolean);

const driver = REMOTE ? tursoDriver() : localDriver();

/* ---------- query helpers ---------- */
// Writes go one at a time (a small shop never needs more), so a transaction never collides with another write.
let queue = Promise.resolve();
const serialized = (fn) => { const p = queue.then(fn, fn); queue = p.catch(() => {}); return p; };
const inTx = new AsyncLocalStorage();

export const all = (sql, ...p) => (inTx.getStore() || driver).all(sql, p);
export const get = (sql, ...p) => (inTx.getStore() || driver).get(sql, p);
export const run = (sql, ...p) => { const t = inTx.getStore(); return t ? t.run(sql, p) : serialized(() => driver.run(sql, p)); };
export function tx(fn) {
  if (inTx.getStore()) return fn(); // already inside one
  return serialized(async () => {
    const t = await driver.begin();
    try { const r = await inTx.run(t, fn); await t.commit(); return r; }
    catch (e) { await t.rollback(); throw e; }
  });
}

/* ---------- files (product photos + payment receipts) ---------- */
export async function putFile(name, mime, data, isPrivate = false) {
  await run('INSERT INTO files (name, mime, size, data, private) VALUES (?,?,?,?,?) ON CONFLICT(name) DO UPDATE SET mime = excluded.mime, size = excluded.size, data = excluded.data, private = excluded.private',
    name, mime, data.length, data, isPrivate ? 1 : 0);
}
export const getFile = (name) => get('SELECT name, mime, size, data, private FROM files WHERE name = ?', name);
export const deleteFile = (name) => run('DELETE FROM files WHERE name = ?', name);

/* ---------- schema ---------- */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, phone TEXT,
  password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'customer', disabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS reset_tokens (
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS collections (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, description TEXT DEFAULT '',
  image TEXT DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, description TEXT DEFAULT '',
  price INTEGER NOT NULL, compare_at INTEGER, images TEXT NOT NULL DEFAULT '[]', tag TEXT DEFAULT '',
  featured INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS product_collections (
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE, PRIMARY KEY (product_id, collection_id));
CREATE TABLE IF NOT EXISTS variants (
  id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  size TEXT NOT NULL, color_name TEXT NOT NULL, color_hex TEXT NOT NULL DEFAULT '#000000',
  stock INTEGER NOT NULL DEFAULT 0, UNIQUE (product_id, size, color_name));
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY, number TEXT NOT NULL UNIQUE, user_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'pending', payment_method TEXT NOT NULL, payment_status TEXT NOT NULL DEFAULT 'unpaid',
  payment_ref TEXT, subtotal INTEGER NOT NULL, delivery_fee INTEGER NOT NULL, total INTEGER NOT NULL,
  ship_name TEXT, ship_phone TEXT, ship_address TEXT, ship_city TEXT, ship_state TEXT, delivery_zone TEXT,
  note TEXT DEFAULT '', courier TEXT DEFAULT '', tracking_number TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER, variant_id INTEGER, name TEXT, image TEXT, size TEXT, color TEXT, price INTEGER NOT NULL, qty INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL, note TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, rating INTEGER NOT NULL,
  title TEXT DEFAULT '', body TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE (product_id, user_id));
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY, name TEXT, email TEXT, message TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS receipts (
  id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  file TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_variants_product ON variants(product_id);
CREATE TABLE IF NOT EXISTS files (
  name TEXT PRIMARY KEY, mime TEXT NOT NULL, size INTEGER NOT NULL, data BLOB NOT NULL,
  private INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

let secret = '';
/** Secret used to sign login tokens: JWT_SECRET if set, otherwise generated once and kept in the database. */
export const tokenSecret = () => secret;

/** Creates tables (safe to run every start) and loads the token secret. Call once before serving requests. */
export async function initDb() {
  await driver.script(SCHEMA);
  if (process.env.JWT_SECRET) { secret = process.env.JWT_SECRET; return; }
  let row = await get("SELECT value FROM meta WHERE key = 'token_secret'");
  if (!row && !REMOTE && fs.existsSync(path.join(DATA_DIR, '.secret'))) {
    // keep existing local logins working after upgrading
    await run("INSERT OR IGNORE INTO meta (key, value) VALUES ('token_secret', ?)", fs.readFileSync(path.join(DATA_DIR, '.secret'), 'utf8').trim());
    row = await get("SELECT value FROM meta WHERE key = 'token_secret'");
  }
  if (!row) {
    await run("INSERT OR IGNORE INTO meta (key, value) VALUES ('token_secret', ?)", crypto.randomBytes(48).toString('hex'));
    row = await get("SELECT value FROM meta WHERE key = 'token_secret'");
  }
  secret = row.value;
}


export const DEFAULT_SETTINGS = {
  store: { name: 'Celeb Geng', tagline: 'Fame · Loyalty · Respect', email: 'hello@celebgeng.com', phone: '', address: 'Lagos, Nigeria', hours: 'Mon – Sat, 9am – 6pm' },
  social: { instagram: '', tiktok: '', twitter: '', facebook: '', whatsapp: '', youtube: '' },
  payments: {
    // Automatic: the customer is sent to OPay's payment page and the order is marked paid by itself once OPay
    // confirms. Only shows at checkout when the OPAY_* keys are in backend/.env.
    opay: { enabled: true, label: 'Pay with OPay (OPay app, card, transfer, USSD)' },
    // Manual: the customer transfers to the owner's account, then uploads the receipt on their order page;
    // the owner checks it and presses "Mark as paid". Only shows once the account number is filled in.
    bank: { enabled: true, label: 'Bank transfer (upload your receipt)', bank_name: 'Moniepoint', account_name: 'Awad Ayomide', account_number: '8038046528', instructions: 'Transfer the exact total from any bank app (OPay, PalmPay, Kuda, Moniepoint…) and use your order number as the narration. Then upload your receipt on your order page — we confirm within a few hours.' },
    cod: { enabled: false, label: 'Pay on delivery', instructions: 'Pay in cash or by transfer when your order arrives.' },
  },
  delivery: {
    free_over: 0,
    zones: [
      { name: 'Lagos', states: ['Lagos'], fee: 2500, eta: '1 – 3 working days' },
      { name: 'Other states', states: ['*'], fee: 4500, eta: '3 – 7 working days' },
    ],
  },
};
export async function getSettings() {
  const out = structuredClone(DEFAULT_SETTINGS);
  for (const r of await all('SELECT key, value FROM settings')) {
    try {
      const v = JSON.parse(r.value);
      out[r.key] = Array.isArray(v) ? v : { ...out[r.key], ...v };
    } catch { /* ignore bad row */ }
  }
  // keep only payment methods this version knows (drops e.g. the old Paystack entry from earlier databases)
  out.payments = Object.fromEntries(Object.keys(DEFAULT_SETTINGS.payments).map((k) => [k, { ...DEFAULT_SETTINGS.payments[k], ...(out.payments[k] || {}) }]));
  return out;
}

export const PAYMENT_METHODS = Object.keys(DEFAULT_SETTINGS.payments);
// Methods where the customer transfers to the owner's own account (shown with account details, receipt uploaded,
// confirmed by hand). Older orders may still carry retired methods such as opay_transfer.
export const TRANSFER_METHODS = { bank: 'bank' };
export const isTransferOrder = (method) => method === 'bank' || /_transfer$/.test(method);
export function saveSettingsSection(key, value) {
  return run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value));
}
