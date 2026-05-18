import client from './client.js';

export const getAddresses = () =>
  client.get('/addresses').then(r => r.data);

export const createAddress = (data) =>
  client.post('/addresses', data).then(r => r.data);

export const updateAddress = (id, data) =>
  client.patch(`/addresses/${id}`, data).then(r => r.data);

export const deleteAddress = (id) =>
  client.delete(`/addresses/${id}`).then(r => r.data);
