import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { all, get, run, tx, getSettings, PAYMENT_METHODS, TRANSFER_METHODS, RECEIPT_DIR, isTransferOrder } from '../database/db.js';
import { route, bad, HttpError, requireAuth, requireAdmin, rateLimit, readRaw, str, int, sendMail, APP_URL } from '../utils/helpers.js';
import { orderDetail, addEvent, markPaid, orderByNumber } from '../services/orders.js';
import { GATEWAYS, isGateway, orderNumberFromRef } from '../services/gateways.js';

export function deliveryFor(settings, state, subtotal) {
  const zones = settings.delivery.zones || [];
  const s = String(state).trim().toLowerCase();
  const zone = zones.find((z) => z.states.some((x) => x.trim().toLowerCase() === s)) || zones.find((z) => z.states.includes('*')) || zones[0];
  if (!zone) return { name: 'Standard', fee: 0, eta: '' };
  const free = settings.delivery.free_over > 0 && subtotal >= settings.delivery.free_over;
  return { name: zone.name, fee: free ? 0 : zone.fee, eta: zone.eta };
}

// Start (or restart) an online checkout (OPay / Moniepoint) for an order and remember the reference we used.
async function startCheckout(order, user) {
  const itemCount = get('SELECT COALESCE(SUM(qty), 0) AS n FROM order_items WHERE order_id = ?', order.id).n;
  const { url, reference } = await GATEWAYS[order.payment_method].createCheckout({ order, user, appUrl: APP_URL(), itemCount });
  run('UPDATE orders SET payment_ref = ? WHERE id = ?', reference, order.id);
  return url;
}

const PLACED_NOTE = {
  opay: 'Order placed – awaiting OPay payment',
  bank: 'Order placed – awaiting bank transfer and receipt',
  cod: 'Order placed – pay on delivery',
};

route('POST', '/api/orders', requireAuth, async ({ body, user }) => {
  const settings = getSettings();
  const method = str(body.paymentMethod, 20);
  if (!PAYMENT_METHODS.includes(method) || !settings.payments[method]?.enabled) throw bad('Choose an available payment method');
  if (isGateway(method) && !GATEWAYS[method].configured()) throw bad(`${GATEWAYS[method].name} payment is not available right now. Please choose another payment method.`);
  if (TRANSFER_METHODS[method] && !settings.payments[method].account_number) throw bad('This payment method is not available right now. Please choose another.');
  const sh = body.shipping || {};
  const ship = { name: str(sh.name, 100), phone: str(sh.phone, 30), address: str(sh.address, 300), city: str(sh.city, 100), state: str(sh.state, 60) };
  if (Object.values(ship).some((v) => !v)) throw bad('Please complete all delivery details');
  const lines = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
  if (!lines.length) throw bad('Your cart is empty');

  const order = tx(() => {
    let subtotal = 0; const items = [];
    for (const l of lines) {
      const qty = int(l.qty);
      if (qty < 1 || qty > 20) throw bad('Invalid quantity');
      const v = get(`SELECT v.*, p.name, p.price, p.images, p.active FROM variants v JOIN products p ON p.id = v.product_id WHERE v.id = ?`, int(l.variantId));
      if (!v || !v.active) throw bad('An item in your cart is no longer available');
      const ok = run('UPDATE variants SET stock = stock - ? WHERE id = ? AND stock >= ?', qty, v.id, qty);
      if (!ok.changes) throw bad(`Sorry, only ${Math.max(0, v.stock)} left of ${v.name} (${v.size}, ${v.color_name})`);
      let image = ''; try { image = JSON.parse(v.images)[0] || ''; } catch { /* none */ }
      items.push({ product_id: v.product_id, variant_id: v.id, name: v.name, image, size: v.size, color: v.color_name, price: v.price, qty });
      subtotal += v.price * qty;
    }
    const d = deliveryFor(settings, ship.state, subtotal);
    let number;
    do { number = 'CG-' + crypto.randomBytes(4).toString('hex').toUpperCase(); } while (orderByNumber(number));
    const { id } = run(
      `INSERT INTO orders (number, user_id, payment_method, subtotal, delivery_fee, total, ship_name, ship_phone, ship_address, ship_city, ship_state, delivery_zone, note)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      number, user.id, method, subtotal, d.fee, subtotal + d.fee, ship.name, ship.phone, ship.address, ship.city, ship.state, d.name, str(body.note, 500));
    for (const it of items) run('INSERT INTO order_items (order_id, product_id, variant_id, name, image, size, color, price, qty) VALUES (?,?,?,?,?,?,?,?,?)', id, it.product_id, it.variant_id, it.name, it.image, it.size, it.color, it.price, it.qty);
    addEvent(id, 'pending', PLACED_NOTE[method]);
    return get('SELECT * FROM orders WHERE id = ?', id);
  });

  const out = { order: orderDetail(order) };
  if (isGateway(method)) {
    try { out.paymentUrl = await startCheckout(order, user); }
    catch (e) { out.paymentError = e.message; } // order still exists; customer can retry from the order page
  }
  sendMail({ to: user.email, subject: `Order ${order.number} received`, text: `Hi ${user.name.split(' ')[0]},\n\nThanks for your order ${order.number}. Total: ₦${order.total.toLocaleString('en-NG')}.\nTrack it any time: ${APP_URL()}/account/orders/${order.number}\n\n— Celeb Geng` });
  return out;
});

route('GET', '/api/orders', requireAuth, ({ user }) =>
  all('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC', user.id).map(orderDetail));

route('GET', '/api/orders/:number', requireAuth, ({ params, user }) => {
  const o = orderByNumber(params.number);
  if (!o || (o.user_id !== user.id && user.role !== 'admin')) throw new HttpError(404, 'Order not found');
  return orderDetail(o);
});

route('POST', '/api/orders/:number/pay', requireAuth, async ({ params, user }) => {
  const o = orderByNumber(params.number);
  if (!o || o.user_id !== user.id) throw new HttpError(404, 'Order not found');
  if (!isGateway(o.payment_method) || o.payment_status === 'paid' || o.status === 'cancelled') throw bad('This order cannot be paid online');
  return { paymentUrl: await startCheckout(o, user) };
});

/* ---------- Online payments (OPay, Moniepoint): confirm ---------- */

// Asks the provider for the real status and marks the order paid only when it confirms the full amount.
// `reference` defaults to the latest attempt; webhooks pass the attempt they are about, so a customer who
// abandoned one attempt, retried, and then completed the first one is still credited.
async function confirmPayment(order, reference = order.payment_ref) {
  if (!reference || order.payment_status === 'paid' || order.status === 'cancelled' || !isGateway(order.payment_method)) return order;
  if (orderNumberFromRef(reference) !== order.number) return order;
  const g = GATEWAYS[order.payment_method];
  const s = await g.checkStatus(reference, order.total);
  if (s.paid) markPaid(order, s.providerRef ? `${reference} · ${g.name} ${s.providerRef}` : reference);
  else if (!s.amountMatches && ['SUCCESS', 'PAID', 'OVERPAID'].includes(s.status)) console.error(`[${order.payment_method}] amount mismatch on ${order.number} (${reference}) — not marked paid`);
  return get('SELECT * FROM orders WHERE id = ?', order.id);
}

// Customer comes back from the provider's page → the order page calls this to confirm.
route('POST', '/api/payments/verify', requireAuth, async ({ body, user }) => {
  const o = get('SELECT * FROM orders WHERE number = ? AND user_id = ?', str(body.order, 30), user.id);
  if (!o) throw new HttpError(404, 'Order not found');
  if (!isGateway(o.payment_method)) return orderDetail(o);
  return orderDetail(await confirmPayment(o));
});

// Provider server-to-server notifications:
//   OPay       → https://YOUR-DOMAIN/api/payments/opay/callback        (body.payload.reference)
//   Moniepoint → https://YOUR-DOMAIN/api/payments/moniepoint/callback  (body.eventData.paymentReference)
// We never trust their contents: we only take the reference, find the order, and ask the provider ourselves.
route('POST', '/api/payments/:provider/callback', async ({ params, body }) => {
  const provider = params.provider;
  if (!isGateway(provider)) throw new HttpError(404, 'Not found');
  const reference = str(body?.payload?.reference || body?.eventData?.paymentReference || body?.reference || body?.paymentReference, 100);
  const number = orderNumberFromRef(reference);
  const o = number && get('SELECT * FROM orders WHERE number = ? AND payment_method = ?', number, provider);
  if (o) await confirmPayment(o, reference).catch((e) => console.error(`[${provider} callback]`, e.message));
  return { ok: true }; // always 200 so the provider stops retrying
});

// Admin: re-check an online payment by hand (e.g. if the provider's notification never arrived).
route('POST', '/api/admin/orders/:number/payment-check', requireAdmin, async ({ params }) => {
  const o = orderByNumber(params.number);
  if (!o) throw new HttpError(404, 'Order not found');
  if (!isGateway(o.payment_method) || !o.payment_ref) throw bad('This order has no online payment to check');
  return orderDetail(await confirmPayment(o));
});

/* ---------- Bank transfer receipts ---------- */
// The customer uploads a screenshot/PDF of their transfer; the owner checks it and marks the order paid.
// Receipts are private: stored outside the public uploads folder and only served to that customer and the admin.
const RECEIPT_TYPES = [
  { ext: 'jpg', mime: 'image/jpeg', ok: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'png', mime: 'image/png', ok: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: 'webp', mime: 'image/webp', ok: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
  { ext: 'pdf', mime: 'application/pdf', ok: (b) => b.subarray(0, 5).toString() === '%PDF-' },
];
const MAX_RECEIPTS = 5;

route('POST', '/api/orders/:number/receipts', requireAuth, async ({ req, params, user }) => {
  const o = orderByNumber(params.number);
  if (!o || o.user_id !== user.id) throw new HttpError(404, 'Order not found');
  if (!isTransferOrder(o.payment_method)) throw bad('Receipts are only needed for bank transfer orders');
  if (o.payment_status === 'paid') throw bad('This order is already paid — no receipt needed');
  if (o.status === 'cancelled') throw bad('This order was cancelled');
  if (get('SELECT COUNT(*) n FROM receipts WHERE order_id = ?', o.id).n >= MAX_RECEIPTS) throw bad(`You can upload up to ${MAX_RECEIPTS} receipts per order. Contact us if you need help.`);
  rateLimit(`receipt:${user.id}`, 20, 3600_000);
  const buf = await readRaw(req, 8_000_000);
  const kind = buf.length > 12 && RECEIPT_TYPES.find((t) => t.ok(buf));
  if (!kind) throw bad('Upload a photo or screenshot (JPG, PNG, WEBP) or a PDF of your receipt');
  const file = `${o.number}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}.${kind.ext}`;
  fs.writeFileSync(path.join(RECEIPT_DIR, file), buf);
  run('INSERT INTO receipts (order_id, file, mime, size) VALUES (?,?,?,?)', o.id, file, kind.mime, buf.length);
  addEvent(o.id, o.status, 'Payment receipt uploaded – we will confirm shortly');
  const store = getSettings().store;
  if (store.email) sendMail({ to: store.email, subject: `Receipt uploaded for ${o.number}`, text: `${o.ship_name} uploaded a payment receipt for order ${o.number} (₦${o.total.toLocaleString('en-NG')}).\nCheck it and mark the order paid: ${APP_URL()}/admin/orders/${o.number}` });
  return orderDetail(get('SELECT * FROM orders WHERE id = ?', o.id));
});

// Streams a receipt file to the order's customer or the admin.
route('GET', '/api/orders/:number/receipts/:id', requireAuth, ({ params, user, res }) => {
  const o = orderByNumber(params.number);
  if (!o || (o.user_id !== user.id && user.role !== 'admin')) throw new HttpError(404, 'Receipt not found');
  const r = get('SELECT * FROM receipts WHERE id = ? AND order_id = ?', int(params.id), o.id);
  const f = r && path.join(RECEIPT_DIR, path.basename(r.file));
  if (!f || !fs.existsSync(f)) throw new HttpError(404, 'Receipt not found');
  res.writeHead(200, { 'Content-Type': r.mime, 'Content-Length': r.size, 'Cache-Control': 'private, no-store', 'Content-Disposition': `inline; filename="${r.file}"`, 'X-Content-Type-Options': 'nosniff' });
  res.end(fs.readFileSync(f));
});
