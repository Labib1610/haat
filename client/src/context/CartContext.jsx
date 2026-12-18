import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';

const CartContext = createContext(null);
const EMPTY = { items: [], sellers: [], count: 0, subtotal: 0, shipping: 0, savings: 0, total: 0, can_checkout: false };

export function CartProvider({ children }) {
  const { user } = useAuth();
  const [cart, setCart] = useState(EMPTY);

  const refresh = useCallback(async () => {
    if (!user) return setCart(EMPTY);
    try { setCart(await api.get('/cart')); } catch { /* ignore */ }
  }, [user]);

  useEffect(() => { refresh(); }, [refresh]);

  const run = useCallback(async (fn, success) => {
    try {
      const next = await fn();
      setCart(next);
      if (success) toast.success(success);
      return true;
    } catch (e) {
      toast.error(e.message);
      return false;
    }
  }, []);

  const value = {
    cart,
    refresh,
    add: (productId, quantity = 1) => run(() => api.post('/cart/items', { productId, quantity }), 'Added to cart'),
    update: (itemId, quantity) => run(() => api.patch(`/cart/items/${itemId}`, { quantity })),
    remove: (itemId) => run(() => api.del(`/cart/items/${itemId}`), 'Removed from cart'),
    addDeal: (offerId) => run(() => api.post(`/cart/deals/${offerId}`), 'Deal added to cart'),
  };
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => useContext(CartContext);
