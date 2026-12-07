// End-to-end API check. Start the backend first, then from backend/:  npm test   (or BASE=http://localhost:4000 npm test)
import '../src/config/env.js'; // use the same admin login as the backend
const BASE = process.env.BASE || 'http://localhost:4000';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  ✗ FAIL:', m)); if (c) console.log('  ✓', m); };
async function api(method, url, { body, token, raw, headers } = {}) {
  const r = await fetch(BASE + url, { method, headers: { ...(raw ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: raw || (body ? JSON.stringify(body) : undefined) });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
const email = `t${Date.now()}@example.com`;
const ADMIN = { email: process.env.ADMIN_EMAIL || 'admin@celebgeng.com', password: process.env.ADMIN_PASSWORD || 'ChangeMe123!' };

console.log('Public');
let r = await api('GET', '/api/products'); ok(r.status === 200 && r.data.length >= 1, 'lists products');
const prod = r.data[0];
r = await api('GET', `/api/products/${prod.slug}`); ok(r.data.variants?.length > 0, 'product detail has variants');
r = await api('GET', '/api/collections'); ok(r.data.length >= 1, 'lists collections');
r = await api('GET', '/api/products?collection=headwear'); ok(r.data.length >= 1 && r.data.every((p) => p.collections.some((c) => c.slug === 'headwear')), 'filters by collection');

console.log('Auth');
r = await api('POST', '/api/auth/register', { body: { name: 'Test User', email, password: 'short' } }); ok(r.status === 400, 'rejects weak password');
r = await api('POST', '/api/auth/register', { body: { name: 'Test User', email, password: 'Password123' } }); ok(r.status === 200 && r.data.token, 'registers');
const tok = r.data.token;
r = await api('POST', '/api/auth/register', { body: { name: 'Test User', email, password: 'Password123' } }); ok(r.status === 400, 'rejects duplicate email');
r = await api('POST', '/api/auth/login', { body: { email, password: 'wrong-pass' } }); ok(r.status === 401, 'rejects bad login');
r = await api('GET', '/api/auth/me', { token: tok }); ok(r.data.user?.email === email, 'me works');
r = await api('GET', '/api/auth/me'); ok(r.status === 401, 'me requires auth');
r = await api('GET', '/api/admin/stats', { token: tok }); ok(r.status === 403, 'customer cannot access admin');
r = await api('POST', '/api/auth/forgot', { body: { email } }); ok(r.status === 200 && r.data.devLink, 'forgot password issues link (dev)');
const resetTok = new URL(r.data.devLink).searchParams.get('token');
r = await api('POST', '/api/auth/reset', { body: { token: resetTok, password: 'NewPassword456' } }); ok(r.status === 200, 'reset password');
r = await api('POST', '/api/auth/reset', { body: { token: resetTok, password: 'AnotherPass789' } }); ok(r.status === 400, 'reset token is single-use');
r = await api('POST', '/api/auth/login', { body: { email, password: 'NewPassword456' } }); ok(r.status === 200, 'logs in with new password');
const ctok = r.data.token;

console.log('Orders');
// Fresh stores have no usable payment method until the owner adds one — switch on bank transfer for these tests.
const setup = await api('POST', '/api/auth/login', { body: ADMIN });
r = await api('PUT', '/api/admin/settings', { token: setup.data.token, body: { payments: { bank: { enabled: true, account_number: '0123456789', bank_name: 'GTBank', account_name: 'Celeb Geng' } } } });
ok(r.status === 200 && r.data.payments.bank.enabled, 'admin switches on bank transfer');
r = await api('PUT', '/api/admin/settings', { token: setup.data.token, body: { payments: { bank: { account_number: '12345' } } } }); ok(r.status === 400, 'rejects an account number that is not 10 digits');
const variant = prod.variants[0];
const ship = { name: 'Test User', phone: '08000000000', address: '1 Test St', city: 'Ikeja', state: 'Lagos' };
r = await api('POST', '/api/orders', { token: ctok, body: { items: [{ variantId: variant.id, qty: 999 }], shipping: ship, paymentMethod: 'bank' } }); ok(r.status === 400, 'rejects over-stock quantity');
r = await api('POST', '/api/orders', { token: ctok, body: { items: [{ variantId: variant.id, qty: 2 }], shipping: ship, paymentMethod: 'bank' } });
ok(r.status === 200 && r.data.order.total === prod.price * 2 + 2500, `creates order, server-priced (total ${r.data.order?.total})`);
const order = r.data.order;
r = await api('GET', `/api/products/${prod.slug}`); ok(r.data.variants.find((v) => v.id === variant.id).stock === variant.stock - 2, 'stock decremented');
r = await api('POST', '/api/orders', { token: ctok, body: { items: [{ variantId: variant.id, qty: 1 }], shipping: { ...ship, state: 'Kano' }, paymentMethod: 'bank' } }); ok(r.data.order?.delivery_fee === 4500, 'delivery zone by state (Kano → other states)');
const order2 = r.data.order;
r = await api('POST', '/api/orders', { token: ctok, body: { items: [{ variantId: variant.id, qty: 1 }], shipping: ship, paymentMethod: 'opay' } }); ok(r.status === 400, 'OPay refused when its keys are not set');
r = await api('POST', '/api/orders', { token: ctok, body: { items: [{ variantId: variant.id, qty: 1 }], shipping: ship, paymentMethod: 'palmpay_transfer' } }); ok(r.status === 400, 'retired payment methods (PalmPay/Kuda transfer) are refused');
r = await api('POST', '/api/payments/opay/callback', { body: { payload: { reference: `${order.number}-FAKE`, status: 'SUCCESS' } } });
r = await api('GET', `/api/orders/${order.number}`, { token: ctok }); ok(r.data.payment_status === 'unpaid', 'forged OPay callback does not mark an order paid');
r = await api('GET', '/api/orders', { token: ctok }); ok(r.data.length === 2 && r.data[0].items.length, 'order history');
const other = await api('POST', '/api/auth/register', { body: { name: 'Other', email: `o${email}`, password: 'Password123' } });
r = await api('GET', `/api/orders/${order.number}`, { token: other.data.token }); ok(r.status === 404, "can't view someone else's order");

console.log('Receipts');
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const PDF = Buffer.from('%PDF-1.4\n% test receipt\n%%EOF');
r = await api('POST', `/api/orders/${order.number}/receipts`, { token: ctok, raw: PNG });
ok(r.status === 200 && r.data.receipts?.length === 1 && r.data.events.some((e) => /receipt uploaded/i.test(e.note)), 'customer uploads a receipt screenshot');
const receiptId = r.data.receipts?.[0]?.id;
r = await api('POST', `/api/orders/${order.number}/receipts`, { token: ctok, raw: PDF }); ok(r.status === 200 && r.data.receipts.length === 2, 'PDF receipts are accepted too');
r = await api('POST', `/api/orders/${order.number}/receipts`, { token: ctok, raw: Buffer.from('<html><script>alert(1)</script></html>') }); ok(r.status === 400, 'non-image/PDF files are rejected');
r = await api('POST', `/api/orders/${order.number}/receipts`, { token: other.data.token, raw: PNG }); ok(r.status === 404, "can't upload a receipt to someone else's order");
let rf = await fetch(`${BASE}/api/orders/${order.number}/receipts/${receiptId}`, { headers: { Authorization: `Bearer ${ctok}` } });
ok(rf.status === 200 && rf.headers.get('content-type') === 'image/png' && (await rf.arrayBuffer()).byteLength === PNG.length, 'customer can view their receipt');
rf = await fetch(`${BASE}/api/orders/${order.number}/receipts/${receiptId}`, { headers: { Authorization: `Bearer ${other.data.token}` } }); ok(rf.status === 404, "others can't view the receipt");
rf = await fetch(`${BASE}/api/orders/${order.number}/receipts/${receiptId}`); ok(rf.status === 401, 'receipts are not public');
rf = await fetch(`${BASE}/api/orders/${order.number}/receipts/${receiptId}`, { headers: { Authorization: `Bearer ${setup.data.token}` } }); ok(rf.status === 200, 'admin can view the receipt');
r = await api('GET', '/api/admin/stats', { token: setup.data.token }); ok(r.data.receiptsToCheck?.some((x) => x.number === order.number), 'dashboard lists the order under receipts to check');
r = await api('GET', '/api/admin/orders?receipts=1', { token: setup.data.token }); ok(r.data.length && r.data.every((x) => x.receipt_count > 0) && r.data.some((x) => x.number === order.number), 'admin can filter orders with receipts to check');

console.log('Admin');
r = await api('POST', '/api/auth/login', { body: ADMIN }); ok(r.status === 200 && r.data.user.role === 'admin', 'admin login');
const atok = r.data.token;
r = await api('PUT', `/api/admin/orders/${order.number}`, { token: atok, body: { payment_status: 'paid' } }); ok(r.data.payment_status === 'paid' && r.data.status === 'confirmed', 'mark paid → auto-confirmed');
for (const s of ['processing', 'shipped']) r = await api('PUT', `/api/admin/orders/${order.number}`, { token: atok, body: { status: s, courier: 'GIG', tracking_number: 'GIG123', note: `now ${s}` } });
ok(r.data.status === 'shipped' && r.data.events.length >= 5 && r.data.tracking_number === 'GIG123', 'status timeline + tracking');
r = await api('GET', `/api/orders/${order.number}`, { token: ctok }); ok(r.data.status === 'shipped', 'customer sees updated status');
r = await api('PUT', `/api/admin/orders/${order2.number}`, { token: atok, body: { status: 'cancelled' } });
r = await api('GET', `/api/products/${prod.slug}`); ok(r.data.variants.find((v) => v.id === variant.id).stock === variant.stock - 2, 'cancel restores stock');
r = await api('PUT', `/api/admin/orders/${order2.number}`, { token: atok, body: { status: 'processing' } }); ok(r.status === 400, 'cancelled order cannot reopen');

r = await api('POST', '/api/admin/products', { token: atok, body: { name: 'Test Hoodie', price: 30000, description: 'x', images: [], collections: [1], variants: [{ size: 'M', color_name: 'Black', color_hex: '#000000', stock: 5 }, { size: 'L', color_name: 'Black', color_hex: '#000000', stock: 0 }] } });
ok(r.status === 200 && r.data.variants.length === 2 && r.data.slug === 'test-hoodie', 'admin creates product with variants');
const pid = r.data.id;
r = await api('PUT', `/api/admin/products/${pid}`, { token: atok, body: { ...r.data, price: 32000, variants: [{ size: 'M', color_name: 'Black', color_hex: '#000000', stock: 9 }] } }); ok(r.data.price === 32000 && r.data.variants.length === 1 && r.data.variants[0].stock === 9, 'admin edits price/stock, removes variant');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');
r = await api('POST', '/api/admin/upload', { token: atok, raw: png, headers: { 'Content-Type': 'application/octet-stream' } }); ok(r.status === 200 && r.data.url?.startsWith('/uploads/'), 'image upload');
const up = await fetch(BASE + r.data.url); ok(up.status === 200 && up.headers.get('content-type') === 'image/png', 'uploaded image is served');
r = await api('POST', '/api/admin/upload', { token: atok, raw: Buffer.from('<script>alert(1)</script>............'), headers: { 'Content-Type': 'application/octet-stream' } }); ok(r.status === 400, 'upload rejects non-images');
r = await api('POST', '/api/admin/collections', { token: atok, body: { name: 'Test Drop', description: 'd' } }); ok(r.status === 200 && r.data.slug === 'test-drop', 'admin creates collection');
r = await api('DELETE', `/api/admin/products/${pid}`, { token: atok }); ok(r.data.deleted, 'admin deletes unordered product');
r = await api('DELETE', `/api/admin/products/${prod.id}`, { token: atok }); ok(r.data.archived, 'ordered product is archived, not deleted');
await api('PUT', `/api/admin/products/${prod.id}`, { token: atok, body: { ...prod, active: true, variants: prod.variants, collections: prod.collections.map((c) => c.id) } });

console.log('Reviews');
r = await api('POST', `/api/products/${prod.id}/reviews`, { token: ctok, body: { rating: 5, title: 'Fire', body: 'Quality is crazy, fits oversized perfectly.' } }); ok(r.status === 200, 'customer submits review');
r = await api('GET', `/api/products/${prod.slug}`); ok(r.data.reviews.length === 0, 'review hidden until approved');
r = await api('GET', '/api/admin/reviews', { token: atok }); const rv = r.data[0]; ok(rv.verified === 1, 'review flagged as verified purchase');
await api('PUT', `/api/admin/reviews/${rv.id}`, { token: atok, body: { status: 'approved' } });
r = await api('GET', `/api/products/${prod.slug}`); ok(r.data.reviews.length === 1 && r.data.rating === 5, 'approved review shows with rating');

console.log('Settings');
r = await api('PUT', '/api/admin/settings', { token: atok, body: { payments: { bank: { account_number: '0123456789', bank_name: 'GTBank', account_name: 'Celeb Geng' } }, delivery: { free_over: 50000, zones: [{ name: 'Lagos', states: ['Lagos'], fee: 2000, eta: '1-2 days' }, { name: 'Rest', states: ['*'], fee: 5000, eta: '3-5 days' }] }, social: { instagram: 'https://instagram.com/celebgeng' } } });
ok(r.data.payments.bank.account_number === '0123456789' && r.data.delivery.zones[0].fee === 2000, 'admin updates payment + delivery');
r = await api('GET', '/api/settings'); ok(r.data.social.instagram.includes('instagram') && r.data.payments.bank.bank_name === 'GTBank', 'public settings reflect changes');
r = await api('PUT', '/api/admin/settings', { token: atok, body: { payments: Object.fromEntries(['opay', 'bank', 'cod'].map((k) => [k, { enabled: false }])) } }); ok(r.status === 400, 'cannot disable every payment method');
r = await api('GET', '/api/admin/stats', { token: atok }); ok(r.data.orders >= 2 && r.data.days.length === 7, 'dashboard stats');
r = await api('GET', '/api/admin/customers', { token: atok }); ok(r.data.some((c) => c.email === email && c.orders === 2), 'customers list with order counts');

r = await api('POST', `/api/orders/${order.number}/receipts`, { token: ctok, raw: PNG }); ok(r.status === 400, 'no more receipts once the order is paid');
r = await api('GET', '/api/admin/stats', { token: atok }); ok(!r.data.receiptsToCheck.some((x) => x.number === order.number), 'paid order leaves the receipts-to-check list');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
