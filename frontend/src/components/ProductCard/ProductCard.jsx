import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HiStar } from 'react-icons/hi';
import { useUI } from '../../context/UIContext';
import { formatNaira } from '../../lib/api';
import { staggerItem } from '../../animations/variants';
import styles from './ProductCard.module.css';

export default function ProductCard({ product }) {
  const ref = useRef(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const { setCursor, resetCursor } = useUI();
  const soldOut = product.stock <= 0;

  const onMove = (e) => {
    const r = ref.current.getBoundingClientRect();
    setTilt({ rx: ((e.clientY - r.top) / r.height - 0.5) * -7, ry: ((e.clientX - r.left) / r.width - 0.5) * 9 });
  };

  return (
    <motion.div className={styles.card} variants={staggerItem}>
      <Link to={`/product/${product.slug}`} onMouseEnter={() => setCursor('text', 'View')} onMouseLeave={resetCursor}>
        <div ref={ref} className={styles.frame} onMouseMove={onMove} onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
          style={{ transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)` }}>
          {product.images[0] ? <img src={product.images[0]} alt={product.name} loading="lazy" className={styles.imgFront} /> : <div className={styles.noImg}>CG</div>}
          {product.images[1] && <img src={product.images[1]} alt="" loading="lazy" className={styles.imgBack} />}
          {soldOut ? <span className={`${styles.badge} ${styles.sold}`}>Sold out</span> : product.tag && <span className={styles.badge}>{product.tag}</span>}
        </div>
        <div className={styles.info}>
          <div className={styles.top}>
            <h3>{product.name}</h3>
            <div className={styles.colors}>{product.colors.slice(0, 5).map((c) => <span key={c.name} title={c.name} style={{ background: c.hex }} />)}</div>
          </div>
          <div className={styles.priceRow}>
            <span className={styles.price}>{formatNaira(product.price)}</span>
            {product.compare_at > product.price && <span className={styles.old}>{formatNaira(product.compare_at)}</span>}
            {product.review_count > 0 && <span className={styles.rating}><HiStar /> {product.rating}</span>}
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
