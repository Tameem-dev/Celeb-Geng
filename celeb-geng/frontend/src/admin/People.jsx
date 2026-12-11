import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, formatNaira, formatDate, STATUS_LABEL } from '../lib/api';
import { useUI } from '../context/UIContext';
import Stars from '../components/Stars/Stars';
import styles from './Admin.module.css';

export function AdminCustomers() {
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => api.get(`/api/admin/customers?q=${encodeURIComponent(q)}`).then(setList).catch(() => setList([])), 250); return () => clearTimeout(t); }, [q]);
  return (
    <>
      <div className={styles.top}><h1>Customers</h1></div>
      <div className={styles.filters}><input className="input" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {!list ? <div className="spinner" /> : list.length === 0 ? <div className="empty"><h3>No customers yet</h3></div> : (
        <div className="tablewrap"><table className="tbl cards">
          <thead><tr><th>Customer</th><th>Phone</th><th>Joined</th><th>Orders</th><th>Spent</th><th>Status</th><th /></tr></thead>
          <tbody>{list.map((c) => (
            <tr key={c.id}><td><b>{c.name}</b><br /><span className="muted">{c.email}</span></td><td data-label="Phone">{c.phone || '—'}</td><td data-label="Joined">{formatDate(c.created_at)}</td><td data-label="Orders">{c.orders}</td><td data-label="Spent">{formatNaira(c.spent)}</td>
              <td data-label="Status"><span className={`pill ${c.disabled ? 'red' : 'green'}`}>{c.disabled ? 'Disabled' : 'Active'}</span></td>
              <td><Link className="link-gold" to={`/admin/customers/${c.id}`}>View →</Link></td></tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}

export function AdminCustomerDetail() {
  const { id } = useParams();
  const [c, setC] = useState(null);
  const { showToast } = useUI();
  const load = () => api.get(`/api/admin/customers/${id}`).then(setC).catch((e) => showToast(e.message, 'error'));
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = async () => {
    if (!c.disabled && !window.confirm('Disable this account? They will no longer be able to log in.')) return;
    try { await api.put(`/api/admin/customers/${id}`, { disabled: !c.disabled }); showToast(c.disabled ? 'Account enabled' : 'Account disabled'); load(); } catch (e) { showToast(e.message, 'error'); }
  };
  if (!c) return <div className="spinner" />;
  return (
    <>
      <Link to="/admin/customers" className="muted" style={{ fontSize: '0.85rem' }}>← All customers</Link>
      <div className={styles.top} style={{ marginTop: 10 }}><h1>{c.name}</h1><button className={`btn btn-sm ${c.disabled ? 'btn-gold' : 'btn-danger'}`} onClick={toggle}>{c.disabled ? 'Enable account' : 'Disable account'}</button></div>
      <div className="card" style={{ marginBottom: 20 }}><p>{c.email}<br />{c.phone || 'No phone'}<br /><span className="muted">Joined {formatDate(c.created_at)}</span></p></div>
      <h3 style={{ marginBottom: 12 }}>Orders</h3>
      {c.orders.length === 0 ? <p className="muted">No orders yet.</p> : (
        <div className="tablewrap"><table className="tbl"><thead><tr><th>Order</th><th>Date</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead>
          <tbody>{c.orders.map((o) => <tr key={o.number}><td><Link className="link-gold" to={`/admin/orders/${o.number}`}>{o.number}</Link></td><td>{formatDate(o.created_at)}</td><td>{formatNaira(o.total)}</td><td><span className={`pill ${o.payment_status}`}>{o.payment_status}</span></td><td><span className={`pill ${o.status}`}>{STATUS_LABEL[o.status]}</span></td></tr>)}</tbody></table></div>
      )}
    </>
  );
}

export function AdminReviews() {
  const [list, setList] = useState(null);
  const [filter, setFilter] = useState('');
  const { showToast } = useUI();
  const load = () => api.get(`/api/admin/reviews${filter ? `?status=${filter}` : ''}`).then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, [filter]); // eslint-disable-line react-hooks/exhaustive-deps
  const setStatus = async (r, status) => { try { await api.put(`/api/admin/reviews/${r.id}`, { status }); showToast(status === 'approved' ? 'Review approved' : 'Review hidden'); load(); } catch (e) { showToast(e.message, 'error'); } };
  const remove = async (r) => { if (!window.confirm('Delete this review permanently?')) return; try { await api.del(`/api/admin/reviews/${r.id}`); load(); } catch (e) { showToast(e.message, 'error'); } };
  return (
    <>
      <div className={styles.top}><h1>Reviews</h1></div>
      <div className={styles.tabs}>{[['', 'All'], ['pending', 'Pending'], ['approved', 'Approved']].map(([k, l]) => <button key={k} className={`btn btn-sm ${filter === k ? 'btn-gold' : 'btn-line'}`} onClick={() => { setList(null); setFilter(k); }}>{l}</button>)}</div>
      {!list ? <div className="spinner" /> : list.length === 0 ? <div className="empty"><h3>No reviews here</h3></div> : (
        <div className="card">{list.map((r) => (
          <div key={r.id} className={styles.review}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Stars value={r.rating} /><b>{r.name}</b>{r.verified ? <span className="pill green">Verified buyer</span> : null}</span>
              <span className={`pill ${r.status}`}>{r.status}</span>
            </div>
            <span className="muted" style={{ fontSize: '0.82rem' }}>{r.product_name} · {formatDate(r.created_at)}</span>
            {r.title && <b>{r.title}</b>}<p className="muted">{r.body}</p>
            <div style={{ display: 'flex', gap: 8 }}>
              {r.status !== 'approved' ? <button className="btn btn-gold btn-sm" onClick={() => setStatus(r, 'approved')}>Approve</button> : <button className="btn btn-line btn-sm" onClick={() => setStatus(r, 'pending')}>Hide</button>}
              <button className="btn btn-danger btn-sm" onClick={() => remove(r)}>Delete</button>
            </div>
          </div>
        ))}</div>
      )}
    </>
  );
}

export function AdminMessages() {
  const [list, setList] = useState(null);
  const { showToast } = useUI();
  const load = () => api.get('/api/admin/messages').then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, []);
  const remove = async (m) => { try { await api.del(`/api/admin/messages/${m.id}`); load(); } catch (e) { showToast(e.message, 'error'); } };
  return (
    <>
      <div className={styles.top}><h1>Messages</h1></div>
      {!list ? <div className="spinner" /> : list.length === 0 ? <div className="empty"><h3>No messages yet</h3><p>Messages from your contact form appear here.</p></div> : (
        <div className="card">{list.map((m) => (
          <div key={m.id} className={styles.review}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}><b>{m.name || 'Customer'} · <a className="link-gold" href={`mailto:${m.email}`}>{m.email}</a></b><span className="muted" style={{ fontSize: '0.82rem' }}>{formatDate(m.created_at)}</span></div>
            <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>{m.message}</p>
            <div><button className="btn btn-danger btn-sm" onClick={() => remove(m)}>Delete</button></div>
          </div>
        ))}</div>
      )}
    </>
  );
}
