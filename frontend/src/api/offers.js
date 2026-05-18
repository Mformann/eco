import client from './client.js';

export const getOffers = (params) =>
  client.get('/offers', { params }).then(r => r.data);
// r.data is now { offers: [...], total, page, limit }

export const getActiveOffers = () =>
  client.get('/offers/active').then(r => r.data);

export const createOffer = (data) =>
  client.post('/offers', data).then(r => r.data);

export const updateOffer = (id, data) =>
  client.put(`/offers/${id}`, data).then(r => r.data);

export const deleteOffer = (id) =>
  client.delete(`/offers/${id}`).then(r => r.data);
