import styles from './Marquee.module.css';

export default function Marquee({ items, speed = 28 }) {
  return (
    <div className={styles.marquee}>
      <div className={styles.track} style={{ animationDuration: `${speed}s` }}>
        {[...items, ...items].map((item, i) => (
          <span key={i} className={styles.item}>
            {item} <span className={styles.dot}>•</span>
          </span>
        ))}
      </div>
    </div>
  );
}
