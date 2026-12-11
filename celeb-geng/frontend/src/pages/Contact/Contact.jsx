import { HiOutlineLocationMarker, HiOutlineMail, HiOutlinePhone, HiOutlineClock } from 'react-icons/hi';
import ContactForm from '../../components/ContactForm/ContactForm';
import { SocialLinks } from '../../components/Footer/Footer';
import { useSettings } from '../../context/SettingsContext';

export default function Contact() {
  const { store } = useSettings();
  const rows = [[HiOutlineMail, store.email, `mailto:${store.email}`], [HiOutlinePhone, store.phone, `tel:${store.phone}`], [HiOutlineLocationMarker, store.address], [HiOutlineClock, store.hours]].filter((r) => r[1]);
  return (
    <div className="page">
      <div className="container">
        <span className="eyebrow">Contact</span>
        <h1>Talk to us</h1>
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <div>
            <p className="muted" style={{ marginBottom: 26, maxWidth: 440 }}>Questions about an order, sizing, wholesale or collabs? Send a message and we will reply as soon as we can.</p>
            <ul style={{ display: 'grid', gap: 16, marginBottom: 30 }}>
              {rows.map(([Icon, text, href], i) => <li key={i} style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Icon style={{ color: 'var(--c-accent)', fontSize: '1.25rem' }} />{href ? <a href={href}>{text}</a> : text}</li>)}
            </ul>
            <SocialLinks />
          </div>
          <div className="card"><ContactForm /></div>
        </div>
      </div>
    </div>
  );
}
