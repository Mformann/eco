import client from './client.js';

export const submitContact = (data) =>
  client.post('/contact', data).then(r => r.data);
