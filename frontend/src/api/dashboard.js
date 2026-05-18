import client from './client.js';

export const getDashboardStats = () =>
  client.get('/dashboard/stats').then(r => r.data);
