import { createContext, useContext, useEffect, useMemo, useReducer } from 'react';

const CartContext = createContext(null);
const KEY = 'cg_cart_v1';

function load() {
  try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch { return []; }
}

// item: { variantId, productId, slug, name, image, size, color, price, qty, max }
function reducer(state, a) {
  switch (a.type) {
    case 'ADD': {
      const ex = state.find((i) => i.variantId === a.item.variantId);
      if (ex) return state.map((i) => (i.variantId === ex.variantId ? { ...i, max: a.item.max, qty: Math.min(a.item.max, i.qty + a.item.qty) } : i));
      return [...state, { ...a.item, qty: Math.min(a.item.max, a.item.qty) }];
    }
    case 'REMOVE': return state.filter((i) => i.variantId !== a.variantId);
    case 'QTY': return state.map((i) => (i.variantId === a.variantId ? { ...i, qty: Math.max(1, Math.min(i.max, a.qty)) } : i));
    case 'CLEAR': return [];
    default: return state;
  }
}

export function CartProvider({ children }) {
  const [items, dispatch] = useReducer(reducer, undefined, load);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* storage full or blocked */ }
  }, [items]);

  const value = useMemo(() => ({
    items,
    count: items.reduce((s, i) => s + i.qty, 0),
    subtotal: items.reduce((s, i) => s + i.price * i.qty, 0),
    addItem: (item) => dispatch({ type: 'ADD', item }),
    removeItem: (variantId) => dispatch({ type: 'REMOVE', variantId }),
    setQty: (variantId, qty) => dispatch({ type: 'QTY', variantId, qty }),
    clear: () => dispatch({ type: 'CLEAR' }),
  }), [items]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => useContext(CartContext);
