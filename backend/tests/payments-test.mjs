// Online payment test: OPay, end to end, with NO real accounts needed.
// It starts a fake OPay server that enforces OPay's real authentication rules (public key +
// HMAC-SHA512 signature), starts its own backend on a throw-away
// database pointed at that fake server, and walks through real payment flows including forged notifications.
//
// Run from backend/:   npm run test:payments      (no need to start the backend first)
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEYS = { OPAY_MERCHANT_ID: '256600000000001', OPAY_PUBLIC_KEY: 'OPAYPUB-test', OPAY_SECRET_KEY: 'OPAYPRV-test' };

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  ✗ FAIL:', m)); if (c) console.log('  ✓', m); };

/* ---------------- fake OPay ---------------- */
const mock = { payments: new Map(), badAuth: 0 };
const readBody = (req) => new Promise((res) => { let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => res(d)); });
const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
const fakeServer = http.createServer(async (req, res) => {
  const raw = await readBody(req);
  const url = new URL(req.url, 'http://x');
  const body = raw ? JSON.parse(raw) : {};
  // OPay
  if (url.pathname.startsWith('/api/v1/international/')) {
    if (req.headers.merchantid !== KEYS.OPAY_MERCHANT_ID) { mock.badAuth++; return json(res, 200, { code: '02001', message: 'bad merchant' }); }
    if (url.pathname.endsWith('/cashier/create')) {
      if (req.headers.authorization !== `Bearer ${KEYS.OPAY_PUBLIC_KEY}`) { mock.badAuth++; return json(res, 200, { code: '02002', message: 'bad key' }); }
      if (!Number.isInteger(body.amount?.total) || body.amount.currency !== 'NGN' || !body.returnUrl || !body.callbackUrl) return json(res, 200, { code: '02000', message: 'bad request' });
      mock.payments.set(body.reference, { provider: 'opay', status: 'INITIAL', total: body.amount.total, created: body });
      return json(res, 200, { code: '00000', message: 'SUCCESSFUL', data: { reference: body.reference, orderNo: `OP${Date.now()}`, cashierUrl: `https://sandboxcashier.opaycheckout.test/pay/${body.reference}`, status: 'INITIAL', amount: body.amount } });
    }
    if (url.pathname.endsWith('/cashier/status')) {
      const sig = crypto.createHmac('sha512', KEYS.OPAY_SECRET_KEY).update(raw).digest('hex');
      if (req.headers.authorization !== `Bearer ${sig}`) { mock.badAuth++; return json(res, 200, { code: '02003', message: 'bad signature' }); }
      const p = mock.payments.get(body.reference);
      if (!p) return json(res, 200, { code: '02004', message: 'order not found' });
      return json(res, 200, { code: '00000', message: 'SUCCESSFUL', data: { reference: body.reference, orderNo: 'OP-ORDER-1', status: p.status, amount: { total: p.paidTotal ?? p.total, currency: 'NGN' } } });
    }
  }
  json(res, 404, { message: 'mock: unknown path ' + url.pathname });
});
await new Promise((r) => fakeServer.listen(0, '127.0.0.1', r));
const FAKE = `http://127.0.0.1:${fakeServer.address().port}`;
const setPayment = (ref, status, paidTotal) => Object.assign(mock.payments.get(ref), { status, paidTotal });

/* ---------------- our backend, on a throw-away database ---------------- */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-pay-'));
const PORT = 4600 + Math.floor(Math.random() * 300);
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = { email: 'paytest-admin@example.com', password: 'PayTestAdmin123!' };
const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'src/server.js'], {
  cwd: BACKEND,
  env: { ...process.env, ...KEYS, PORT: String(PORT), DATA_DIR: path.join(tmp, 'data'), UPLOAD_DIR: path.join(tmp, 'uploads'), SEED_DEMO: 'true',
    ADMIN_EMAIL: ADMIN.email, ADMIN_PASSWORD: ADMIN.password, APP_URL: 'https://shop.example.com', NODE_ENV: 'development', TRUST_PROXY: '0',
    OPAY_BASE_URL: FAKE },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = ''; server.stdout.on('data', (d) => (log += d)); server.stderr.on('data', (d) => (log += d));
const finish = (code) => { server.kill(); fakeServer.close(); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(code); };
for (let i = 0; i < 50 && !log.includes('listening'); i++) await new Promise((r) => setTimeout(r, 100));
if (!log.includes('listening')) { console.log('Backend did not start:\n' + log); finish(1); }

async function api(method, url, { body, token } = {}) {
  const r = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}

try {
  console.log('Setup');
  const atok = (await api('POST', '/api/auth/login', { body: ADMIN })).data.token;
  let r = await api('GET', '/api/admin/settings', { token: atok });
  ok(r.data.gateways?.opay?.configured && !r.data.gateways.moniepoint, 'admin sees OPay as connected');
  ok(r.data.gateways.opay.callbackUrl === 'https://shop.example.com/api/payments/opay/callback', 'admin is shown the callback URL to paste into the OPay dashboard');
  r = await api('GET', '/api/settings');
  ok(r.data.payments.opay.available && r.data.payments.bank.available && !r.data.payments.moniepoint, 'checkout offers OPay and bank transfer only');
  ok(!JSON.stringify(r.data).includes(KEYS.OPAY_SECRET_KEY), 'no secret keys leak to the public settings');

  const reg = await api('POST', '/api/auth/register', { body: { name: 'Pay Tester', email: `pay${Date.now()}@example.com`, password: 'Password123' } });
  const ctok = reg.data.token;
  const prod = (await api('GET', '/api/products')).data[0];
  const variant = prod.variants.find((v) => v.stock > 10);
  const ship = { name: 'Pay Tester', phone: '08030000000', address: '1 Test St', city: 'Ikeja', state: 'Lagos' };
  const place = (paymentMethod, qty = 1) => api('POST', '/api/orders', { token: ctok, body: { items: [{ variantId: variant.id, qty }], shipping: ship, paymentMethod } });
  const status = async (n) => (await api('GET', `/api/orders/${n}`, { token: ctok })).data;
  const verify = (n) => api('POST', '/api/payments/verify', { token: ctok, body: { order: n } });

  console.log('OPay');
  r = await place('opay', 2);
  const A = r.data.order; const refA = (await status(A.number)).payment_ref;
  ok(r.data.paymentUrl?.includes('opaycheckout') && refA?.startsWith(A.number + '-'), 'order returns an OPay payment page to redirect to');
  ok(mock.payments.get(refA)?.total === A.total * 100, `amount sent to OPay in kobo (₦${A.total} → ${A.total * 100})`);
  ok(mock.payments.get(refA)?.created.returnUrl.startsWith(`https://shop.example.com/order/${A.number}/success`), 'OPay returns the customer to the order success page');
  r = await verify(A.number); ok(r.data.payment_status === 'unpaid', 'not paid before the customer pays');
  await api('POST', '/api/payments/opay/callback', { body: { type: 'transaction-status', payload: { reference: refA, status: 'SUCCESS', amount: String(A.total * 100) }, sha512: 'forged' } });
  ok((await status(A.number)).payment_status === 'unpaid', 'forged "SUCCESS" callback is ignored (OPay still says INITIAL)');
  setPayment(refA, 'SUCCESS', 100);
  r = await verify(A.number); ok(r.data.payment_status === 'unpaid', 'OPay SUCCESS for the wrong amount (₦1) is NOT accepted');
  setPayment(refA, 'SUCCESS', A.total * 100);
  r = await verify(A.number); ok(r.data.payment_status === 'paid' && r.data.status === 'confirmed', 'OPay SUCCESS for the full amount → paid + confirmed');
  ok((await status(A.number)).events.some((e) => /Payment received/.test(e.note)), 'timeline shows "Payment received"');

  r = await place('opay'); const B = r.data.order; const refB1 = (await status(B.number)).payment_ref;
  await new Promise((res) => setTimeout(res, 5));
  r = await api('POST', `/api/orders/${B.number}/pay`, { token: ctok }); const refB2 = (await status(B.number)).payment_ref;
  ok(r.data.paymentUrl && refB2 !== refB1, 'customer can retry an abandoned payment (new OPay reference)');
  setPayment(refB1, 'SUCCESS', B.total * 100);
  await api('POST', '/api/payments/opay/callback', { body: { payload: { reference: refB1 } } });
  ok((await status(B.number)).payment_status === 'paid', 'late payment on the FIRST attempt is still credited via callback');

  r = await place('opay'); const C = r.data.order;
  await api('POST', '/api/payments/opay/callback', { body: { payload: { reference: refA.replace(A.number, C.number) } } });
  ok((await status(C.number)).payment_status === 'unpaid', "another order's paid reference can't be reused to pay this one");
  await api('PUT', `/api/admin/orders/${C.number}`, { token: atok, body: { status: 'cancelled', note: 'test' } });
  const refC = (await status(C.number)).payment_ref; setPayment(refC, 'SUCCESS', C.total * 100);
  await api('POST', '/api/payments/opay/callback', { body: { payload: { reference: refC } } });
  ok((await status(C.number)).payment_status === 'unpaid', 'a cancelled order is not marked paid');
  r = await api('POST', `/api/orders/${C.number}/pay`, { token: ctok }); ok(r.status === 400, 'a cancelled order cannot be paid again');

  console.log('Security');
  ok(mock.badAuth === 0, 'every request to OPay had valid keys and signatures');
  r = await api('POST', '/api/payments/moniepoint/callback', { body: {} }); ok(r.status === 404, 'removed/unknown provider callback → 404');
  r = await place('moniepoint'); ok(r.status === 400, 'Moniepoint online is no longer accepted at checkout');
} catch (e) {
  fail++; console.log('  ✗ test crashed:', e); console.log(log.slice(-2000));
}

console.log(`\n${pass} passed, ${fail} failed`);
finish(fail ? 1 : 0);
