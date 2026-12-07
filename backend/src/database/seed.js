import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { all, get, run, tx, ROOT, UPLOAD_DIR } from './db.js';
import { hashPassword } from '../utils/helpers.js';

export function seed() {
  if (!get("SELECT id FROM users WHERE role = 'admin'")) {
    const email = (process.env.ADMIN_EMAIL || 'admin@celebgeng.com').toLowerCase();
    let pw = process.env.ADMIN_PASSWORD;
    if (!pw) {
      pw = process.env.NODE_ENV === 'production' ? crypto.randomBytes(9).toString('base64url') : 'ChangeMe123!';
      console.log(`\n  ⚠  No ADMIN_PASSWORD set. Admin login → ${email} / ${pw}\n     Change it after first login (Account → Security).\n`);
    }
    run('INSERT INTO users (name, email, password_hash, role) VALUES (?,?,?,?)', 'Celeb Geng Admin', email, hashPassword(pw), 'admin');
  }
  if (process.env.SEED_DEMO === 'false' || get('SELECT id FROM products LIMIT 1')) return;

  const copy = (f) => {
    const name = `seed-${f}`;
    fs.copyFileSync(path.join(ROOT, 'seed-assets', f), path.join(UPLOAD_DIR, name));
    return `/uploads/${name}`;
  };
  const img = { black: copy('tee-black.jpeg'), white: copy('tee-white.jpeg'), king: copy('tee-king.jpeg'), cap: copy('cap.jpeg') };
  const C = { Black: '#0a0a0a', White: '#f5f5f5', Red: '#dc2626', Grey: '#9ca3af', Blue: '#1e3a8a', Green: '#16a34a' };
  const tee = ['S', 'M', 'L', 'XL', 'XXL'];
  tx(() => {
    const col = (name, slug, description, sort, image) => run('INSERT INTO collections (name, slug, description, sort, image) VALUES (?,?,?,?,?)', name, slug, description, sort, image).id;
    const tees = col('Oversized Tees', 'oversized-tees', 'Heavyweight, boxy and made to be seen. Front hit, back statement.', 1, img.black);
    const caps = col('Headwear', 'headwear', 'Crown on the front. Trucker caps built for the street.', 2, img.cap);
    const drop = col('Street Kings', 'street-kings', 'The graphic series — loud, layered, unapologetic.', 3, img.king);
    const add = (name, desc, price, compare, tag, featured, images, colors, sizes, collections) => {
      const id = run('INSERT INTO products (name, slug, description, price, compare_at, images, tag, featured) VALUES (?,?,?,?,?,?,?,?)', name, name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, ''), desc, price, compare, JSON.stringify(images), tag, featured).id;
      for (const c of colors) for (const s of sizes) run('INSERT INTO variants (product_id, size, color_name, color_hex, stock) VALUES (?,?,?,?,?)', id, s, c, C[c], 12);
      for (const c of collections) run('INSERT INTO product_collections VALUES (?,?)', id, c);
    };
    add('CG Crest Oversized Tee', 'Boxy oversized tee with the crowned CG crest on the chest and the CELEB GENG stack running down the back. Heavyweight cotton, dropped shoulders.', 18500, null, 'Bestseller', 1, [img.black], ['Black', 'Grey', 'Red', 'Blue', 'Green'], tee, [tees]);
    add('Celeb Geng Drip Tee', 'Clean white oversized tee with the red-drip Celeb Geng logo on the chest and the vertical back print.', 18500, 21000, 'New', 1, [img.white], ['White', 'Black', 'Red'], tee, [tees]);
    add('King of the Street Tee', 'Minimal chest wordmark, loud back graphic. The king wears the street.', 20000, null, 'New', 1, [img.king], ['White', 'Black', 'Grey'], tee, [tees, drop]);
    add('Celeb Geng Trucker Cap', 'Foam-front trucker cap with the crowned Celeb Geng logo. Mesh back, adjustable snap.', 8500, null, '', 1, [img.cap], ['Black'], ['One size'], [caps]);
  });
  console.log('  ✓ Seeded demo collections and products (set SEED_DEMO=false to skip).');
}
