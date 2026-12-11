import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatNaira, formatDate, STATUS_LABEL } from '../lib/api';
import styles from './Admin.module.css';

export default function Dashboard() {
  const [s, setS] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/api/admin/stats').then(setS).catch((e) => setError(e.message)); }, []);
  if (error) return <div className="err">{error}</div>;
  if (!s) return <div className="spinner" />;
  const max = Math.max(1, ...s.days.map((d) => d.revenue));
  const cards = [['Revenue (paid)', formatNaira(s.revenue)], ['Orders', s.orders, `${s.pending} to fulfil`], ['Customers', s.customers], ['Active products', s.products, s.pendingReviews ? `${s.pendingReviews} review(s) to approve` : '']];
  return (
    <>
      <div className={styles.top}><h1>Dashboard</h1><Link to="/admin/products/new" className="btn btn-gold btn-sm">+ Add product</Link></div>
      {s.receiptsToCheck?.length > 0 && (
        <div className="card" style={{ borderColor: 'var(--c-accent)', marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0 }}>Receipts to check ({s.receiptsToCheck.length})</h3>
            <Link to="/admin/orders?receipts=1" className="link-gold" style={{ fontSize: '0.85rem' }}>See all →</Link>
          </div>
          <p className="muted" style={{ fontSize: '0.85rem', margin: '6px 0 6px' }}>Customers uploaded transfer receipts. Confirm the money is in your account, then mark each order paid.</p>
          {s.receiptsToCheck.slice(0, 5).map((o) => (
            <Link key={o.number} to={`/admin/orders/${o.number}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '10px 0', borderBottom: '1px solid var(--c-border)', fontSize: '0.88rem' }}>
              <span><b>{o.number}</b> <span className="muted">· {o.ship_name}</span></span><b>{formatNaira(o.total)}</b>
            </Link>
          ))}
        </div>
      )}
      <div className={styles.stats}>{cards.map(([l, v, sub]) => <div key={l} className={styles.stat}><span>{l}</span><strong>{v}</strong>{sub && <small>{sub}</small>}</div>)}</div>
      <div className="grid-2" style={{ marginBottom: 20 }}>
        <div className="card"><h3>Last 7 days</h3>
          <div className={styles.bars}>{s.days.map((d) => <div key={d.date} className={styles.bar} title={`${formatNaira(d.revenue)} · ${d.orders} orders`}><div style={{ height: `${(d.revenue / max) * 100}%` }} /><span>{new Date(d.date).toLocaleDateString('en-NG', { weekday: 'short' })}</span></div>)}</div>
        </div>
        <div className="card"><h3>Top sellers</h3>
          {s.top.length === 0 ? <p className="muted">No sales yet.</p> : s.top.map((t) => <div key={t.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--c-border)', fontSize: '0.9rem' }}><span>{t.name}</span><b>{t.sold} sold</b></div>)}
        </div>
      </div>
      <div className="grid-2">
        <div className="card"><h3>Recent orders</h3>
          {s.recent.length === 0 ? <p className="muted">No orders yet.</p> : s.recent.map((o) => (
            <Link key={o.number} to={`/admin/orders/${o.number}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '10px 0', borderBottom: '1px solid var(--c-border)', fontSize: '0.88rem', alignItems: 'center' }}>
              <span><b>{o.number}</b><br /><span className="muted">{o.ship_name} · {formatDate(o.created_at)}</span></span>
              <span style={{ textAlign: 'right' }}>{formatNaira(o.total)}<br /><span className={`pill ${o.status}`}>{STATUS_LABEL[o.status]}</span></span>
            </Link>
          ))}
        </div>
        <div className="card"><h3>Low stock (3 or fewer)</h3>
          {s.lowStock.length === 0 ? <p className="muted">All stocked up.</p> : s.lowStock.map((v) => (
            <Link key={v.id} to={`/admin/products/${v.product_id}`} style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px solid var(--c-border)', fontSize: '0.88rem' }}>
              <span>{v.name} <span className="muted">· {v.size}, {v.color_name}</span></span><span className={`pill ${v.stock === 0 ? 'red' : 'gold'}`}>{v.stock === 0 ? 'Out' : `${v.stock} left`}</span>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
