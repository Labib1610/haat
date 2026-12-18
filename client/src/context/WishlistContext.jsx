// Saved items: a set of product ids, so every heart button knows its state instantly.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  const { user } = useAuth();
  const [ids, setIds] = useState(new Set());
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) return setIds(new Set());
    api.get('/wishlist/ids').then((d) => setIds(new Set(d.ids))).catch(() => {});
  }, [user]);

  const toggle = useCallback(async (productId) => {
    if (!user) { navigate('/login'); return; }
    try {
      const { wished } = await api.post(`/wishlist/${productId}`);
      setIds((prev) => { const next = new Set(prev); wished ? next.add(productId) : next.delete(productId); return next; });
      toast.success(wished ? 'Saved. We will tell you if the price drops.' : 'Removed from saved items');
    } catch (e) { toast.error(e.message); }
  }, [user, navigate]);

  return <WishlistContext.Provider value={{ ids, toggle, has: (id) => ids.has(id) }}>{children}</WishlistContext.Provider>;
}

export const useWishlist = () => useContext(WishlistContext);
