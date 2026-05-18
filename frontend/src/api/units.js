import client from './client.js';

export const getUnits = () => client.get('/units').then(r => r.data);
export const createUnit = (data) => client.post('/units', data).then(r => r.data);
export const updateUnit = (id, data) => client.put(`/units/${id}`, data).then(r => r.data);
export const deleteUnit = (id) => client.delete(`/units/${id}`).then(r => r.data);
