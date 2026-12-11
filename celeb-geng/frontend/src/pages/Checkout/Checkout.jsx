import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { api, formatNaira, NG_STATES, PAY_METHODS, ONLINE_METHODS, TRANSFER_METHODS } from '../../lib/api';
import { deliveryFor } from '../../lib/delivery';
import styles from './Checkout.module.css';

export default function Checkout() {
  const { items, subtotal, clear } = useCart();
  const { user } = useAuth();
  const settings = useSettings();
  const navigate = useNavigate();
  // Only methods the owner switched on AND that can work (keys set / account number filled in).
  const methods = PAY_METHODS.filter((m) => settings.payments?.[m]?.enabled && settings.payments[m].available);
  const [f, setF] = useState({ name: user?.name || '', phone: user?.phone || '', address: '', city: '', state: 'Lagos', note: '' });
  const [method, setMethod] = useState('');
  const [state, setState] = useState({ busy: false, error: '' });
  useEffect(() => { if (!method && methods.length) setMethod(methods[0]); }, [methods, method]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const d = deliveryFor(settings, f.state, subtotal);

  if (items.length === 0) return <div className="page"><div className="container empty"><h3>Your cart is empty</h3><Link to="/shop" className="btn btn-gold" style={{ marginTop: 16 }}>Shop now</Link></div></div>;

  const submit = async (e) => {
    e.preventDefault();
    setState({ busy: true, error: '' });
    try {
      const r = await api.post('/api/orders', { items: items.map((i) => ({ variantId: i.variantId, qty: i.qty })), shipping: f, paymentMethod: method, note: f.note });
      clear();
      if (r.paymentUrl) { window.location.href = r.paymentUrl; return; }
      navigate(`/order/${r.order.number}/success`, { state: { paymentError: r.paymentError } });
    } catch (err) { setState({ busy: false, error: err.message }); }
  };

  return (
    <div className="page">
      <div className="container">
        <span className="eyebrow">Secure checkout</span>
        <h1>Checkout</h1>
        <form onSubmit={submit} className={styles.layout}>
          <div>
            <div className="card" style={{ marginBottom: 20 }}>
              <h3>Delivery details</h3>
              <div className="row">
                <label className="field"><span>Full name</span><input className="input" value={f.name} onChange={set('name')} required /></label>
                <label className="field"><span>Phone</span><input className="input" type="tel" value={f.phone} onChange={set('phone')} required /></label>
              </div>
              <label className="field"><span>Address</span><input className="input" value={f.address} onChange={set('address')} required /></label>
              <div className="row">
                <label className="field"><span>City / Area</span><input className="input" value={f.city} onChange={set('city')} required /></label>
                <label className="field"><span>State</span><select className="select" value={f.state} onChange={set('state')}>{NG_STATES.map((s) => <option key={s}>{s}</option>)}</select></label>
              </div>
              <label className="field"><span>Order note (optional)</span><textarea className="textarea" style={{ minHeight: 70 }} value={f.note} onChange={set('note')} /></label>
            </div>
            <div className="card">
              <h3>Payment</h3>
              {methods.length === 0 ? <p className="muted">No payment method is available right now. Please contact us.</p> : (
                <div className={styles.methods}>
                  {methods.map((m) => (
                    <label key={m} className={`${styles.method} ${method === m ? styles.on : ''}`}>
                      <input type="radio" name="pay" checked={method === m} onChange={() => setMethod(m)} />
                      <div>
                        <b>{settings.payments[m].label}</b>
                        {method === m && <PayInfo m={m} p={settings.payments[m]} />}
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>

          <aside className={`card ${styles.summary}`}>
            <h3>Order summary</h3>
            {items.map((i) => (
              <div key={i.variantId} className={styles.item}>
                <div className={styles.thumb}>{i.image && <img src={i.image} alt="" />}<span>{i.qty}</span></div>
                <div><b>{i.name}</b><br /><small className="muted">{i.size} · {i.color}</small></div>
                <strong>{formatNaira(i.price * i.qty)}</strong>
              </div>
            ))}
            <div className={styles.totals}>
              <div><span>Subtotal</span><span>{formatNaira(subtotal)}</span></div>
              <div><span>Delivery ({d.name}){d.eta && <small className="muted"> · {d.eta}</small>}</span><span>{d.fee === 0 ? 'Free' : formatNaira(d.fee)}</span></div>
              <div className={styles.total}><span>Total</span><span>{formatNaira(subtotal + d.fee)}</span></div>
            </div>
            {state.error && <div className="err">{state.error}</div>}
            <button className="btn btn-gold btn-block" disabled={state.busy || !method}>{state.busy ? 'Placing order…' : ONLINE_METHODS[method] ? `Pay with ${ONLINE_METHODS[method]}` : 'Place order'}</button>
          </aside>
        </form>
      </div>
    </div>
  );
}

// What the customer sees under the selected payment method.
function PayInfo({ m, p }) {
  if (ONLINE_METHODS[m]) return <p className="muted">You will be taken to {ONLINE_METHODS[m]} to pay securely — with the {ONLINE_METHODS[m]} app, card, bank transfer or USSD. Your order is confirmed automatically.</p>;
  if (TRANSFER_METHODS[m]) return (
    <p className="muted">
      <b style={{ color: 'var(--c-white)' }}>{p.bank_name} · {p.account_number}</b><br />{p.account_name}<br />
      After you place your order, transfer the total and upload your receipt on the next page. We confirm within a few hours.
    </p>
  );
  return p.instructions ? <p className="muted">{p.instructions}</p> : null;
}
