import client from './client.js';

// Public settings (no auth required — used by Footer, About, Contact)
export const getPublicSettings = () =>
  client.get('/settings/public').then(r => r.data);

// Store settings
export const getStoreSettings = () =>
  client.get('/settings/store').then(r => r.data);

export const updateStoreSettings = (data) =>
  client.put('/settings/store', data).then(r => r.data);

// Tax configs
export const getTaxConfigs = () =>
  client.get('/settings/tax').then(r => r.data);

export const createTaxConfig = (data) =>
  client.post('/settings/tax', data).then(r => r.data);

export const updateTaxConfig = (id, data) =>
  client.put(`/settings/tax/${id}`, data).then(r => r.data);

export const deleteTaxConfig = (id) =>
  client.delete(`/settings/tax/${id}`).then(r => r.data);

// Shipping configs
export const getShippingConfigs = () =>
  client.get('/settings/shipping').then(r => r.data);

export const createShippingConfig = (data) =>
  client.post('/settings/shipping', data).then(r => r.data);

export const updateShippingConfig = (id, data) =>
  client.put(`/settings/shipping/${id}`, data).then(r => r.data);

export const deleteShippingConfig = (id) =>
  client.delete(`/settings/shipping/${id}`).then(r => r.data);
