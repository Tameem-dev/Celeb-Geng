import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { get, run, putFile, ROOT } from './db.js';
import { hashPassword } from '../utils/helpers.js';

export async function seed() {
  if (!await get("SELECT id FROM users WHERE role = 'admin'")) {
    const email = (process.env.ADMIN_EMAIL || 'admin@celebgeng.com').toLowerCase();
    let pw = process.env.ADMIN_PASSWORD;
    if (!pw) {
      pw = process.env.NODE_ENV === 'production' ? crypto.randomBytes(9).toString('base64url') : 'ChangeMe123!';
      console.log(`\n  ⚠  No ADMIN_PASSWORD set. Admin login → ${email} / ${pw}\n     Change it after first login (Account → Security).\n`);
    }
    await run('INSERT INTO users (name, email, password_hash, role) VALUES (?,?,?,?)', 'Celeb Geng Admin', email, hashPassword(pw), 'admin');
  }
  if (process.env.SEED_DEMO === 'false' || await get('SELECT id FROM products LIMIT 1')) return;

  // Demo photos are stored in the database like any uploaded photo.
  const copy = async (f) => {
    const name = `seed-${f}`;
    await putFile(name, 'image/jpeg', fs.readFileSync(path.join(ROOT, 'seed-assets', f)));
    return `/uploads/${name}`;
  };
  const img = { black: await copy('tee-black.jpeg'), white: await copy('tee-white.jpeg'), king: await copy('tee-king.jpeg'), cap: await copy('cap.jpeg') };
  const C = { Black: '#0a0a0a', White: '#f5f5f5', Red: '#dc2626', Grey: '#9ca3af', Blue: '#1e3a8a', Green: '#16a34a' };
  const tee = ['S', 'M', 'L', 'XL', 'XXL'];
  // Not one transaction: on Turso that would exceed its 5-second transaction limit. Products are added last,
  // and the "any products yet?" check above means a half-finished first run simply leaves less demo data.
  {
    const col = async (name, slug, description, sort, image) => {
      await run('INSERT OR IGNORE INTO collections (name, slug, description, sort, image) VALUES (?,?,?,?,?)', name, slug, description, sort, image);
      return (await get('SELECT id FROM collections WHERE slug = ?', slug)).id; // safe to repeat after an interrupted first start
    };
    const tees = await col('Oversized Tees', 'oversized-tees', 'Heavyweight, boxy and made to be seen. Front hit, back statement.', 1, img.black);
    const caps = await col('Headwear', 'headwear', 'Crown on the front. Trucker caps built for the street.', 2, img.cap);
    const drop = await col('Street Kings', 'street-kings', 'The graphic series — loud, layered, unapologetic.', 3, img.king);
    const add = async (name, desc, price, compare, tag, featured, images, colors, sizes, collections) => {
      const id = (await run('INSERT INTO products (name, slug, description, price, compare_at, images, tag, featured) VALUES (?,?,?,?,?,?,?,?)', name, name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, ''), desc, price, compare, JSON.stringify(images), tag, featured)).id;
      for (const c of colors) for (const s of sizes) await run('INSERT INTO variants (product_id, size, color_name, color_hex, stock) VALUES (?,?,?,?,?)', id, s, c, C[c], 12);
      for (const c of collections) await run('INSERT INTO product_collections VALUES (?,?)', id, c);
    };
    await add('CG Crest Oversized Tee', 'Boxy oversized tee with the crowned CG crest on the chest and the CELEB GENG stack running down the back. Heavyweight cotton, dropped shoulders.', 18500, null, 'Bestseller', 1, [img.black], ['Black', 'Grey', 'Red', 'Blue', 'Green'], tee, [tees]);
    await add('Celeb Geng Drip Tee', 'Clean white oversized tee with the red-drip Celeb Geng logo on the chest and the vertical back print.', 18500, 21000, 'New', 1, [img.white], ['White', 'Black', 'Red'], tee, [tees]);
    await add('King of the Street Tee', 'Minimal chest wordmark, loud back graphic. The king wears the street.', 20000, null, 'New', 1, [img.king], ['White', 'Black', 'Grey'], tee, [tees, drop]);
    await add('Celeb Geng Trucker Cap', 'Foam-front trucker cap with the crowned Celeb Geng logo. Mesh back, adjustable snap.', 8500, null, '', 1, [img.cap], ['Black'], ['One size'], [caps]);
  }
  console.log('  ✓ Seeded demo collections and products (set SEED_DEMO=false to skip).');
}
