import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { HiOutlineArrowRight, HiOutlineLocationMarker, HiOutlineMail, HiOutlinePhone, HiOutlineClock } from 'react-icons/hi';
import MagneticButton from '../../components/MagneticButton/MagneticButton';
import Marquee from '../../components/Marquee/Marquee';
import ProductCard from '../../components/ProductCard/ProductCard';
import ContactForm from '../../components/ContactForm/ContactForm';
import Stars from '../../components/Stars/Stars';
import { SocialLinks } from '../../components/Footer/Footer';
import { useSettings } from '../../context/SettingsContext';
import { useUI } from '../../context/UIContext';
import { api, formatDate } from '../../lib/api';
import { fadeUp, staggerContainer, lineReveal } from '../../animations/variants';
import styles from './Home.module.css';

gsap.registerPlugin(ScrollTrigger);
const headline = ['Fame.', 'Loyalty.', 'Respect.'];

export default function Home() {
  const heroRef = useRef(null);
  const logoRef = useRef(null);
  const { store } = useSettings();
  const { setCursor, resetCursor } = useUI();
  const [products, setProducts] = useState(null);
  const [collections, setCollections] = useState([]);
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    api.get('/api/products?limit=8').then(setProducts).catch(() => setProducts([]));
    api.get('/api/collections').then(setCollections).catch(() => {});
    api.get('/api/reviews').then(setReviews).catch(() => {});
  }, []);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(logoRef.current, { scale: 0.8, opacity: 0, rotate: -4 }, { scale: 1, opacity: 1, rotate: 0, duration: 1.4, ease: 'power3.out', delay: 1.0 });
      gsap.to(logoRef.current, { yPercent: 10, ease: 'none', scrollTrigger: { trigger: heroRef.current, start: 'top top', end: 'bottom top', scrub: true } });
      const onMove = (e) => {
        const x = (e.clientX / window.innerWidth - 0.5) * 2, y = (e.clientY / window.innerHeight - 0.5) * 2;
        gsap.to(logoRef.current, { x: x * 14, y: y * 10, duration: 0.8, ease: 'power2.out' });
      };
      const el = heroRef.current;
      el.addEventListener('mousemove', onMove);
      return () => el.removeEventListener('mousemove', onMove);
    }, heroRef);
    return () => ctx.revert();
  }, []);

  const hover = { onMouseEnter: () => setCursor('hover'), onMouseLeave: resetCursor };

  return (
    <div>
      {/* BRAND / HERO */}
      <section className={styles.hero} ref={heroRef}>
        <div className={styles.glow} />
        <div className={`container ${styles.heroInner}`}>
          <div className={styles.heroText}>
            <span className="eyebrow">New drop · Oversized fits</span>
            <h1 className={styles.title}>
              {headline.map((l, i) => (
                <span key={l} className={styles.mask}>
                  <motion.span custom={i + 3} variants={lineReveal} initial="hidden" animate="show" className={i === 1 ? styles.gold : ''} style={{ display: 'block' }}>{l}</motion.span>
                </span>
              ))}
            </h1>
            <p className={styles.sub}>Streetwear for the loud. Heavyweight oversized tees, crowned headwear and graphics that say it before you do.</p>
            <div className={styles.cta}>
              <MagneticButton as="a" to="/shop" onClick={(e) => { e.preventDefault(); document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' }); }}>Shop the drop <HiOutlineArrowRight style={{ marginLeft: 8 }} /></MagneticButton>
              <Link to="/collections" className="btn btn-line" {...hover}>Collections</Link>
            </div>
          </div>
          <img ref={logoRef} src="/logo.jpeg" alt="Celeb Geng — Fame, Loyalty, Respect" className={styles.heroLogo} style={{ opacity: 0 }} />
        </div>
      </section>

      <Marquee items={['Celeb Geng', 'Fame', 'Loyalty', 'Respect', 'Oversized fits', 'Made for the street']} />

      {/* COLLECTIONS */}
      <section className={styles.section} id="collections">
        <div className="container">
          <motion.div initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.3 }} variants={fadeUp} className={styles.head}>
            <div><span className="eyebrow">Collections</span><h2>Pick your lane</h2></div>
            <Link to="/collections" className="link-gold" {...hover}>All collections →</Link>
          </motion.div>
          {collections.length === 0 ? <p className="muted">Collections are on the way.</p> : (
            <motion.div className={styles.collections} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.15 }} variants={staggerContainer(0.1)}>
              {collections.slice(0, 3).map((c) => (
                <motion.div key={c.id} variants={fadeUp}>
                  <Link to={`/shop?collection=${c.slug}`} className={styles.collection} onMouseEnter={() => setCursor('text', 'Shop')} onMouseLeave={resetCursor}>
                    <div className={styles.collectionImg} style={{ backgroundImage: c.image ? `url(${c.image})` : undefined }} />
                    <div className={styles.collectionLabel}><h3>{c.name}</h3><span>{c.product_count} {c.product_count === 1 ? 'piece' : 'pieces'}</span></div>
                  </Link>
                </motion.div>
              ))}
            </motion.div>
          )}
        </div>
      </section>

      {/* PRODUCTS */}
      <section className={styles.section} id="products">
        <div className="container">
          <motion.div initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.3 }} variants={fadeUp} className={styles.head}>
            <div><span className="eyebrow">The drop</span><h2>Featured pieces</h2></div>
            <Link to="/shop" className="link-gold" {...hover}>Shop everything →</Link>
          </motion.div>
          {products === null ? <div className="spinner" /> : products.length === 0 ? <p className="muted">New products dropping soon.</p> : (
            <motion.div className={styles.products} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.1 }} variants={staggerContainer(0.08)}>
              {products.map((p) => <ProductCard key={p.id} product={p} />)}
            </motion.div>
          )}
        </div>
      </section>

      {/* ABOUT */}
      <section className={`${styles.section} ${styles.aboutBand}`} id="about">
        <div className={`container ${styles.about}`}>
          <motion.div initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.3 }} variants={fadeUp}>
            <span className="eyebrow">About the brand</span>
            <h2>Built on <span className={styles.gold}>fame, loyalty</span> and respect.</h2>
            <p>Celeb Geng is more than a label — it is a crew. We make oversized, heavyweight streetwear for people who move with confidence and keep their circle tight.</p>
            <p>Every piece carries the crown: a reminder that you earn your place by how you show up for your people.</p>
            <Link to="/about" className="btn btn-line" style={{ marginTop: 10 }} {...hover}>Our story</Link>
          </motion.div>
          <motion.div className={styles.values} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.2 }} variants={staggerContainer(0.12)}>
            {[['Fame', 'Be seen. Bold graphics and fits that turn heads.'], ['Loyalty', 'Ride for your people. Community over everything.'], ['Respect', 'Quality you can feel — heavyweight fabric, clean finish.']].map(([t, d], i) => (
              <motion.div key={t} variants={fadeUp} className={styles.value}><span>0{i + 1}</span><div><h3>{t}</h3><p>{d}</p></div></motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* REVIEWS */}
      <section className={styles.section} id="reviews">
        <div className="container">
          <motion.div initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.3 }} variants={fadeUp} className={styles.head}>
            <div><span className="eyebrow">Reviews</span><h2>What the gang says</h2></div>
          </motion.div>
          {reviews.length === 0 ? (
            <div className="card center"><h3>No reviews yet</h3><p className="muted">Bought something? Leave a review on the product page and it will show up here once approved.</p></div>
          ) : (
            <motion.div className={styles.reviews} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.1 }} variants={staggerContainer(0.08)}>
              {reviews.map((r) => (
                <motion.figure key={r.id} variants={fadeUp} className={styles.review}>
                  <Stars value={r.rating} />
                  {r.title && <h3>{r.title}</h3>}
                  <blockquote>{r.body}</blockquote>
                  <figcaption>
                    <strong>{r.name}</strong>{r.verified ? <span className={styles.verified}>Verified buyer</span> : null}
                    <Link to={`/product/${r.product_slug}`} className="muted">{r.product_name} · {formatDate(r.created_at)}</Link>
                  </figcaption>
                </motion.figure>
              ))}
            </motion.div>
          )}
        </div>
      </section>

      {/* CONTACT */}
      <section className={styles.section} id="contact">
        <div className={`container ${styles.contact}`}>
          <motion.div initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.3 }} variants={fadeUp}>
            <span className="eyebrow">Contact</span>
            <h2>Talk to us</h2>
            <p className="muted" style={{ margin: '14px 0 24px' }}>Questions about an order, sizing or a collab? Drop a message.</p>
            <ul className={styles.info}>
              {store.email && <li><HiOutlineMail /> <a href={`mailto:${store.email}`}>{store.email}</a></li>}
              {store.phone && <li><HiOutlinePhone /> <a href={`tel:${store.phone}`}>{store.phone}</a></li>}
              {store.address && <li><HiOutlineLocationMarker /> {store.address}</li>}
              {store.hours && <li><HiOutlineClock /> {store.hours}</li>}
            </ul>
          </motion.div>
          <div className="card"><ContactForm /></div>
        </div>
      </section>

      {/* SOCIAL */}
      <section className={`${styles.section} ${styles.socialBand}`} id="social">
        <div className="container center">
          <span className="eyebrow">Follow the gang</span>
          <h2 style={{ fontSize: 'clamp(2rem, 6vw, 4rem)', textTransform: 'uppercase', margin: '10px 0 24px' }}>@celebgeng</h2>
          <div style={{ display: 'flex', justifyContent: 'center' }}><SocialLinks /></div>
        </div>
      </section>
    </div>
  );
}
