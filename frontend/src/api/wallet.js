import client from './client.js';

export const getWallet = () =>
  client.get('/wallet').then(r => r.data);

// Admin
export const getAdminWallets = (params = {}) => {
  const qs = new URLSearchParams();
  if (params.page)    qs.set('page', params.page);
  if (params.nonzero) qs.set('nonzero', 'true');
  const s = qs.toString();
  return client.get(`/wallet/admin${s ? `?${s}` : ''}`).then(r => r.data);
};

export const getAdminWalletForUser = (userId) =>
  client.get(`/wallet/admin/${userId}`).then(r => r.data);

export const adjustUserWallet = (userId, amount, note) =>
  client.post(`/wallet/admin/${userId}/adjust`, { amount, note }).then(r => r.data);
