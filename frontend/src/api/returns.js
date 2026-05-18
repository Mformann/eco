import client from './client.js';

export const createReturnRequest = (data) =>
  client.post('/returns', data).then(r => r.data);

export const getReturnRequests = (params = {}) => {
  const qs = new URLSearchParams();
  if (params.page)   qs.set('page', params.page);
  if (params.status) qs.set('status', params.status);
  if (params.all)    qs.set('all', 'true');
  const s = qs.toString();
  return client.get(`/returns${s ? `?${s}` : ''}`).then(r => r.data);
};

export const getReturnRequest = (id) =>
  client.get(`/returns/${id}`).then(r => r.data);

export const approveReturn = (id, data) =>
  client.patch(`/returns/${id}/approve`, data).then(r => r.data);

export const rejectReturn = (id, rejectionReason) =>
  client.patch(`/returns/${id}/reject`, { rejectionReason }).then(r => r.data);
