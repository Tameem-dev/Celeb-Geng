import './config/env.js'; // must stay first: loads .env before other modules read it
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, UPLOAD_DIR, REMOTE, initDb, getFile } from './database/db.js';
import { match, attachUser, HttpError, readRaw } from './utils/helpers.js';
import './routes/public.js';
import './routes/auth.js';
import './routes/orders.js';
import './routes/admin.js';
import { seed } from './database/seed.js';

const PORT = Number(process.env.PORT) || 4000;
const DIST = process.env.CLIENT_DIST || path.resolve(ROOT, '../frontend/dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const RAW_BODY = new Set(['/api/admin/upload']);
const isRawBody = (p) => RAW_BODY.has(p) || /^\/api\/orders\/[^/]+\/receipts$/.test(p); // file uploads

function send(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}
function serveFile(req, res, file, cache) {
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}
// Small in-memory cache for photos stored in the database, so popular images don't hit it on every view.
const fileCache = new Map(); let cacheBytes = 0; const CACHE_MAX = 40 * 1024 * 1024;
async function cachedFile(name) {
  if (fileCache.has(name)) { const f = fileCache.get(name); fileCache.delete(name); fileCache.set(name, f); return f; }
  const f = await getFile(name);
  if (!f || f.private) return null;
  if (f.size < 5 * 1024 * 1024) {
    fileCache.set(name, f); cacheBytes += f.size;
    for (const [k, v] of fileCache) { if (cacheBytes <= CACHE_MAX) break; fileCache.delete(k); cacheBytes -= v.size; }
  }
  return f;
}
function safeJoin(root, rel) {
  const p = path.normalize(path.join(root, decodeURIComponent(rel)));
  return p.startsWith(root + path.sep) || p === root ? p : null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const pathname = url.pathname;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  try {
    if (process.env.CORS_ORIGIN) {
      res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN);
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    }

    if (pathname.startsWith('/api/')) {
      const m = match(req.method, pathname);
      if (!m) throw new HttpError(404, 'Not found');
      const ctx = { req, res, params: m.params, query: Object.fromEntries(url.searchParams), body: {}, user: null };
      await attachUser(ctx);
      if (!['GET', 'HEAD', 'DELETE'].includes(req.method) && !isRawBody(pathname)) {
        const raw = await readRaw(req);
        if (raw.length) { try { ctx.body = JSON.parse(raw.toString()); } catch { throw new HttpError(400, 'Invalid JSON'); } }
      }
      let out;
      for (const fn of m.fns) { const r = await fn(ctx); if (fn === m.fns[m.fns.length - 1]) out = r; }
      if (res.headersSent) return; // the route streamed a file itself (e.g. a receipt)
      return send(res, 200, out ?? { ok: true });
    }

    if (pathname.startsWith('/uploads/')) {
      const name = decodeURIComponent(pathname.slice(9));
      const dbFile = /^[\w.-]+$/.test(name) ? await cachedFile(name) : null;
      if (dbFile) {
        // File names are unique per upload, so browsers may cache them for a long time.
        res.writeHead(200, { 'Content-Type': dbFile.mime, 'Content-Length': dbFile.size, 'Cache-Control': 'public, max-age=31536000, immutable' });
        return res.end(req.method === 'HEAD' ? undefined : dbFile.data);
      }
      const f = !REMOTE && safeJoin(UPLOAD_DIR, pathname.slice(9)); // photos saved on disk by older versions
      if (f && fs.existsSync(f) && fs.statSync(f).isFile()) return serveFile(req, res, f, 'public, max-age=2592000');
      res.writeHead(404); return res.end();
    }

    // built React app (production): static files, SPA fallback
    if (fs.existsSync(DIST)) {
      const f = safeJoin(DIST, pathname === '/' ? 'index.html' : pathname.slice(1));
      if (f && fs.existsSync(f) && fs.statSync(f).isFile()) return serveFile(req, res, f, pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
      return serveFile(req, res, path.join(DIST, 'index.html'), 'no-cache');
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Client not built. Run `npm run build` in /frontend, or use the Vite dev server.');
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: e.message, ...(e.extra || {}) });
    console.error(e);
    send(res, 500, { error: 'Something went wrong. Please try again.' });
  }
});
try {
  await initDb();
  await seed();
} catch (e) {
  console.error(`\n  ✗ Could not start: ${e.message}`);
  if (REMOTE) console.error('    Check TURSO_DATABASE_URL and TURSO_AUTH_TOKEN (see README → Free hosting).');
  process.exit(1);
}
server.listen(PORT, () => console.log(`  Celeb Geng API listening on http://localhost:${PORT} (database: ${REMOTE ? 'Turso' : 'local file'})`));
