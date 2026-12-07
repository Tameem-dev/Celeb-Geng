import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { HiMinus, HiPlus } from 'react-icons/hi';
import ProductCard from '../../components/ProductCard/ProductCard';
import Stars from '../../components/Stars/Stars';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { api, formatNaira, formatDate } from '../../lib/api';
import styles from './ProductDetails.module.css';

export default function ProductDetails() {
  const { slug } = useParams();
  const [p, setP] = useState(null);
  const [error, setError] = useState('');
  const [img, setImg] = useState(0);
  const [color, setColor] = useState('');
  const [size, setSize] = useState('');
  const [qty, setQty] = useState(1);
  const { addItem } = useCart();
  const { openCart, showToast } = useUI();
  const { user } = useAuth();

  useEffect(() => {
    setP(null); setError(''); setImg(0); setQty(1);
    api.get(`/api/products/${slug}`).then((d) => {
      setP(d);
      const first = d.variants.find((v) => v.stock > 0) || d.variants[0];
      setColor(first?.color_name || ''); setSize('');
    }).catch((e) => setError(e.message));
  }, [slug]);

  const variant = useMemo(() => p?.variants.find((v) => v.color_name === color && v.size === size), [p, color, size]);
  const sizesForColor = useMemo(() => p?.variants.filter((v) => v.color_name === color) || [], [p, color]);

  if (error) return <div className="page"><div className="container empty"><h3>{error}</h3><Link to="/shop" className="btn btn-gold" style={{ marginTop: 16 }}>Back to shop</Link></div></div>;
  if (!p) return <div className="page"><div className="spinner" /></div>;

  const add = () => {
    if (!size) return showToast('Please choose a size', 'error');
    if (!variant || variant.stock < 1) return showToast('That option is sold out', 'error');
    addItem({ variantId: variant.id, productId: p.id, slug: p.slug, name: p.name, image: p.images[0] || '', size, color, price: p.price, qty, max: variant.stock });
    openCart();
  };
  const left = variant ? variant.stock : null;

  return (
    <div className="page">
      <div className="container">
        <nav className={styles.crumbs}><Link to="/shop">Shop</Link> / <span>{p.name}</span></nav>
        <div className={styles.layout}>
          <div className={styles.gallery}>
            <div className={styles.main}>{p.images[img] ? <img src={p.images[img]} alt={p.name} /> : <span className={styles.noImg}>CG</span>}</div>
            {p.images.length > 1 && <div className={styles.thumbs}>{p.images.map((src, i) => <button key={src} className={i === img ? styles.thumbOn : ''} onClick={() => setImg(i)}><img src={src} alt="" /></button>)}</div>}
          </div>

          <div className={styles.info}>
            {p.tag && <span className="pill gold">{p.tag}</span>}
            <h1>{p.name}</h1>
            <div className={styles.rate}>
              <Stars value={p.rating} /> <span className="muted">{p.review_count ? `${p.rating} · ${p.review_count} review${p.review_count > 1 ? 's' : ''}` : 'No reviews yet'}</span>
            </div>
            <div className={styles.price}>
              <strong>{formatNaira(p.price)}</strong>
              {p.compare_at > p.price && <s>{formatNaira(p.compare_at)}</s>}
            </div>
            <p className={styles.desc}>{p.description}</p>

            <div className={styles.opt}>
              <span className={styles.label}>Colour: <b>{color}</b></span>
              <div className={styles.swatches}>
                {p.colors.map((c) => (
                  <button key={c.name} title={c.name} aria-label={c.name} className={`${styles.swatch} ${c.name === color ? styles.swatchOn : ''}`} style={{ background: c.hex }} onClick={() => { setColor(c.name); setSize(''); setQty(1); }} />
                ))}
              </div>
            </div>
            <div className={styles.opt}>
              <span className={styles.label}>Size {size && <b>: {size}</b>}</span>
              <div className={styles.sizes}>
                {sizesForColor.map((v) => (
                  <button key={v.id} disabled={v.stock < 1} className={`${styles.size} ${v.size === size ? styles.sizeOn : ''}`} onClick={() => { setSize(v.size); setQty(1); }}>{v.size}</button>
                ))}
              </div>
              {left !== null && left > 0 && left <= 5 && <p className={styles.low}>Only {left} left</p>}
              {sizesForColor.every((v) => v.stock < 1) && <p className={styles.low}>This colour is sold out</p>}
            </div>

            <div className={styles.buy}>
              <div className={styles.qty}>
                <button onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Decrease"><HiMinus /></button>
                <span>{qty}</span>
                <button onClick={() => setQty(Math.min(left || 10, qty + 1))} aria-label="Increase"><HiPlus /></button>
              </div>
              <button className="btn btn-gold" style={{ flex: 1 }} onClick={add} disabled={p.stock <= 0}>{p.stock <= 0 ? 'Sold out' : 'Add to bag'}</button>
            </div>
            {p.collections.length > 0 && <p className="muted" style={{ fontSize: '0.85rem', marginTop: 18 }}>In: {p.collections.map((c, i) => <span key={c.id}>{i > 0 && ', '}<Link className="link-gold" to={`/shop?collection=${c.slug}`}>{c.name}</Link></span>)}</p>}
          </div>
        </div>

        <Reviews product={p} user={user} onSubmitted={(m) => showToast(m)} />

        {p.related.length > 0 && (
          <section style={{ marginTop: 90 }}>
            <h2 className={styles.h2}>You might also like</h2>
            <div className={styles.related}>{p.related.map((r) => <ProductCard key={r.id} product={r} />)}</div>
          </section>
        )}
      </div>
    </div>
  );
}

function Reviews({ product, user, onSubmitted }) {
  const [f, setF] = useState({ rating: 5, title: '', body: '' });
  const [state, setState] = useState({ busy: false, error: '', done: false });
  const submit = async (e) => {
    e.preventDefault();
    setState({ busy: true, error: '', done: false });
    try { const r = await api.post(`/api/products/${product.id}/reviews`, f); setState({ busy: false, error: '', done: true }); onSubmitted(r.message); }
    catch (err) { setState({ busy: false, error: err.message, done: false }); }
  };
  return (
    <section className={styles.reviews}>
      <h2 className={styles.h2}>Reviews</h2>
      <div className={styles.reviewGrid}>
        <div>
          {product.reviews.length === 0 ? <p className="muted">No reviews yet. Be the first to share how it fits.</p> : product.reviews.map((r) => (
            <div key={r.id} className={styles.review}>
              <div className={styles.reviewTop}><Stars value={r.rating} /><span className="muted">{formatDate(r.created_at)}</span></div>
              {r.title && <h3>{r.title}</h3>}
              <p>{r.body}</p>
              <small><b>{r.name}</b>{r.verified ? <span className={styles.verified}> · Verified buyer</span> : null}</small>
            </div>
          ))}
        </div>
        <div className="card">
          <h3>Write a review</h3>
          {!user ? <p className="muted"><Link className="link-gold" to="/login" state={{ from: `/product/${product.slug}` }}>Log in</Link> to leave a review.</p> : state.done ? <div className="okmsg">Thanks! Your review will appear once approved.</div> : (
            <form onSubmit={submit}>
              {state.error && <div className="err">{state.error}</div>}
              <div className="field"><span>Rating</span>
                <div className={styles.rater}>{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} onClick={() => setF({ ...f, rating: n })} aria-label={`${n} stars`} style={{ opacity: n <= f.rating ? 1 : 0.3 }}>★</button>)}</div>
              </div>
              <label className="field"><span>Title (optional)</span><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={100} /></label>
              <label className="field"><span>Your review</span><textarea className="textarea" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} required /></label>
              <button className="btn btn-gold" disabled={state.busy}>{state.busy ? 'Submitting…' : 'Submit review'}</button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
