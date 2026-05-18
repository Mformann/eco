import client from './client.js';

export const getFeatures = (subcategoryId) =>
  client.get('/features', { params: subcategoryId ? { subcategoryId } : {} }).then(r => r.data);
export const getFeature = (id) => client.get(`/features/${id}`).then(r => r.data);
export const createFeature = (data) => client.post('/features', data).then(r => r.data);
export const updateFeature = (id, data) => client.put(`/features/${id}`, data).then(r => r.data);
export const deleteFeature = (id) => client.delete(`/features/${id}`).then(r => r.data);
