import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { HiOutlineViewGrid, HiOutlineTag, HiOutlineCollection, HiOutlineClipboardList, HiOutlineUsers, HiOutlineStar, HiOutlineMail, HiOutlineCog, HiOutlineMenu } from 'react-icons/hi';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import styles from './Admin.module.css';

const items = [
  ['/admin', 'Dashboard', HiOutlineViewGrid, true],
  ['/admin/orders', 'Orders', HiOutlineClipboardList],
  ['/admin/products', 'Products', HiOutlineTag],
  ['/admin/collections', 'Collections', HiOutlineCollection],
  ['/admin/customers', 'Customers', HiOutlineUsers],
  ['/admin/reviews', 'Reviews', HiOutlineStar],
  ['/admin/messages', 'Messages', HiOutlineMail],
  ['/admin/settings', 'Payment & delivery', HiOutlineCog],
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => { document.body.classList.add('admin'); return () => document.body.classList.remove('admin'); }, []);
  useEffect(() => { setOpen(false); api.get('/api/admin/stats').then((s) => setPending(s.pendingReviews)).catch(() => {}); }, [location.pathname]);

  return (
    <div className={styles.shell}>
      <aside className={`${styles.side} ${open ? styles.open : ''}`}>
        <Link to="/admin" className={styles.brand}><img src="/logo.jpeg" alt="" /><div>CELEB GENG<small>ADMIN</small></div></Link>
        <nav className={styles.nav}>
          {items.map(([to, label, Icon, end]) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? styles.active : '')}>
              <Icon /> {label}{label === 'Reviews' && pending > 0 && <span className={styles.count}>{pending}</span>}
            </NavLink>
          ))}
        </nav>
        <div className={styles.sideFoot}>
          <p className="muted" style={{ fontSize: '0.78rem', padding: '0 6px', wordBreak: 'break-all' }}>{user.email}</p>
          <Link to="/" className="btn btn-line btn-sm">View store</Link>
          <button className="btn btn-danger btn-sm" onClick={() => { logout(); navigate('/'); }}>Log out</button>
        </div>
      </aside>
      <main className={styles.main}>
        <button className={`btn btn-line btn-sm ${styles.menuBtn}`} style={{ marginBottom: 16 }} onClick={() => setOpen(!open)}><HiOutlineMenu /> Menu</button>
        <Outlet />
      </main>
    </div>
  );
}
