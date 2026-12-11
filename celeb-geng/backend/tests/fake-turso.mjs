// A stand-in for Turso's HTTP API (POST /v2/pipeline), backed by a local SQLite file. Used only by tests, so the
// Turso code path can be tested without an account. It follows Turso's published protocol:
//  - Bearer token required; typed values ({type:'integer', value:'1'}, {type:'blob', base64}, ...)
//  - each stream (connection) is identified by a "baton" that changes on every request; a request without a
//    baton opens a new connection; {type:'close'} ends it
//  - statement errors come back as {type:'error', error:{message}} inside an HTTP 200 response
//
// Usage: node tests/fake-turso.mjs <port> <db-file> <token>
import http from 'node:http';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const [port = '8089', file = '/tmp/fake-turso.db', TOKEN = 'test-token'] = process.argv.slice(2);
const streams = new Map(); // baton -> { db, timer }
const stats = { requests: 0, streamsOpened: 0, maxBodyBytes: 0 };

const decode = (v) => {
  switch (v.type) {
    case 'null': return null;
    case 'integer': { const n = BigInt(v.value); return n >= BigInt(Number.MIN_SAFE_INTEGER) && n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : n; }
    case 'float': return Number(v.value);
    case 'text': return v.value;
    case 'blob': return Buffer.from(v.base64, 'base64');
    default: throw new Error('bad value type ' + v.type);
  }
};
const encode = (v) => {
  if (v === null || v === undefined) return { type: 'null' };
  if (typeof v === 'bigint') return { type: 'integer', value: v.toString() };
  if (typeof v === 'number') return Number.isInteger(v) ? { type: 'integer', value: String(v) } : { type: 'float', value: v };
  if (v instanceof Uint8Array) return { type: 'blob', base64: Buffer.from(v).toString('base64') };
  return { type: 'text', value: String(v) };
};

function openDb() {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout = 3000; PRAGMA journal_mode = WAL;');
  stats.streamsOpened++;
  return db;
}

function execute(db, stmt) {
  const s = db.prepare(stmt.sql);
  const args = (stmt.args || []).map(decode);
  const cols = s.columns();
  if (cols.length) {
    s.setReturnArrays?.(true);
    const rows = s.all(...args);
    const arr = rows.map((r) => (Array.isArray(r) ? r : cols.map((c) => r[c.name])));
    return { cols: cols.map((c) => ({ name: c.name, decltype: c.type })), rows: arr.map((r) => r.map(encode)), affected_row_count: 0, last_insert_rowid: null };
  }
  const r = s.run(...args);
  return { cols: [], rows: [], affected_row_count: Number(r.changes), last_insert_rowid: String(r.lastInsertRowid) };
}

http.createServer(async (req, res) => {
  const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
  if (req.url === '/__stats') return send(200, stats);
  if (req.method !== 'POST' || req.url !== '/v2/pipeline') return send(404, { message: 'not found' });
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(401, { message: 'Unauthorized' });
  let raw = ''; for await (const c of req) raw += c;
  stats.requests++; stats.maxBodyBytes = Math.max(stats.maxBodyBytes, raw.length);
  const body = JSON.parse(raw);
  let entry;
  if (body.baton) {
    entry = streams.get(body.baton);
    if (!entry) return send(400, { message: 'Stream not found (baton expired)' });
    streams.delete(body.baton); clearTimeout(entry.timer);
  } else entry = { db: openDb() };
  const results = []; let closed = false;
  for (const r of body.requests) {
    if (r.type === 'close') { entry.db.close(); closed = true; results.push({ type: 'ok', response: { type: 'close' } }); continue; }
    if (r.type !== 'execute') { results.push({ type: 'error', error: { message: 'unsupported request ' + r.type } }); continue; }
    try { results.push({ type: 'ok', response: { type: 'execute', result: execute(entry.db, r.stmt) } }); }
    catch (e) { results.push({ type: 'error', error: { message: e.message, code: 'SQLITE_ERROR' } }); }
  }
  let baton = null;
  if (!closed) {
    baton = crypto.randomBytes(12).toString('hex');
    // Turso drops idle streams after ~10 s (an open transaction is rolled back)
    entry.timer = setTimeout(() => { try { entry.db.close(); } catch { /* */ } streams.delete(baton); }, 10_000);
    streams.set(baton, entry);
  }
  send(200, { baton, base_url: null, results });
}).listen(Number(port), () => console.log(`fake turso on ${port}`));
