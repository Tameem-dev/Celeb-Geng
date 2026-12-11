import crypto from 'node:crypto';
import { all, get, run, tx, getSettings, saveSettingsSection, putFile, PAYMENT_METHODS, TRANSFER_METHODS } from '../database/db.js';
import { route, bad, HttpError, requireAdmin, readRaw, str, int, slugify, APP_URL } from '../utils/helpers.js';
import { hydrate } from '../services/catalog.js';
import { STATUSES, PAYMENT_STATUSES, orderDetail, setStatus, markPaid, addEvent, restock } from '../services/orders.js';
import { GATEWAYS } from '../services/gateways.js';

const A = requireAdmin;
const uniqueSlug = async (table, base, exceptId = 0) => {
  let slug = slugify(base), n = 2;
  while (await get(`SELECT id FROM ${table} WHERE slug = ? AND id != ?`, slug, exceptId)) slug = `${slugify(base)}-${n++}`;
  return slug;
};

/* ---------- dashboard ---------- */
route('GET', '/api/admin/stats', A, async () => {
  const one = (sql, ...a) => get(sql, ...a);
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    const r = await one("SELECT COALESCE(SUM(total),0) revenue, COUNT(*) orders FROM orders WHERE date(created_at) = ? AND status != 'cancelled'", d);
    days.push({ date: d, revenue: r.revenue, orders: r.orders });
  }
  return {
    revenue: (await one("SELECT COALESCE(SUM(total),0) v FROM orders WHERE payment_status = 'paid'")).v,
    orders: (await one('SELECT COUNT(*) v FROM orders')).v,
    pending: (await one("SELECT COUNT(*) v FROM orders WHERE status IN ('pending','confirmed','processing')")).v,
    customers: (await one("SELECT COUNT(*) v FROM users WHERE role = 'customer'")).v,
    products: (await one('SELECT COUNT(*) v FROM products WHERE active = 1')).v,
    pendingReviews: (await one("SELECT COUNT(*) v FROM reviews WHERE status = 'pending'")).v,
    // Unpaid, not cancelled, with a receipt uploaded: the owner needs to check these.
    receiptsToCheck: await all("SELECT o.number, o.total, o.ship_name, MAX(r.created_at) uploaded FROM orders o JOIN receipts r ON r.order_id = o.id WHERE o.payment_status = 'unpaid' AND o.status != 'cancelled' GROUP BY o.id ORDER BY uploaded DESC LIMIT 20"),
    days,
    lowStock: await all(`SELECT v.id, v.size, v.color_name, v.stock, p.id product_id, p.name FROM variants v JOIN products p ON p.id = v.product_id WHERE p.active = 1 AND v.stock <= 3 ORDER BY v.stock, p.name LIMIT 8`),
    recent: await all('SELECT o.number, o.total, o.status, o.payment_status, o.created_at, o.ship_name FROM orders o ORDER BY o.id DESC LIMIT 6'),
    top: await all(`SELECT oi.name, SUM(oi.qty) sold FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.status != 'cancelled' GROUP BY oi.name ORDER BY sold DESC LIMIT 5`),
  };
});

/* ---------- uploads (raw binary body; type checked by magic bytes) ---------- */
const MAGIC = [
  { ext: 'jpg', ok: (b) => b[0] === 0xff && b[1] === 0xd8 },
  { ext: 'png', ok: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: 'gif', ok: (b) => b.subarray(0, 3).toString() === 'GIF' },
  { ext: 'webp', ok: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
];
route('POST', '/api/admin/upload', A, async ({ req }) => {
  let buf;
  try { buf = await readRaw(req, 5_000_000); }
  catch (e) { if (e.status === 413) throw new HttpError(413, 'That image is too big (max 5 MB).'); throw e; }
  const kind = MAGIC.find((m) => buf.length > 12 && m.ok(buf));
  if (!kind) throw bad('Only JPG, PNG, WEBP or GIF images are allowed');
  const name = `${Date.now().toString(36)}-${crypto.randomBytes(5).toString('hex')}.${kind.ext}`;
  await putFile(name, { jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' }[kind.ext], buf);
  return { url: `/uploads/${name}` };
});

/* ---------- products ---------- */
route('GET', '/api/admin/products', A, async () => await hydrate(await all('SELECT * FROM products ORDER BY id DESC')));
route('GET', '/api/admin/products/:id', A, async ({ params }) => {
  const [p] = await hydrate(await all('SELECT * FROM products WHERE id = ?', int(params.id)));
  if (!p) throw new HttpError(404, 'Product not found');
  return p;
});

async function saveProduct(id, b) {
  const name = str(b.name, 150);
  if (name.length < 2) throw bad('Product name is required');
  const price = int(b.price);
  if (price < 0 || !Number.isFinite(price)) throw bad('Enter a valid price');
  const compare = b.compare_at ? int(b.compare_at) : null;
  const images = (Array.isArray(b.images) ? b.images : []).map((x) => str(x, 300)).filter(Boolean).slice(0, 10);
  const variants = (Array.isArray(b.variants) ? b.variants : []).map((v) => ({
    size: str(v.size, 20), color_name: str(v.color_name, 40), color_hex: /^#[0-9a-f]{6}$/i.test(v.color_hex) ? v.color_hex : '#000000', stock: Math.max(0, int(v.stock)),
  })).filter((v) => v.size && v.color_name);
  if (!variants.length) throw bad('Add at least one size and colour');
  return await tx(async () => {
    const vals = [name, str(b.description, 5000), price, compare, JSON.stringify(images), str(b.tag, 30), b.featured ? 1 : 0, b.active === false ? 0 : 1];
    if (!id) {
      id = (await run('INSERT INTO products (name, slug, description, price, compare_at, images, tag, featured, active) VALUES (?,?,?,?,?,?,?,?,?)', name, await uniqueSlug('products', name), ...vals.slice(1))).id;
    } else {
      if (!await get('SELECT id FROM products WHERE id = ?', id)) throw new HttpError(404, 'Product not found');
      await run('UPDATE products SET name=?, description=?, price=?, compare_at=?, images=?, tag=?, featured=?, active=? WHERE id=?', ...vals, id);
    }
    // sync variants by (size,colour) so ids stay stable for carts and orders
    const keep = new Set();
    for (const v of variants) {
      const k = `${v.size}|${v.color_name}`;
      if (keep.has(k)) continue; keep.add(k);
      await run(`INSERT INTO variants (product_id, size, color_name, color_hex, stock) VALUES (?,?,?,?,?)
           ON CONFLICT(product_id, size, color_name) DO UPDATE SET color_hex = excluded.color_hex, stock = excluded.stock`, id, v.size, v.color_name, v.color_hex, v.stock);
    }
    for (const old of await all('SELECT id, size, color_name FROM variants WHERE product_id = ?', id)) {
      if (!keep.has(`${old.size}|${old.color_name}`)) await run('DELETE FROM variants WHERE id = ?', old.id);
    }
    await run('DELETE FROM product_collections WHERE product_id = ?', id);
    for (const cid of new Set((Array.isArray(b.collections) ? b.collections : []).map((x) => int(x)))) {
      if (await get('SELECT id FROM collections WHERE id = ?', cid)) await run('INSERT INTO product_collections VALUES (?,?)', id, cid);
    }
    return id;
  });
}
route('POST', '/api/admin/products', A, async ({ body }) => (await hydrate(await all('SELECT * FROM products WHERE id = ?', await saveProduct(0, body))))[0]);
route('PUT', '/api/admin/products/:id', A, async ({ params, body }) => (await hydrate(await all('SELECT * FROM products WHERE id = ?', await saveProduct(int(params.id), body))))[0]);
route('DELETE', '/api/admin/products/:id', A, async ({ params }) => {
  const id = int(params.id);
  if (await get('SELECT 1 x FROM order_items WHERE product_id = ?', id)) {
    await run('UPDATE products SET active = 0 WHERE id = ?', id);
    return { archived: true, message: 'This product has past orders, so it was hidden from the store instead of deleted.' };
  }
  // related rows are removed explicitly (works the same on the local file and on Turso)
  await tx(async () => {
    for (const t of ['variants', 'product_collections', 'reviews']) await run(`DELETE FROM ${t} WHERE product_id = ?`, id);
    await run('DELETE FROM products WHERE id = ?', id);
  });
  return { deleted: true };
});

/* ---------- collections ---------- */
route('GET', '/api/admin/collections', A, async () =>
  await all('SELECT c.*, (SELECT COUNT(*) FROM product_collections pc WHERE pc.collection_id = c.id) product_count FROM collections c ORDER BY c.sort, c.id'));
async function saveCollection(id, b) {
  const name = str(b.name, 100);
  if (name.length < 2) throw bad('Collection name is required');
  const v = [name, str(b.description, 1000), str(b.image, 300), int(b.sort), b.active === false ? 0 : 1];
  if (!id) id = (await run('INSERT INTO collections (name, slug, description, image, sort, active) VALUES (?,?,?,?,?,?)', name, await uniqueSlug('collections', name), ...v.slice(1))).id;
  else await run('UPDATE collections SET name=?, description=?, image=?, sort=?, active=? WHERE id=?', ...v, id);
  return await get('SELECT * FROM collections WHERE id = ?', id);
}
route('POST', '/api/admin/collections', A, async ({ body }) => await saveCollection(0, body));
route('PUT', '/api/admin/collections/:id', A, async ({ params, body }) => await saveCollection(int(params.id), body));
route('DELETE', '/api/admin/collections/:id', A, async ({ params }) => {
  const id = int(params.id);
  await tx(async () => {
    await run('DELETE FROM product_collections WHERE collection_id = ?', id);
    await run('DELETE FROM collections WHERE id = ?', id);
  });
  return { deleted: true };
});

/* ---------- orders ---------- */
route('GET', '/api/admin/orders', A, async ({ query }) => {
  const where = []; const args = [];
  if (STATUSES.includes(query.status)) { where.push('o.status = ?'); args.push(query.status); }
  if (query.q) { where.push('(o.number LIKE ? OR o.ship_name LIKE ? OR u.email LIKE ?)'); args.push(`%${query.q}%`, `%${query.q}%`, `%${query.q}%`); }
  if (query.receipts === '1') where.push("o.payment_status = 'unpaid' AND o.status != 'cancelled' AND EXISTS (SELECT 1 FROM receipts r WHERE r.order_id = o.id)");
  return await all(`SELECT o.*, u.email, (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) item_count, (SELECT COUNT(*) FROM receipts WHERE order_id = o.id) receipt_count
              FROM orders o JOIN users u ON u.id = o.user_id ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY o.id DESC LIMIT 300`, ...args);
});
route('GET', '/api/admin/orders/:number', A, async ({ params }) => {
  const o = await get('SELECT o.*, u.email, u.name customer_name FROM orders o JOIN users u ON u.id = o.user_id WHERE o.number = ?', params.number);
  if (!o) throw new HttpError(404, 'Order not found');
  return await orderDetail(o);
});
route('PUT', '/api/admin/orders/:number', A, async ({ params, body }) => {
  const o = await get('SELECT * FROM orders WHERE number = ?', params.number);
  if (!o) throw new HttpError(404, 'Order not found');
  await tx(async () => {
    if (body.courier !== undefined || body.tracking_number !== undefined) {
      await run('UPDATE orders SET courier = ?, tracking_number = ? WHERE id = ?', str(body.courier ?? o.courier, 80), str(body.tracking_number ?? o.tracking_number, 80), o.id);
    }
    if (body.payment_status) {
      if (!PAYMENT_STATUSES.includes(body.payment_status)) throw bad('Unknown payment status');
      if (body.payment_status === 'paid') await markPaid(await get('SELECT * FROM orders WHERE id = ?', o.id));
      else if (body.payment_status !== o.payment_status) { await run('UPDATE orders SET payment_status = ? WHERE id = ?', body.payment_status, o.id); await addEvent(o.id, o.status, `Payment marked ${body.payment_status}`); }
    }
    if (body.status) await setStatus(await get('SELECT * FROM orders WHERE id = ?', o.id), body.status, str(body.note, 300));
  });
  return await orderDetail(await get('SELECT * FROM orders WHERE id = ?', o.id));
});

/* ---------- customers ---------- */
route('GET', '/api/admin/customers', A, async ({ query }) => {
  const q = query.q ? `%${query.q}%` : '%';
  return await all(`SELECT u.id, u.name, u.email, u.phone, u.disabled, u.created_at, COUNT(o.id) orders, COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total END), 0) spent
              FROM users u LEFT JOIN orders o ON o.user_id = u.id WHERE u.role = 'customer' AND (u.name LIKE ? OR u.email LIKE ?) GROUP BY u.id ORDER BY u.id DESC LIMIT 300`, q, q);
});
route('GET', '/api/admin/customers/:id', A, async ({ params }) => {
  const u = await get('SELECT id, name, email, phone, disabled, created_at FROM users WHERE id = ? AND role = ?', int(params.id), 'customer');
  if (!u) throw new HttpError(404, 'Customer not found');
  return { ...u, orders: await all('SELECT number, total, status, payment_status, created_at FROM orders WHERE user_id = ? ORDER BY id DESC', u.id) };
});
route('PUT', '/api/admin/customers/:id', A, async ({ params, body }) => {
  await run("UPDATE users SET disabled = ? WHERE id = ? AND role = 'customer'", body.disabled ? 1 : 0, int(params.id));
  return { ok: true };
});

/* ---------- reviews ---------- */
route('GET', '/api/admin/reviews', A, async ({ query }) =>
  await all(`SELECT r.*, p.name product_name FROM reviews r JOIN products p ON p.id = r.product_id ${query.status ? 'WHERE r.status = ?' : ''} ORDER BY r.status = 'pending' DESC, r.id DESC LIMIT 300`, ...(query.status ? [query.status] : [])));
route('PUT', '/api/admin/reviews/:id', A, async ({ params, body }) => {
  if (!['approved', 'pending'].includes(body.status)) throw bad('Invalid status');
  await run('UPDATE reviews SET status = ? WHERE id = ?', body.status, int(params.id));
  return { ok: true };
});
route('DELETE', '/api/admin/reviews/:id', A, async ({ params }) => { await run('DELETE FROM reviews WHERE id = ?', int(params.id)); return { ok: true }; });

/* ---------- settings (store info, social, payment, delivery) ---------- */
// Tells the admin page which online providers have their keys set, and the webhook URL to paste into each dashboard.
const withGatewayInfo = (s) => ({ ...s, gateways: Object.fromEntries(Object.entries(GATEWAYS).map(([k, g]) => [k,
  { name: g.name, configured: g.configured(), mode: g.mode(), envKeys: g.envKeys, callbackUrl: `${APP_URL()}/api/payments/${k}/callback` }])) });
route('GET', '/api/admin/settings', A, async () => withGatewayInfo(await getSettings()));
route('PUT', '/api/admin/settings', A, async ({ body }) => {
  const cur = await getSettings();
  if (body.store) await saveSettingsSection('store', Object.fromEntries(Object.keys(cur.store).map((k) => [k, str(body.store[k], 300)])));
  if (body.social) await saveSettingsSection('social', Object.fromEntries(Object.keys(cur.social).map((k) => [k, str(body.social[k], 300)])));
  if (body.payments) {
    const p = body.payments; const out = {};
    for (const k of PAYMENT_METHODS) {
      out[k] = { ...cur.payments[k] };
      for (const f of Object.keys(cur.payments[k])) if (p[k] && p[k][f] !== undefined) out[k][f] = f === 'enabled' ? !!p[k][f] : str(p[k][f], 500);
    }
    if (!PAYMENT_METHODS.some((k) => out[k].enabled)) throw bad('Keep at least one payment method enabled');
    for (const [k, name] of Object.entries(TRANSFER_METHODS)) {
      out[k].account_number = out[k].account_number.replace(/\s+/g, '');
      if (out[k].enabled && out[k].account_number && !/^\d{10}$/.test(out[k].account_number)) throw bad(`The ${name} account number must be 10 digits`);
    }
    await saveSettingsSection('payments', out);
  }
  if (body.delivery) {
    const zones = (Array.isArray(body.delivery.zones) ? body.delivery.zones : []).map((z) => ({
      name: str(z.name, 60), fee: Math.max(0, int(z.fee)), eta: str(z.eta, 60),
      states: (Array.isArray(z.states) ? z.states : String(z.states || '').split(',')).map((s) => str(s, 40)).filter(Boolean),
    })).filter((z) => z.name && z.states.length);
    if (!zones.length) throw bad('Add at least one delivery zone');
    await saveSettingsSection('delivery', { free_over: Math.max(0, int(body.delivery.free_over)), zones });
  }
  return withGatewayInfo(await getSettings());
});

route('GET', '/api/admin/messages', A, async () => await all('SELECT * FROM messages ORDER BY id DESC LIMIT 200'));
route('DELETE', '/api/admin/messages/:id', A, async ({ params }) => { await run('DELETE FROM messages WHERE id = ?', int(params.id)); return { ok: true }; });
