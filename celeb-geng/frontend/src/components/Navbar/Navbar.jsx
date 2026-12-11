import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { HiOutlineShoppingBag, HiOutlineUser, HiOutlineMenuAlt4, HiOutlineX } from 'react-icons/hi';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { api } from '../../lib/api';
import styles from './Navbar.module.css';

const links = [
  { to: '/shop', label: 'Shop' },
  { to: '/collections', label: 'Collections', mega: true },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [collections, setCollections] = useState([]);
  const { count } = useCart();
  const { user, isAdmin, logout } = useAuth();
  const { openCart, setCursor, resetCursor } = useUI();
  const location = useLocation();
  const navigate = useNavigate();
  const solid = location.pathname !== '/' || scrolled;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => { api.get('/api/collections').then(setCollections).catch(() => {}); }, []);
  useEffect(() => { setMegaOpen(false); }, [location.pathname]);

  const hover = { onMouseEnter: () => setCursor('hover'), onMouseLeave: resetCursor };
  const mobile = [{ to: '/', label: 'Home' }, ...links, { to: user ? '/account' : '/login', label: user ? 'My account' : 'Login / Sign up' }, ...(isAdmin ? [{ to: '/admin', label: 'Admin dashboard' }] : [])];

  return (
    <>
      <header className={`${styles.nav} ${solid ? styles.scrolled : ''}`}>
        <div className={`container ${styles.inner}`}>
          <Link to="/" className={styles.logo} aria-label="Celeb Geng home">
            <img src="/logo.jpeg" alt="" />
            <span>CELEB GENG</span>
          </Link>

          <nav className={styles.links}>
            {links.map((l) => (
              <div key={l.to} className={styles.linkWrap} onMouseEnter={() => l.mega && collections.length && setMegaOpen(true)} onMouseLeave={() => l.mega && setMegaOpen(false)}>
                <NavLink to={l.to} className={({ isActive }) => `${styles.link} ${isActive ? styles.active : ''}`} {...hover}>
                  {l.label}<span className={styles.underline} />
                </NavLink>
              </div>
            ))}
          </nav>

          <div className={styles.actions}>
            {isAdmin && <Link to="/admin" className={styles.adminLink}>Admin</Link>}
            <Link to={user ? '/account' : '/login'} className={styles.iconBtn} aria-label="Account" {...hover}><HiOutlineUser /></Link>
            <button className={styles.iconBtn} aria-label="Cart" onClick={openCart} {...hover}>
              <HiOutlineShoppingBag />
              {count > 0 && <span className={styles.badge}>{count}</span>}
            </button>
            <button className={`${styles.iconBtn} ${styles.menuBtn}`} aria-label="Menu" onClick={() => setMobileOpen(true)}><HiOutlineMenuAlt4 /></button>
          </div>
        </div>

        <AnimatePresence>
          {megaOpen && (
            <motion.div className={styles.mega} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              onMouseEnter={() => setMegaOpen(true)} onMouseLeave={() => setMegaOpen(false)}>
              <div className={`container ${styles.megaGrid}`}>
                {collections.map((c) => (
                  <Link key={c.id} to={`/shop?collection=${c.slug}`} className={styles.megaItem}>
                    <div className={styles.megaImg} style={{ backgroundImage: c.image ? `url(${c.image})` : undefined }} />
                    <span>{c.name}</span>
                  </Link>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div className={styles.mobileDrawer} initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ duration: 0.45, ease: [0.65, 0, 0.35, 1] }}>
            <div className={styles.mobileHeader}>
              <span className={styles.logo}><img src="/logo.jpeg" alt="" /><span>CELEB GENG</span></span>
              <button onClick={() => setMobileOpen(false)} aria-label="Close menu"><HiOutlineX /></button>
            </div>
            <motion.nav className={styles.mobileLinks} initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.06 } } }}>
              {mobile.map((l) => (
                <motion.div key={l.to + l.label} variants={{ hidden: { opacity: 0, x: 30 }, show: { opacity: 1, x: 0 } }}>
                  <Link to={l.to} onClick={() => setMobileOpen(false)}>{l.label}</Link>
                </motion.div>
              ))}
              {user && (
                <motion.div variants={{ hidden: { opacity: 0, x: 30 }, show: { opacity: 1, x: 0 } }}>
                  <a href="/" onClick={(e) => { e.preventDefault(); logout(); setMobileOpen(false); navigate('/'); }}>Log out</a>
                </motion.div>
              )}
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
