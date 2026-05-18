import client from './client.js';

export const verifyPayment = (data) =>
  client.post('/payments/verify', data).then((r) => r.data);
