import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import styles from "./Loader.module.css";

export default function Loader() {
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(() => {
    try { return sessionStorage.getItem("cg_intro") === "1"; } catch { return false; }
  });

  useEffect(() => {
    if (done) return undefined;
    try { sessionStorage.setItem("cg_intro", "1"); } catch { /* private mode */ }
    const interval = setInterval(() => {
      setProgress((p) => {
        const next = Math.min(100, p + Math.random() * 20 + 8);
        if (next >= 100) { clearInterval(interval); setTimeout(() => setDone(true), 350); }
        return next;
      });
    }, 150);
    return () => clearInterval(interval);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AnimatePresence>
      {!done && (
        <motion.div className={styles.loader} exit={{ y: "-100%", transition: { duration: 0.8, ease: [0.65, 0, 0.35, 1] } }}>
          <div className={styles.center}>
            <motion.img
              src="/logo.jpeg" alt="Celeb Geng" className={styles.logoImg}
              initial={{ opacity: 0, scale: 0.85, rotate: -3 }} animate={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            />
            <div className={styles.barTrack}>
              <motion.div className={styles.barFill} animate={{ width: `${progress}%` }} transition={{ ease: "easeOut", duration: 0.3 }} />
            </div>
            <span className={styles.percent}>{Math.floor(progress)}%</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
