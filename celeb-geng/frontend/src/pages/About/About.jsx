import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { fadeUp, staggerContainer } from '../../animations/variants';

const values = [
  ['Fame', 'Be seen. Our graphics and silhouettes are made to stand out in any room.'],
  ['Loyalty', 'Celeb Geng is a crew. We build for the people who ride with us.'],
  ['Respect', 'Heavyweight fabrics, clean prints and a finish that earns it.'],
];

export default function About() {
  return (
    <div className="page">
      <div className="container">
        <span className="eyebrow">About</span>
        <h1>The crew behind the crown</h1>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 40, alignItems: 'center', marginBottom: 70 }}>
          <motion.img initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8 }} src="/logo.jpeg" alt="Celeb Geng" style={{ width: '100%', maxWidth: 480, mixBlendMode: 'lighten', margin: '0 auto' }} />
          <div style={{ fontSize: '1.05rem', color: 'var(--c-white-dim)', display: 'grid', gap: 16 }}>
            <p>Celeb Geng is a streetwear brand built around one idea: confidence is a team sport. We design oversized, heavyweight pieces for people who walk in like they own the room — and bring their circle with them.</p>
            <p>From the crowned CG crest to the loud back prints, every drop is made to be worn, photographed and remembered. We keep runs small, quality high and the culture first.</p>
            <div><Link to="/shop" className="btn btn-gold">Shop the collection</Link></div>
          </div>
        </div>
        <motion.div className="grid-3" initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.2 }} variants={staggerContainer(0.12)}>
          {values.map(([t, d], i) => (
            <motion.div key={t} variants={fadeUp} className="card">
              <span className="eyebrow">0{i + 1}</span>
              <h3 style={{ fontSize: '1.8rem', textTransform: 'uppercase', margin: '10px 0' }}>{t}</h3>
              <p className="muted">{d}</p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </div>
  );
}
