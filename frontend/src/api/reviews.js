import client from './client.js';

export const getProductReviews = (productId, page = 1) =>
  client.get(`/reviews/products/${productId}?page=${page}`).then(r => r.data);

export const submitReview = (data) =>
  client.post('/reviews', data).then(r => r.data);

export const getAdminReviews = (params = {}) => {
  const query = new URLSearchParams();
  if (params.page)   query.set('page', params.page);
  if (params.limit)  query.set('limit', params.limit);
  if (params.status) query.set('status', params.status);
  if (params.hidden !== undefined) query.set('hidden', params.hidden);
  const qs = query.toString();
  return client.get(`/reviews${qs ? `?${qs}` : ''}`).then(r => r.data);
};

export const updateReview = (id, data) =>
  client.patch(`/reviews/${id}`, data).then(r => r.data);

export const deleteReview = (id) =>
  client.delete(`/reviews/${id}`).then(r => r.data);
