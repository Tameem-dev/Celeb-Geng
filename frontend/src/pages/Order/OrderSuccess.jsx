import { useEffect, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HiCheck } from 'react-icons/hi';
import { TransferDetails } from './OrderDetail';
import { api, formatNaira, ONLINE_METHODS } from '../../lib/api';

export default function OrderSuccess() {
  const { number } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        let o = await api.get(`/api/orders/${number}`);
        // Back from OPay: ask the server to confirm with OPay (never trust the redirect alone).
        // Payments can take a few seconds to settle, so retry a few times before showing "pending".
        if (ONLINE_METHODS[o.payment_method] && o.payment_status !== 'paid' && params.get('ref')) {
          for (let i = 0; i < 4 && alive && o.payment_status !== 'paid'; i++) {
            if (i) await new Promise((r) => setTimeout(r, 2500));
            try { o = await api.post('/api/payments/verify', { order: number }); } catch { /* shown as pending below */ }
          }
        }
        if (alive) setOrder(o);
      } catch (e) { if (alive) setError(e.message); }
    })();
    return () => { alive = false; };
  }, [number, params]);

  if (error) return <div className="page"><div className="container empty"><h3>{error}</h3><Link to="/account" className="btn btn-gold" style={{ marginTop: 16 }}>My orders</Link></div></div>;
  if (!order) return <div className="page"><div className="spinner" /></div>;
  const provider = ONLINE_METHODS[order.payment_method];
  const paidOnline = !!provider;
  const failed = paidOnline && order.payment_status !== 'paid';

  return (
    <div className="page">
      <div className="container" style={{ maxWidth: 680 }}>
        <div className="center" style={{ marginBottom: 30 }}>
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}
            style={{ width: 84, height: 84, borderRadius: '50%', background: failed ? 'var(--c-panel-2)' : 'var(--c-accent)', color: '#0a0a0a', display: 'grid', placeItems: 'center', fontSize: '2.4rem', margin: '0 auto 22px' }}>
            {failed ? '!' : <HiCheck />}
          </motion.div>
          <h1 style={{ margin: '0 0 8px' }}>{failed ? 'Payment pending' : paidOnline ? 'Payment received!' : 'Order placed!'}</h1>
          <p className="muted">Order <b style={{ color: 'var(--c-white)' }}>{order.number}</b> · {formatNaira(order.total)}</p>
        </div>
        {location.state?.paymentError && <div className="err">{location.state.paymentError} You can retry from your order page.</div>}
        {failed && <div className="card" style={{ marginBottom: 20 }}><p>We have not received your {provider} payment yet. If money left your account, it can take a minute to confirm — open your order page in a moment. If you did not finish paying, you can retry from there.</p></div>}
        <TransferDetails order={order} onUpdate={setOrder} />
        {order.payment_method === 'cod' && <div className="card" style={{ marginBottom: 20 }}><p>You will pay when your order is delivered. We will contact you on <b>{order.ship_phone}</b> to confirm.</p></div>}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to={`/account/orders/${order.number}`} className="btn btn-gold">Track order</Link>
          <Link to="/shop" className="btn btn-line">Continue shopping</Link>
        </div>
      </div>
    </div>
  );
}
