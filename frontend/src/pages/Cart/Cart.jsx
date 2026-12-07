import { Link } from 'react-router-dom';
import { CartLine } from '../../components/CartDrawer/CartDrawer';
import { useCart } from '../../context/CartContext';
import { useSettings } from '../../context/SettingsContext';
import { formatNaira } from '../../lib/api';

export default function Cart() {
  const { items, subtotal } = useCart();
  const { delivery } = useSettings();
  return (
    <div className="page">
      <div className="container">
        <span className="eyebrow">Your bag</span>
        <h1>Cart</h1>
        {items.length === 0 ? (
          <div className="empty"><h3>Your cart is empty</h3><p>Nothing in here yet.</p><Link to="/shop" className="btn btn-gold" style={{ marginTop: 18 }}>Start shopping</Link></div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr)', gap: 36, alignItems: 'start' }} className="cart-grid">
            <div>{items.map((i) => <CartLine key={i.variantId} item={i} />)}</div>
            <div className="card" style={{ position: 'sticky', top: 100 }}>
              <h3>Order summary</h3>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}><span className="muted">Subtotal</span><strong>{formatNaira(subtotal)}</strong></div>
              <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 18 }}>
                Delivery fee is added at checkout based on your state.{delivery.free_over > 0 && ` Free delivery over ${formatNaira(delivery.free_over)}.`}
              </p>
              <Link to="/checkout" className="btn btn-gold btn-block">Proceed to checkout</Link>
              <Link to="/shop" className="btn btn-line btn-block" style={{ marginTop: 10 }}>Continue shopping</Link>
            </div>
          </div>
        )}
      </div>
      <style>{`@media (max-width: 900px) { .cart-grid { grid-template-columns: 1fr !important; } }`}</style>
    </div>
  );
}
