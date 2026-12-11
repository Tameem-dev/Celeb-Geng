import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { api } from '../../lib/api';
import { fadeUp, staggerContainer } from '../../animations/variants';
import { useUI } from '../../context/UIContext';
import styles from './Collections.module.css';

export default function Collections() {
  const [list, setList] = useState(null);
  const { setCursor, resetCursor } = useUI();
  useEffect(() => { api.get('/api/collections').then(setList).catch(() => setList([])); }, []);
  return (
    <div className="page">
      <div className="container">
        <span className="eyebrow">Collections</span>
        <h1>Pick your lane</h1>
        {list === null ? <div className="spinner" /> : list.length === 0 ? <div className="empty"><h3>No collections yet</h3></div> : (
          <motion.div className={styles.grid} initial="hidden" animate="show" variants={staggerContainer(0.1)}>
            {list.map((c) => (
              <motion.div key={c.id} variants={fadeUp}>
                <Link to={`/shop?collection=${c.slug}`} className={styles.card} onMouseEnter={() => setCursor('text', 'Shop')} onMouseLeave={resetCursor}>
                  <div className={styles.img} style={{ backgroundImage: c.image ? `url(${c.image})` : undefined }} />
                  <div className={styles.label}><h3>{c.name}</h3><p>{c.description}</p><span>{c.product_count} {c.product_count === 1 ? 'piece' : 'pieces'} →</span></div>
                </Link>
              </motion.div>
            ))}
          </motion.div>
        )}
      </div>
    </div>
  );
}
