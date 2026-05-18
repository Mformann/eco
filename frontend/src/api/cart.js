import client from './client.js';
import { getItem, setItem } from '../lib/storage.js';

function sessionHeader() {
  const id = getItem('cartSessionId');
  return id ? { 'x-cart-session': id } : {};
}

function persist(data) {
  if (data?.cartSessionId) setItem('cartSessionId', data.cartSessionId);
  return data;
}

export const fetchCart = () =>
  client.get('/cart', { headers: sessionHeader() }).then(r => persist(r.data));

export const addItem = (payload) =>
  client.post('/cart/items', payload, { headers: sessionHeader() }).then(r => persist(r.data));

export const updateItem = (itemId, quantity) =>
  client.patch(`/cart/items/${itemId}`, { quantity }, { headers: sessionHeader() }).then(r => persist(r.data));

export const removeItem = (itemId) =>
  client.delete(`/cart/items/${itemId}`, { headers: sessionHeader() }).then(r => persist(r.data));

export const clearCart = () =>
  client.delete('/cart', { headers: sessionHeader() }).then(r => persist(r.data));

export const mergeCart = () =>
  client.post('/cart/merge', {}, { headers: sessionHeader() }).then(r => r.data);
