import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext';
import { getWishlistIds, addToWishlist as apiAdd, removeFromWishlist as apiRemove } from '../api/wishlist.js';

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  const { user } = useAuth();
  const [ids, setIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const pending = useRef(new Set());

  useEffect(() => {
    if (!user) { setIds(new Set()); setLoading(false); return; }
    setLoading(true);
    getWishlistIds()
      .then(list => setIds(new Set(list)))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  const isWishlisted = useCallback((productId) => ids.has(productId), [ids]);

  const toggle = useCallback(async (productId) => {
    if (!user) return false;
    if (pending.current.has(productId)) return false; // reject concurrent toggle
    pending.current.add(productId);

    try {
      // Read current state via functional update to avoid stale closure
      let wasWishlisted;
      setIds(prev => {
        wasWishlisted = prev.has(productId);
        const next = new Set(prev);
        if (wasWishlisted) next.delete(productId);
        else next.add(productId);
        return next;
      });

      // Wait a tick for wasWishlisted to be assigned
      await (wasWishlisted ? apiRemove(productId) : apiAdd(productId));
    } catch {
      // Revert on error
      setIds(prev => {
        const next = new Set(prev);
        if (prev.has(productId)) next.delete(productId);
        else next.add(productId);
        return next;
      });
    } finally {
      pending.current.delete(productId);
    }
    return true;
  }, [user]);

  return (
    <WishlistContext.Provider value={{ ids, isWishlisted, toggle, count: ids.size, loading }}>
      {children}
    </WishlistContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider');
  return ctx;
}
