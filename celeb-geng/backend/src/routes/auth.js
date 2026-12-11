import crypto from 'node:crypto';
import { get, run, tx } from '../database/db.js';
import { route, bad, HttpError, requireAuth, rateLimit, clientIp, str, isEmail, hashPassword, verifyPassword, makeToken, sha256, sendMail, APP_URL } from '../utils/helpers.js';

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, created_at: u.created_at });
const checkPw = (pw) => { if (typeof pw !== 'string' || pw.length < 8) throw bad('Password must be at least 8 characters'); if (pw.length > 200) throw bad('Password is too long'); };

route('POST', '/api/auth/register', async ({ req, body }) => {
  rateLimit(`reg:${clientIp(req)}`, 10, 3600_000);
  const name = str(body.name, 100); const email = str(body.email, 200).toLowerCase();
  if (name.length < 2) throw bad('Enter your name');
  if (!isEmail(email)) throw bad('Enter a valid email');
  checkPw(body.password);
  if (await get('SELECT id FROM users WHERE email = ?', email)) throw bad('An account with this email already exists');
  const { id } = await run('INSERT INTO users (name, email, phone, password_hash) VALUES (?,?,?,?)', name, email, str(body.phone, 30), hashPassword(body.password));
  return { token: makeToken(id), user: publicUser(await get('SELECT * FROM users WHERE id = ?', id)) };
});

route('POST', '/api/auth/login', async ({ req, body }) => {
  const email = str(body.email, 200).toLowerCase();
  rateLimit(`login:${clientIp(req)}:${email}`, 8, 15 * 60_000);
  const u = await get('SELECT * FROM users WHERE email = ?', email);
  if (!u || !verifyPassword(String(body.password || ''), u.password_hash)) throw new HttpError(401, 'Incorrect email or password');
  if (u.disabled) throw new HttpError(403, 'This account has been disabled. Please contact support.');
  return { token: makeToken(u.id), user: publicUser(u) };
});

route('GET', '/api/auth/me', requireAuth, async ({ user }) => ({ user: publicUser(user) }));

route('PUT', '/api/auth/me', requireAuth, async ({ user, body }) => {
  const name = str(body.name, 100);
  if (name.length < 2) throw bad('Enter your name');
  await run('UPDATE users SET name = ?, phone = ? WHERE id = ?', name, str(body.phone, 30), user.id);
  return { user: publicUser(await get('SELECT * FROM users WHERE id = ?', user.id)) };
});

route('PUT', '/api/auth/password', requireAuth, async ({ user, body }) => {
  const u = await get('SELECT * FROM users WHERE id = ?', user.id);
  if (!verifyPassword(String(body.current || ''), u.password_hash)) throw bad('Current password is incorrect');
  checkPw(body.password);
  await run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(body.password), user.id);
  return { ok: true };
});

route('POST', '/api/auth/forgot', async ({ req, body }) => {
  rateLimit(`forgot:${clientIp(req)}`, 5, 3600_000);
  const email = str(body.email, 200).toLowerCase();
  const out = { ok: true, message: 'If an account exists for that email, a reset link is on its way.' };
  const u = await get('SELECT * FROM users WHERE email = ? AND disabled = 0', email);
  if (!u) return out;
  const token = crypto.randomBytes(32).toString('hex');
  await tx(async () => {
    await run('DELETE FROM reset_tokens WHERE user_id = ?', u.id);
    await run('INSERT INTO reset_tokens (token_hash, user_id, expires_at) VALUES (?,?,?)', sha256(token), u.id, Date.now() + 3600_000);
  });
  const link = `${APP_URL()}/reset-password?token=${token}`;
  await sendMail({ to: u.email, subject: 'Reset your Celeb Geng password', text: `Hi ${u.name.split(' ')[0]},\n\nUse this link to choose a new password (valid for 1 hour):\n${link}\n\nIf you did not ask for this, you can ignore this email.` });
  if (process.env.NODE_ENV !== 'production' && !process.env.RESEND_API_KEY) out.devLink = link; // dev convenience only
  return out;
});

route('POST', '/api/auth/reset', async ({ req, body }) => {
  rateLimit(`reset:${clientIp(req)}`, 10, 3600_000);
  checkPw(body.password);
  const row = await get('SELECT * FROM reset_tokens WHERE token_hash = ?', sha256(String(body.token || '')));
  if (!row || row.expires_at < Date.now()) throw bad('This reset link is invalid or has expired');
  await tx(async () => {
    await run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(body.password), row.user_id);
    await run('DELETE FROM reset_tokens WHERE user_id = ?', row.user_id);
  });
  return { ok: true };
});
