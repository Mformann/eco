import client from './client.js';

export const getLoyalty = () =>
  client.get('/loyalty').then(r => r.data);

export const convertPoints = (points) =>
  client.post('/loyalty/convert', { points }).then(r => r.data);

// Admin
export const getAdminLoyaltyAccounts = (params = {}) => {
  const qs = new URLSearchParams();
  if (params.page)    qs.set('page', params.page);
  if (params.nonzero) qs.set('nonzero', 'true');
  const s = qs.toString();
  return client.get(`/loyalty/admin${s ? `?${s}` : ''}`).then(r => r.data);
};

export const getAdminLoyaltyAccount = (userId) =>
  client.get(`/loyalty/admin/${userId}`).then(r => r.data);

export const adjustLoyalty = (userId, points, note) =>
  client.post(`/loyalty/admin/${userId}/adjust`, { points, note }).then(r => r.data);
