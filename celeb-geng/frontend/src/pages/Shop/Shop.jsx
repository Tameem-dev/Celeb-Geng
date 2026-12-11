import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import ProductCard from '../../components/ProductCard/ProductCard';
import { api } from '../../lib/api';
import { staggerContainer } from '../../animations/variants';
import styles from './Shop.module.css';

export default function Shop() {
  const [params, setParams] = useSearchParams();
  const collection = params.get('collection') || '';
  const sort = params.get('sort') || '';
  const [q, setQ] = useState(params.get('q') || '');
  const [products, setProducts] = useState(null);
  const [collections, setCollections] = useState([]);

  useEffect(() => { api.get('/api/collections').then(setCollections).catch(() => {}); }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      const qs = new URLSearchParams();
      if (collection) qs.set('collection', collection);
      if (sort) qs.set('sort', sort);
      if (q.trim()) qs.set('q', q.trim());
      setProducts(null);
      api.get(`/api/products?${qs}`).then(setProducts).catch(() => setProducts([]));
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [collection, sort, q]);

  const update = (k, v) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); setParams(n, { replace: true }); };
  const current = collections.find((c) => c.slug === collection);

  return (
    <div className="page">
      <div className="container">
        <span className="eyebrow">Shop</span>
        <h1>{current ? current.name : 'All products'}</h1>
        {current?.description && <p className="muted" style={{ maxWidth: 560, marginTop: -12, marginBottom: 28 }}>{current.description}</p>}

        <div className={styles.bar}>
          <div className={styles.chips}>
            <button className={`${styles.chip} ${!collection ? styles.on : ''}`} onClick={() => update('collection', '')}>All</button>
            {collections.map((c) => <button key={c.id} className={`${styles.chip} ${collection === c.slug ? styles.on : ''}`} onClick={() => update('collection', c.slug)}>{c.name}</button>)}
          </div>
          <div className={styles.tools}>
            <input className="input" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
            <select className="select" value={sort} onChange={(e) => update('sort', e.target.value)} aria-label="Sort">
              <option value="">Featured</option><option value="newest">Newest</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option>
            </select>
          </div>
        </div>

        {products === null ? <div className="spinner" /> : products.length === 0 ? (
          <div className="empty"><h3>Nothing here yet</h3><p>Try a different collection or search.</p></div>
        ) : (
          <motion.div key={collection + sort + q} className={styles.grid} initial="hidden" animate="show" variants={staggerContainer(0.06)}>
            {products.map((p) => <ProductCard key={p.id} product={p} />)}
          </motion.div>
        )}
      </div>
    </div>
  );
}
