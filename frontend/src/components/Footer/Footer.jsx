import { Link } from 'react-router-dom';
import { FiInstagram, FiTwitter, FiYoutube, FiFacebook } from 'react-icons/fi';
import { FaTiktok, FaWhatsapp } from 'react-icons/fa';
import { useSettings } from '../../context/SettingsContext';
import styles from './Footer.module.css';

export const socialIcons = {
  instagram: [FiInstagram, 'Instagram'], tiktok: [FaTiktok, 'TikTok'], twitter: [FiTwitter, 'X / Twitter'],
  facebook: [FiFacebook, 'Facebook'], youtube: [FiYoutube, 'YouTube'], whatsapp: [FaWhatsapp, 'WhatsApp'],
};
export const socialHref = (k, v) => (k === 'whatsapp' && !/^https?:/.test(v) ? `https://wa.me/${v.replace(/\D/g, '')}` : v);

export function SocialLinks({ className = '' }) {
  const { social } = useSettings();
  const active = Object.entries(social || {}).filter(([k, v]) => v && socialIcons[k]);
  if (!active.length) return <p className="muted" style={{ fontSize: '0.85rem' }}>Follow us — socials coming soon.</p>;
  return (
    <div className={`${styles.social} ${className}`}>
      {active.map(([k, v]) => {
        const [Icon, label] = socialIcons[k];
        return <a key={k} href={socialHref(k, v)} target="_blank" rel="noreferrer" aria-label={label}><Icon /></a>;
      })}
    </div>
  );
}

export default function Footer() {
  const { store } = useSettings();
  return (
    <footer className={styles.footer}>
      <div className="container">
        <div className={styles.grid}>
          <div className={styles.brandCol}>
            <img src="/logo.jpeg" alt="Celeb Geng" className={styles.logoImg} />
            <p>{store.tagline}. Streetwear for people who walk in like they own the room.</p>
            <SocialLinks />
          </div>
          <div>
            <h4>Shop</h4>
            <ul>
              <li><Link to="/shop">All products</Link></li>
              <li><Link to="/collections">Collections</Link></li>
              <li><Link to="/cart">Cart</Link></li>
            </ul>
          </div>
          <div>
            <h4>Account</h4>
            <ul>
              <li><Link to="/account">My orders</Link></li>
              <li><Link to="/login">Login</Link></li>
              <li><Link to="/register">Create account</Link></li>
            </ul>
          </div>
          <div>
            <h4>Contact</h4>
            <ul className={styles.contact}>
              {store.email && <li><a href={`mailto:${store.email}`}>{store.email}</a></li>}
              {store.phone && <li><a href={`tel:${store.phone}`}>{store.phone}</a></li>}
              {store.address && <li>{store.address}</li>}
              <li><Link to="/contact">Send a message →</Link></li>
            </ul>
          </div>
        </div>
        <div className={styles.bottom}>
          <span>© {new Date().getFullYear()} {store.name}. All rights reserved.</span>
          <span className={styles.motto}>Fame · Loyalty · Respect</span>
        </div>
      </div>
    </footer>
  );
}
