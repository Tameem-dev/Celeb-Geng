import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { HiOutlineX, HiMinus, HiPlus, HiOutlineTrash } from 'react-icons/hi';
import { useCart } from '../../context/CartContext';
import { useUI } from '../../context/UIContext';
import { formatNaira } from '../../lib/api';
import styles from './CartDrawer.module.css';

export function CartLine({ item, compact }) {
  const { setQty, removeItem } = useCart();
  return (
    <div className={`${styles.line} ${compact ? '' : styles.big}`}>
      <Link to={`/product/${item.slug}`} className={styles.thumb}>{item.image ? <img src={item.image} alt={item.name} /> : <span>CG</span>}</Link>
      <div className={styles.meta}>
        <Link to={`/product/${item.slug}`} className={styles.name}>{item.name}</Link>
        <span className="muted" style={{ fontSize: '0.8rem' }}>{item.size} · {item.color}</span>
        <div className={styles.qty}>
          <button onClick={() => setQty(item.variantId, item.qty - 1)} aria-label="Decrease"><HiMinus /></button>
          <span>{item.qty}</span>
          <button onClick={() => setQty(item.variantId, item.qty + 1)} disabled={item.qty >= item.max} aria-label="Increase"><HiPlus /></button>
        </div>
      </div>
      <div className={styles.right}>
        <strong>{formatNaira(item.price * item.qty)}</strong>
        <button onClick={() => removeItem(item.variantId)} aria-label="Remove" className={styles.remove}><HiOutlineTrash /></button>
      </div>
    </div>
  );
}

export default function CartDrawer() {
  const { cartOpen, closeCart } = useUI();
  const { items, subtotal } = useCart();
  const navigate = useNavigate();
  const go = (to) => { closeCart(); navigate(to); };

  return (
    <AnimatePresence>
      {cartOpen && (
        <>
          <motion.div className={styles.overlay} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closeCart} />
          <motion.aside className={styles.drawer} initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ duration: 0.45, ease: [0.65, 0, 0.35, 1] }}>
            <div className={styles.head}>
              <h3>Your bag ({items.reduce((s, i) => s + i.qty, 0)})</h3>
              <button onClick={closeCart} aria-label="Close"><HiOutlineX /></button>
            </div>
            <div className={styles.body}>
              {items.length === 0 ? (
                <div className="empty"><h3>Your bag is empty</h3><p>Go find something loud.</p><button className="btn btn-gold" style={{ marginTop: 18 }} onClick={() => go('/shop')}>Shop now</button></div>
              ) : items.map((i) => <CartLine key={i.variantId} item={i} compact />)}
            </div>
            {items.length > 0 && (
              <div className={styles.foot}>
                <div className={styles.sub}><span>Subtotal</span><strong>{formatNaira(subtotal)}</strong></div>
                <p className="muted" style={{ fontSize: '0.78rem', marginBottom: 14 }}>Delivery is calculated at checkout.</p>
                <button className="btn btn-gold btn-block" onClick={() => go('/checkout')}>Checkout</button>
                <button className="btn btn-line btn-block" style={{ marginTop: 10 }} onClick={() => go('/cart')}>View cart</button>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
