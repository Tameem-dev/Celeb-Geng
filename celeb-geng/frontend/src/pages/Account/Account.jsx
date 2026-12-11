import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { api, formatNaira, formatDate, STATUS_LABEL } from '../../lib/api';

export default function Account() {
  const { user, logout, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('orders');
  const tabs = [['orders', 'Orders'], ['profile', 'Profile'], ['security', 'Password']];
  return (
    <div className="page">
      <div className="container">
        <span className="eyebrow">My account</span>
        <h1>Hi, {user.name.split(' ')[0]}</h1>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 28, alignItems: 'center' }}>
          {tabs.map(([k, l]) => <button key={k} className={`btn btn-sm ${tab === k ? 'btn-gold' : 'btn-line'}`} onClick={() => setTab(k)}>{l}</button>)}
          {isAdmin && <Link to="/admin" className="btn btn-sm btn-line">Admin dashboard</Link>}
          <button className="btn btn-sm btn-danger" style={{ marginLeft: 'auto' }} onClick={() => { logout(); navigate('/'); }}>Log out</button>
        </div>
        {tab === 'orders' && <Orders />}
        {tab === 'profile' && <Profile />}
        {tab === 'security' && <Security />}
      </div>
    </div>
  );
}

function Orders() {
  const [orders, setOrders] = useState(null);
  useEffect(() => { api.get('/api/orders').then(setOrders).catch(() => setOrders([])); }, []);
  if (!orders) return <div className="spinner" />;
  if (!orders.length) return <div className="empty"><h3>No orders yet</h3><p>When you order, it will show up here with live tracking.</p><Link to="/shop" className="btn btn-gold" style={{ marginTop: 16 }}>Start shopping</Link></div>;
  return (
    <div className="tablewrap">
      <table className="tbl cards">
        <thead><tr><th>Order</th><th>Date</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th /></tr></thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.number}>
              <td><b>{o.number}</b></td><td data-label="Date">{formatDate(o.created_at)}</td>
              <td data-label="Items">{o.items.reduce((s, i) => s + i.qty, 0)}</td><td data-label="Total">{formatNaira(o.total)}</td>
              <td data-label="Payment"><span className={`pill ${o.payment_status}`}>{o.payment_status}</span></td>
              <td data-label="Status"><span className={`pill ${o.status}`}>{STATUS_LABEL[o.status]}</span></td>
              <td><Link className="link-gold" to={`/account/orders/${o.number}`}>Track →</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Profile() {
  const { user, setUser } = useAuth();
  const { showToast } = useUI();
  const [f, setF] = useState({ name: user.name, phone: user.phone || '' });
  const [err, setErr] = useState('');
  const save = async (e) => {
    e.preventDefault(); setErr('');
    try { setUser((await api.put('/api/auth/me', f)).user); showToast('Profile saved'); } catch (x) { setErr(x.message); }
  };
  return (
    <form className="card" style={{ maxWidth: 520 }} onSubmit={save}>
      {err && <div className="err">{err}</div>}
      <label className="field"><span>Email</span><input className="input" value={user.email} disabled /></label>
      <label className="field"><span>Full name</span><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label>
      <label className="field"><span>Phone</span><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
      <button className="btn btn-gold">Save changes</button>
    </form>
  );
}

function Security() {
  const { showToast } = useUI();
  const [f, setF] = useState({ current: '', password: '' });
  const [err, setErr] = useState('');
  const save = async (e) => {
    e.preventDefault(); setErr('');
    try { await api.put('/api/auth/password', f); setF({ current: '', password: '' }); showToast('Password updated'); } catch (x) { setErr(x.message); }
  };
  return (
    <form className="card" style={{ maxWidth: 520 }} onSubmit={save}>
      {err && <div className="err">{err}</div>}
      <label className="field"><span>Current password</span><input className="input" type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} required /></label>
      <label className="field"><span>New password (min. 8 characters)</span><input className="input" type="password" autoComplete="new-password" minLength={8} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></label>
      <button className="btn btn-gold">Update password</button>
    </form>
  );
}
