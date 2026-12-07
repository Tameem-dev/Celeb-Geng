import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

const UIContext = createContext(null);

export function UIProvider({ children }) {
  const [cartOpen, setCartOpen] = useState(false);
  const [cursorVariant, setCursorVariant] = useState('default');
  const [cursorText, setCursorText] = useState('');
  const [toast, setToast] = useState(null);
  const timer = useRef();

  const showToast = useCallback((message, type = 'ok') => {
    setToast({ message, type });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const value = useMemo(() => ({
    cartOpen,
    openCart: () => setCartOpen(true),
    closeCart: () => setCartOpen(false),
    cursorVariant,
    cursorText,
    setCursor: (variant, text = '') => { setCursorVariant(variant); setCursorText(text); },
    resetCursor: () => { setCursorVariant('default'); setCursorText(''); },
    toast,
    showToast,
  }), [cartOpen, cursorVariant, cursorText, toast, showToast]);

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export const useUI = () => useContext(UIContext);
