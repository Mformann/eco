import client from './client.js';

export const getUsers = (params) =>
  client.get('/users', { params }).then(r => r.data);
// r.data is now { users: [...], total, page, limit }

export const updateUser = (id, data) =>
  client.patch(`/users/${id}`, data).then(r => r.data);

export const deleteUser = (id) =>
  client.delete(`/users/${id}`).then(r => r.data);

export const inviteUser = (data) =>
  client.post('/auth/invite', data).then(r => r.data);
