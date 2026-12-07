import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, DATA_DIR, get } from '../database/db.js';

export class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}
export const bad = (m, extra) => new HttpError(400, m, extra);

/* ---------- router ---------- */
const routes = [];
export function route(method, pattern, ...fns) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:([a-z]+)/gi, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  routes.push({ method, re, keys, fns });
}
export function match(method, pathname) {
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = r.re.exec(pathname);
    if (m) {
      const params = {};
      r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
      return { fns: r.fns, params };
    }
  }
  return null;
}

/* ---------- request helpers ---------- */
export async function readRaw(req, limit = 1_000_000) {
  const chunks = []; let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new HttpError(413, 'Request too large');
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
export function clientIp(req) {
  if (process.env.TRUST_PROXY === '1') return String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress;
  return req.socket.remoteAddress;
}
const hits = new Map();
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) throw new HttpError(429, 'Too many attempts. Please try again later.');
  arr.push(now); hits.set(key, arr);
}
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some((t) => now - t < 3600_000)) hits.delete(k); }, 600_000).unref();

/* ---------- passwords & tokens ---------- */
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  return `${salt.toString('hex')}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
}
export function verifyPassword(pw, stored) {
  const [s, h] = String(stored).split(':');
  if (!s || !h) return false;
  const a = crypto.scryptSync(pw, Buffer.from(s, 'hex'), 64);
  const b = Buffer.from(h, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function loadSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const f = path.join(DATA_DIR, '.secret');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(f, 'utf8');
}
const SECRET = loadSecret();
const b64 = (b) => Buffer.from(b).toString('base64url');
const sign = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');
export function makeToken(uid, days = 30) {
  const body = b64(JSON.stringify({ uid, exp: Date.now() + days * 864e5 }));
  return `${body}.${sign(body)}`;
}
export function readToken(tok) {
  const [body, sig] = String(tok || '').split('.');
  if (!body || !sig) return null;
  const expect = sign(body);
  if (sig.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.exp > Date.now() ? p : null; } catch { return null; }
}
export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

/* ---------- guards ---------- */
export function attachUser(ctx) {
  const h = ctx.req.headers.authorization || '';
  const p = h.startsWith('Bearer ') ? readToken(h.slice(7)) : null;
  if (p) {
    const u = get('SELECT id, name, email, phone, role, disabled, created_at FROM users WHERE id = ?', p.uid);
    if (u && !u.disabled) ctx.user = u;
  }
}
export const requireAuth = (ctx) => { if (!ctx.user) throw new HttpError(401, 'Please log in to continue'); };
export const requireAdmin = (ctx) => { requireAuth(ctx); if (ctx.user.role !== 'admin') throw new HttpError(403, 'Admins only'); };

/* ---------- validation ---------- */
export const str = (v, max = 500) => String(v ?? '').trim().slice(0, max);
export const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
export const int = (v, d = 0) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? n : d; };
export const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-') || 'item';

/* ---------- mail (Resend HTTP API, or console in dev) ---------- */
export async function sendMail({ to, subject, text }) {
  if (!process.env.RESEND_API_KEY) { console.log(`\n[mail:dev] To: ${to}\nSubject: ${subject}\n${text}\n`); return; }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM || 'Celeb Geng <onboarding@resend.dev>', to, subject, text }),
    });
    if (!r.ok) console.error('[mail] failed', r.status, await r.text());
  } catch (e) { console.error('[mail] error', e.message); }
}
export const APP_URL = () => (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, '');
export { ROOT };
