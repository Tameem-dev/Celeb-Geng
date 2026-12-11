import { all } from '../database/db.js';

const ph = (a) => a.map(() => '?').join(',') || 'NULL';

/** Attach variants, collections and rating summary to product rows. */
export async function hydrate(rows) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const variants = await all(`SELECT id, product_id, size, color_name, color_hex, stock FROM variants WHERE product_id IN (${ph(ids)}) ORDER BY id`, ...ids);
  const cols = await all(`SELECT pc.product_id, c.id, c.name, c.slug FROM product_collections pc JOIN collections c ON c.id = pc.collection_id WHERE pc.product_id IN (${ph(ids)})`, ...ids);
  const rates = await all(`SELECT product_id, COUNT(*) n, AVG(rating) avg FROM reviews WHERE status = 'approved' AND product_id IN (${ph(ids)}) GROUP BY product_id`, ...ids);
  return rows.map((r) => {
    const v = variants.filter((x) => x.product_id === r.id);
    const rate = rates.find((x) => x.product_id === r.id);
    const colors = []; const sizes = [];
    for (const x of v) {
      if (!colors.some((c) => c.name === x.color_name)) colors.push({ name: x.color_name, hex: x.color_hex });
      if (!sizes.includes(x.size)) sizes.push(x.size);
    }
    let images = [];
    try { images = JSON.parse(r.images); } catch { /* keep empty */ }
    return {
      ...r, images, featured: !!r.featured, active: !!r.active,
      variants: v, colors, sizes,
      stock: v.reduce((s, x) => s + x.stock, 0),
      collections: cols.filter((c) => c.product_id === r.id).map(({ id, name, slug }) => ({ id, name, slug })),
      rating: rate ? Math.round(rate.avg * 10) / 10 : 0,
      review_count: rate ? rate.n : 0,
    };
  });
}
