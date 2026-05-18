import client from './client.js';

export const getWishlist = () =>
  client.get('/wishlist').then(r => r.data);

export const getWishlistIds = () =>
  client.get('/wishlist/ids').then(r => r.data);

export const addToWishlist = (productId) =>
  client.post('/wishlist', { productId }).then(r => r.data);

export const removeFromWishlist = (productId) =>
  client.delete(`/wishlist/${productId}`).then(r => r.data);
