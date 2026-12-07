import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ReceiptList } from '../components/Receipts/Receipts';
import OrderTimeline from '../components/OrderTimeline/OrderTimeline';
import { api, formatNaira, formatDate, STATUS_LABEL, PAY_LABEL, ONLINE_METHODS, isTransferOrder } from '../lib/api';
import { useUI } from '../context/UIContext';
import styles from './Admin.module.css';

const STATUSES = Object.keys(STATUS_LABEL);

export function AdminOrders() {
  const [list, setList] = useState(null);
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [params, setParams] = useSearchParams();
  const receipts = params.get('receipts') === '1';
  const navigate = useNavigate();
  useEffect(() => {
    const t = setTimeout(() => {
      const qs = new URLSearchParams(); if (status) qs.set('status', status); if (q) qs.set('q', q); if (receipts) qs.set('receipts', '1');
      api.get(`/api/admin/orders?${qs}`).then(setList).catch(() => setList([]));
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [status, q, receipts]);
  return (
    <>
      <div className={styles.top}><h1>Orders</h1></div>
      <div className={styles.filters}>
        <input className="input" placeholder="Search order no, name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
        <button type="button" className={`btn btn-sm ${receipts ? 'btn-gold' : 'btn-line'}`} onClick={() => setParams(receipts ? {} : { receipts: '1' })}>Receipts to check</button>
      </div>
      {!list ? <div className="spinner" /> : list.length === 0 ? <div className="empty"><h3>No orders found</h3></div> : (
        <div className="tablewrap"><table className="tbl cards">
          <thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead>
          <tbody>{list.map((o) => (
            <tr key={o.number} className="click" onClick={() => navigate(`/admin/orders/${o.number}`)}>
              <td><b>{o.number}</b></td><td data-label="Customer"><span>{o.ship_name}<br /><span className="muted">{o.email}</span></span></td><td data-label="Date">{formatDate(o.created_at)}</td><td data-label="Items">{o.item_count}</td><td data-label="Total"><b>{formatNaira(o.total)}</b></td>
              <td data-label="Payment"><span><span className={`pill ${o.payment_status}`}>{o.payment_status}</span>{o.receipt_count > 0 && o.payment_status !== 'paid' && o.status !== 'cancelled' && <> <span className="pill gold">Receipt sent</span></>}<br /><span className="muted" style={{ fontSize: '0.75rem' }}>{PAY_LABEL[o.payment_method]}</span></span></td>
              <td data-label="Status"><span className={`pill ${o.status}`}>{STATUS_LABEL[o.status]}</span></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}

export function AdminOrderDetail() {
  const { number } = useParams();
  const [o, setO] = useState(null);
  const [f, setF] = useState({ status: '', note: '', courier: '', tracking_number: '' });
  const [busy, setBusy] = useState(false);
  const { showToast } = useUI();
  const load = () => api.get(`/api/admin/orders/${number}`).then((d) => { setO(d); setF({ status: d.status, note: '', courier: d.courier || '', tracking_number: d.tracking_number || '' }); }).catch((e) => showToast(e.message, 'error'));
  useEffect(() => { load(); }, [number]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = async (body, msg = 'Order updated') => {
    setBusy(true);
    try { setO(await api.put(`/api/admin/orders/${number}`, body)); showToast(msg); setF((x) => ({ ...x, note: '' })); load(); } catch (e) { showToast(e.message, 'error'); } finally { setBusy(false); }
  };
  // Asks OPay directly whether this order has been paid (if their notification never arrived).
  const checkPayment = async () => {
    setBusy(true);
    try {
      const d = await api.post(`/api/admin/orders/${number}/payment-check`);
      showToast(d.payment_status === 'paid' ? 'Payment confirmed — order marked paid' : 'No completed payment found yet', d.payment_status === 'paid' ? undefined : 'error');
      load();
    } catch (e) { showToast(e.message, 'error'); } finally { setBusy(false); }
  };
  if (!o) return <div className="spinner" />;
  const locked = o.status === 'cancelled';
  return (
    <>
      <Link to="/admin/orders" className="muted" style={{ fontSize: '0.85rem' }}>← All orders</Link>
      <div className={styles.top} style={{ marginTop: 10 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}><h1>{o.number}</h1><span className={`pill ${o.status}`}>{STATUS_LABEL[o.status]}</span><span className={`pill ${o.payment_status}`}>{o.payment_status}</span></div>
        <span className="muted">{formatDate(o.created_at)}</span>
      </div>
      <div className={styles.formGrid}>
        <div style={{ display: 'grid', gap: 20 }}>
          <div className="card"><h3>Items</h3>
            {o.items.map((i) => (
              <div key={i.id} className={styles.cell} style={{ padding: '10px 0', borderBottom: '1px solid var(--c-border)' }}>
                <div className={styles.thumb}>{i.image && <img src={i.image} alt="" />}</div>
                <div style={{ flex: 1 }}><b>{i.name}</b><br /><span className="muted">{i.size} · {i.color} × {i.qty}</span></div><b>{formatNaira(i.price * i.qty)}</b>
              </div>
            ))}
            <div style={{ display: 'grid', gap: 6, marginTop: 14, fontSize: '0.92rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">Subtotal</span>{formatNaira(o.subtotal)}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">Delivery ({o.delivery_zone})</span>{formatNaira(o.delivery_fee)}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: 'var(--c-accent)', fontSize: '1.1rem' }}><span>Total</span>{formatNaira(o.total)}</div>
            </div>
          </div>
          <div className="card"><h3>Timeline</h3><OrderTimeline order={o} /></div>
        </div>
        <div style={{ display: 'grid', gap: 20 }}>
          <div className="card">
            <h3>Update status</h3>
            <label className="field"><span>Status</span><select className="select" disabled={locked} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></label>
            <label className="field"><span>Note to customer (optional)</span><input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. Handed to GIG Logistics" /></label>
            <div className="row">
              <label className="field"><span>Courier</span><input className="input" value={f.courier} onChange={(e) => setF({ ...f, courier: e.target.value })} /></label>
              <label className="field"><span>Tracking no.</span><input className="input" value={f.tracking_number} onChange={(e) => setF({ ...f, tracking_number: e.target.value })} /></label>
            </div>
            <button className="btn btn-gold btn-block" disabled={busy} onClick={() => update({ status: f.status !== o.status ? f.status : undefined, note: f.note, courier: f.courier, tracking_number: f.tracking_number })}>Save update</button>
            {!locked && o.status !== 'delivered' && <button className="btn btn-danger btn-block" style={{ marginTop: 10 }} disabled={busy} onClick={() => window.confirm('Cancel this order and return the items to stock?') && update({ status: 'cancelled', note: f.note || 'Order cancelled' }, 'Order cancelled')}>Cancel order</button>}
          </div>
          <div className="card">
            <h3>Payment</h3>
            <p style={{ fontSize: '0.9rem', marginBottom: 12 }}>{PAY_LABEL[o.payment_method]} · <span className={`pill ${o.payment_status}`}>{o.payment_status}</span>{o.payment_ref && <><br /><span className="muted" style={{ fontSize: '0.78rem' }}>Ref: {o.payment_ref}</span></>}</p>
            {isTransferOrder(o.payment_method) && (o.receipts?.length
              ? <><p className="muted" style={{ fontSize: '0.82rem', marginBottom: 6 }}>Customer's receipt — tap to open. Check the money is in your account before marking paid.</p><ReceiptList order={o} /></>
              : o.payment_status !== 'paid' && <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 12 }}>No receipt uploaded yet.</p>)}
            {ONLINE_METHODS[o.payment_method] && o.payment_ref && o.payment_status !== 'paid' && !locked && <button className="btn btn-line btn-sm btn-block" style={{ marginBottom: 10 }} disabled={busy} onClick={checkPayment}>Check payment with {ONLINE_METHODS[o.payment_method]}</button>}
            {o.payment_status !== 'paid' && !locked && <button className="btn btn-gold btn-sm btn-block" disabled={busy} onClick={() => window.confirm(`Only mark as paid if you can see ${formatNaira(o.total)} for ${o.number} in your account. Continue?`) && update({ payment_status: 'paid' }, 'Marked as paid')}>Mark as paid (confirms order)</button>}
            {o.payment_status === 'paid' && <button className="btn btn-line btn-sm btn-block" disabled={busy} onClick={() => window.confirm('Mark this order as refunded?') && update({ payment_status: 'refunded' }, 'Marked refunded')}>Mark refunded</button>}
          </div>
          <div className="card">
            <h3>Customer &amp; delivery</h3>
            <p style={{ fontSize: '0.92rem' }}><b>{o.ship_name}</b><br />{o.email}<br />{o.ship_phone}<br /><br />{o.ship_address}<br />{o.ship_city}, {o.ship_state}</p>
            {o.note && <p className="muted" style={{ marginTop: 12, fontSize: '0.85rem' }}>Note: {o.note}</p>}
          </div>
        </div>
      </div>
    </>
  );
}
