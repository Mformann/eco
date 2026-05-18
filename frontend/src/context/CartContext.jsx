import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import * as cartApi from '../api/cart.js';
import { useAuth } from './AuthContext.jsx';

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [itemCount, setItemCount] = useState(0);
  const [subtotal, setSubtotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const applyCart = useCallback((data) => {
    setItems(Array.isArray(data?.items) ? data.items : []);
    setItemCount(data?.itemCount || 0);
    setSubtotal(data?.subtotal || 0);
    setError(null);
  }, []);

  const fetchCart = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await cartApi.fetchCart();
      applyCart(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load cart');
    } finally {
      setLoading(false);
    }
  }, [applyCart]);

  // Refetch cart on mount and whenever the user logs in or out
  useEffect(() => { fetchCart(); }, [fetchCart, user?.id]);

  const addItem = useCallback(async (payload) => {
    setError(null);
    try {
      const data = await cartApi.addItem(payload);
      applyCart(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to add item to cart');
      throw err;
    }
  }, [applyCart]);

  const updateItem = useCallback(async (itemId, quantity) => {
    setError(null);
    try {
      const data = await cartApi.updateItem(itemId, quantity);
      applyCart(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update cart item');
      throw err;
    }
  }, [applyCart]);

  const removeItem = useCallback(async (itemId) => {
    setError(null);
    try {
      const data = await cartApi.removeItem(itemId);
      applyCart(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to remove cart item');
      throw err;
    }
  }, [applyCart]);

  const clearCart = useCallback(async () => {
    setError(null);
    try {
      const data = await cartApi.clearCart();
      applyCart(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to clear cart');
      throw err;
    }
  }, [applyCart]);

  return (
    <CartContext.Provider value={{ items, itemCount, subtotal, loading, error, fetchCart, addItem, updateItem, removeItem, clearCart }}>
      {children}
    </CartContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
