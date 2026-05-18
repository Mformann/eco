import client from './client.js';

export const getBotStatus = () =>
  client.get('/support/status').then(r => r.data);

export const submitSupportMessage = (data) =>
  client.post('/support/messages', data).then(r => r.data);

export const lookupOrderStatus = (orderId, email) =>
  client.post('/support/order-status', { orderId, email }).then(r => r.data);

// Admin
export const getSupportMessages = (params = {}) => {
  const qs = new URLSearchParams();
  if (params.page)   qs.set('page', params.page);
  if (params.status) qs.set('status', params.status);
  if (params.offline !== undefined) qs.set('offline', params.offline);
  const s = qs.toString();
  return client.get(`/support/messages${s ? `?${s}` : ''}`).then(r => r.data);
};

export const updateSupportMessage = (id, data) =>
  client.patch(`/support/messages/${id}`, data).then(r => r.data);

export const deleteSupportMessage = (id) =>
  client.delete(`/support/messages/${id}`).then(r => r.data);
