import { all, get, run, getSettings, TRANSFER_METHODS } from '../database/db.js';
import { GATEWAYS } from '../services/gateways.js';
import { route, bad, HttpError, requireAuth, rateLimit, clientIp, str, int, isEmail } from '../utils/helpers.js';
import { hydrate } from '../services/catalog.js';

route('GET', '/api/settings', async () => {
  const s = await getSettings();
  // Never expose anything secret. Account details are only shown for methods that are switched on.
  for (const [k, m] of Object.entries(s.payments)) if (!m.enabled) s.payments[k] = { enabled: false };
  // A method only appears at checkout if it can actually be used.
  for (const [k, g] of Object.entries(GATEWAYS)) if (s.payments[k].enabled) s.payments[k].available = g.configured();
  for (const k of Object.keys(TRANSFER_METHODS)) if (s.payments[k].enabled) s.payments[k].available = !!s.payments[k].account_number;
  if (s.payments.cod.enabled) s.payments.cod.available = true;
  return s;
});

route('GET', '/api/collections', async () => {
  const rows = await all(`SELECT c.*, (SELECT COUNT(*) FROM product_collections pc JOIN products p ON p.id = pc.product_id AND p.active = 1 WHERE pc.collection_id = c.id) AS product_count
                    FROM collections c WHERE c.active = 1 ORDER BY c.sort, c.id`);
  return rows;
});

route('GET', '/api/products', async ({ query }) => {
  const where = ['p.active = 1']; const args = [];
  if (query.collection) { where.push('p.id IN (SELECT pc.product_id FROM product_collections pc JOIN collections c ON c.id = pc.collection_id WHERE c.slug = ?)'); args.push(query.collection); }
  if (query.q) { where.push('(p.name LIKE ? OR p.description LIKE ?)'); args.push(`%${query.q}%`, `%${query.q}%`); }
  if (query.featured === '1') where.push('p.featured = 1');
  const order = { price_asc: 'p.price ASC', price_desc: 'p.price DESC', newest: 'p.id DESC' }[query.sort] || 'p.featured DESC, p.id DESC';
  const limit = Math.min(int(query.limit, 60), 100);
  return await hydrate(await all(`SELECT p.* FROM products p WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${limit}`, ...args));
});

route('GET', '/api/products/:slug', async ({ params }) => {
  const row = await get('SELECT * FROM products WHERE slug = ? AND active = 1', params.slug);
  if (!row) throw new HttpError(404, 'Product not found');
  const [product] = await hydrate([row]);
  product.reviews = await all("SELECT id, name, rating, title, body, verified, created_at FROM reviews WHERE product_id = ? AND status = 'approved' ORDER BY id DESC", row.id);
  const ids = product.collections.map((c) => c.id);
  product.related = ids.length
    ? await hydrate(await all(`SELECT DISTINCT p.* FROM products p JOIN product_collections pc ON pc.product_id = p.id WHERE p.active = 1 AND p.id != ? AND pc.collection_id IN (${ids.map(() => '?').join(',')}) LIMIT 4`, row.id, ...ids))
    : [];
  return product;
});

// approved reviews across the store, for the homepage
route('GET', '/api/reviews', async () =>
  await all(`SELECT r.id, r.name, r.rating, r.title, r.body, r.verified, r.created_at, p.name AS product_name, p.slug AS product_slug
       FROM reviews r JOIN products p ON p.id = r.product_id WHERE r.status = 'approved' AND p.active = 1 ORDER BY r.rating DESC, r.id DESC LIMIT 9`));

route('POST', '/api/products/:id/reviews', requireAuth, async ({ params, body, user }) => {
  const pid = int(params.id);
  if (!await get('SELECT id FROM products WHERE id = ? AND active = 1', pid)) throw new HttpError(404, 'Product not found');
  const rating = int(body.rating);
  if (rating < 1 || rating > 5) throw bad('Choose a rating from 1 to 5');
  const text = str(body.body, 1500);
  if (text.length < 5) throw bad('Please write a short review');
  if (await get('SELECT id FROM reviews WHERE product_id = ? AND user_id = ?', pid, user.id)) throw bad('You have already reviewed this product');
  const verified = await get(`SELECT 1 x FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.user_id = ? AND oi.product_id = ? AND o.status != 'cancelled'`, user.id, pid) ? 1 : 0;
  await run('INSERT INTO reviews (product_id, user_id, name, rating, title, body, verified) VALUES (?,?,?,?,?,?,?)', pid, user.id, user.name.split(' ')[0], rating, str(body.title, 100), text, verified);
  return { ok: true, message: 'Thanks! Your review will appear once it has been approved.' };
});

route('POST', '/api/contact', async ({ req, body }) => {
  rateLimit(`contact:${clientIp(req)}`, 5, 3600_000);
  const email = str(body.email, 200).toLowerCase();
  if (!isEmail(email)) throw bad('Enter a valid email');
  const message = str(body.message, 3000);
  if (message.length < 5) throw bad('Please write a message');
  await run('INSERT INTO messages (name, email, message) VALUES (?,?,?)', str(body.name, 100), email, message);
  return { ok: true };
});
