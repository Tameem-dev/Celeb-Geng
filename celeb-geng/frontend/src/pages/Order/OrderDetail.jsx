import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import OrderTimeline from '../../components/OrderTimeline/OrderTimeline';
import { useSettings } from '../../context/SettingsContext';
import { api, formatNaira, formatDate, STATUS_LABEL, PAY_LABEL, ONLINE_METHODS, isTransferOrder } from '../../lib/api';
import { ReceiptUpload } from '../../components/Receipts/Receipts';

// Bank transfer orders: shows the account to pay into, then lets the customer upload their receipt.
export function TransferDetails({ order, onUpdate }) {
  const { payments } = useSettings();
  if (!isTransferOrder(order.payment_method) || order.payment_status === 'paid' || order.status === 'cancelled') return null;
  const b = payments?.[order.payment_method]?.account_number ? payments[order.payment_method] : payments?.bank || {};
  const step = { fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--c-accent)', fontFamily: 'var(--font-mono)', marginBottom: 6 };
  return (
    <div className="card" style={{ borderColor: 'var(--c-accent)', marginBottom: 20 }}>
      <h3>Complete your payment</h3>
      <p style={step}>Step 1 · Transfer</p>
      <p className="muted" style={{ marginBottom: 12 }}>{b.instructions}</p>
      {b.account_number ? (
        <p>
          <span className="muted" style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.1em' }}>{b.bank_name || 'Bank'}</span><br />
          <b style={{ color: 'var(--c-accent)', fontSize: '1.35rem', letterSpacing: '0.04em' }}>{b.account_number}</b>
          <CopyButton text={b.account_number} /><br />
          {b.account_name}<br />
          Amount: <b>{formatNaira(order.total)}</b> · Narration: <b>{order.number}</b>
        </p>
      ) : <p className="muted">Payment details will be shared with you shortly. Please contact us.</p>}
      <div style={{ marginTop: 18 }}>
        <p style={step}>Step 2 · Send us your receipt</p>
        <ReceiptUpload order={order} onUploaded={onUpdate} />
      </div>
    </div>
  );
}

function CopyButton({ text }) {
  const [done, setDone] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* clipboard blocked */ } };
  return <button type="button" className="btn btn-line btn-sm" style={{ marginLeft: 10, verticalAlign: 'middle', padding: '4px 10px' }} onClick={copy}>{done ? 'Copied' : 'Copy'}</button>;
}

export default function OrderDetail() {
  const { number } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    api.get(`/api/orders/${number}`).then(async (o) => {
      if (alive) setOrder(o);
      // Unpaid online order that was started: ask the server to re-check with the provider (customer may have paid and closed the tab).
      if (ONLINE_METHODS[o.payment_method] && o.payment_status !== 'paid' && o.status !== 'cancelled' && o.payment_ref) {
        try { const fresh = await api.post('/api/payments/verify', { order: number }); if (alive) setOrder(fresh); } catch { /* keep showing the order */ }
      }
    }).catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [number]);

  const payNow = async () => {
    setBusy(true);
    try { window.location.href = (await api.post(`/api/orders/${number}/pay`)).paymentUrl; }
    catch (e) { setError(e.message); setBusy(false); }
  };

  if (error && !order) return <div className="page"><div className="container empty"><h3>{error}</h3><Link to="/account" className="btn btn-gold" style={{ marginTop: 16 }}>My orders</Link></div></div>;
  if (!order) return <div className="page"><div className="spinner" /></div>;
  const provider = ONLINE_METHODS[order.payment_method];
  const canPayOnline = !!provider && order.payment_status !== 'paid' && order.status !== 'cancelled';
  return (
    <div className="page">
      <div className="container">
        <Link to="/account" className="muted" style={{ fontSize: '0.85rem' }}>← All orders</Link>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', margin: '10px 0 28px' }}>
          <h1 style={{ margin: 0 }}>{order.number}</h1>
          <span className={`pill ${order.status}`}>{STATUS_LABEL[order.status]}</span>
          <span className={`pill ${order.payment_status}`}>{order.payment_status}</span>
        </div>
        {error && <div className="err">{error}</div>}
        {canPayOnline && <div className="card" style={{ borderColor: 'var(--c-accent)', marginBottom: 20, display: 'flex', justifyContent: 'space-between', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}><span>This order is awaiting payment with {provider}.</span><button className="btn btn-gold" onClick={payNow} disabled={busy}>{busy ? `Opening ${provider}…` : `Pay with ${provider}`}</button></div>}
        <TransferDetails order={order} onUpdate={setOrder} />
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <div className="card"><h3>Tracking</h3><OrderTimeline order={order} /></div>
          <div style={{ display: 'grid', gap: 20 }}>
            <div className="card">
              <h3>Items</h3>
              {order.items.map((i) => (
                <div key={i.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderBottom: '1px solid var(--c-border)', fontSize: '0.92rem' }}>
                  <span>{i.name} <span className="muted">· {i.size}, {i.color} × {i.qty}</span></span><b>{formatNaira(i.price * i.qty)}</b>
                </div>
              ))}
              <div style={{ display: 'grid', gap: 6, marginTop: 14, fontSize: '0.9rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">Subtotal</span><span>{formatNaira(order.subtotal)}</span></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">Delivery</span><span>{order.delivery_fee ? formatNaira(order.delivery_fee) : 'Free'}</span></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '1.1rem', color: 'var(--c-accent)' }}><span>Total</span><span>{formatNaira(order.total)}</span></div>
              </div>
            </div>
            <div className="card">
              <h3>Delivery</h3>
              <p style={{ fontSize: '0.92rem' }}>{order.ship_name} · {order.ship_phone}<br />{order.ship_address}, {order.ship_city}, {order.ship_state}</p>
              <p className="muted" style={{ fontSize: '0.82rem', marginTop: 10 }}>Placed {formatDate(order.created_at)} · {PAY_LABEL[order.payment_method]}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
