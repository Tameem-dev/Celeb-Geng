import { useRef } from 'react';
import { motion } from 'framer-motion';
import styles from './MagneticButton.module.css';

export default function MagneticButton({ children, onClick, variant = 'primary', as = 'button', to, className = '', type = 'button' }) {
  const ref = useRef(null);

  const handleMouseMove = (e) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    el.style.transform = `translate(${x * 0.25}px, ${y * 0.35}px)`;
  };

  const handleMouseLeave = () => {
    if (ref.current) ref.current.style.transform = 'translate(0,0)';
  };

  const handleClick = (e) => {
    const el = ref.current;
    if (el) {
      const ripple = document.createElement('span');
      ripple.className = styles.ripple;
      const rect = el.getBoundingClientRect();
      ripple.style.left = `${e.clientX - rect.left}px`;
      ripple.style.top = `${e.clientY - rect.top}px`;
      el.appendChild(ripple);
      setTimeout(() => ripple.remove(), 650);
    }
    onClick?.(e);
  };

  const Comp = as === 'a' ? motion.a : motion.button;

  return (
    <Comp
      ref={ref}
      type={as === 'button' ? type : undefined}
      href={as === 'a' ? to : undefined}
      className={`${styles.btn} ${styles[variant]} ${className}`}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
      whileTap={{ scale: 0.94 }}
    >
      <span className={styles.label}>{children}</span>
    </Comp>
  );
}
