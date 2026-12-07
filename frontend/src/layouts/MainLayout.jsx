import { Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Navbar from '../components/Navbar/Navbar';
import Footer from '../components/Footer/Footer';
import CartDrawer from '../components/CartDrawer/CartDrawer';
import ScrollProgress from '../components/ScrollProgress/ScrollProgress';
import ScrollToTop from '../components/ScrollToTop';
import { pageTransition } from '../animations/variants';

export default function MainLayout() {
  const location = useLocation();
  return (
    <>
      <ScrollToTop />
      <ScrollProgress />
      <Navbar />
      <AnimatePresence mode="wait">
        <motion.main key={location.pathname} initial="initial" animate="animate" exit="exit" variants={pageTransition}>
          <Outlet />
        </motion.main>
      </AnimatePresence>
      <Footer />
      <CartDrawer />
    </>
  );
}
