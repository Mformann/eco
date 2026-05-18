import client from './client.js';

// ─── Customer-facing B2B endpoints ───────────────────────────────────────────

export const getBadges = () =>
  client.get('/b2b/badges').then(r => r.data);

export const getNewProducts = (params = {}) =>
  client.get('/b2b/new-products', { params }).then(r => r.data);

export const getNewProductsUnreadCount = () =>
  client.get('/b2b/new-products/unread-count').then(r => r.data);

export const markNewProductsRead = () =>
  client.post('/b2b/new-products/mark-read').then(r => r.data);

export const getEnquiries = (params = {}) =>
  client.get('/b2b/enquiries', { params }).then(r => r.data);

export const getEnquiry = (id) =>
  client.get(`/b2b/enquiries/${id}`).then(r => r.data);

export const createEnquiry = (payload) =>
  client.post('/b2b/enquiries', payload).then(r => r.data);

export const getAnnouncements = (params = {}) =>
  client.get('/b2b/announcements', { params }).then(r => r.data);

export const getAnnouncementsUnreadCount = () =>
  client.get('/b2b/announcements/unread-count').then(r => r.data);

export const markAnnouncementRead = (id) =>
  client.post(`/b2b/announcements/${id}/read`).then(r => r.data);

export const getAccountManager = () =>
  client.get('/b2b/account-manager').then(r => r.data);

// ─── Admin-facing B2B endpoints ──────────────────────────────────────────────

export const getAdminEnquiries = (params = {}) =>
  client.get('/admin/b2b/enquiries', { params }).then(r => r.data);

export const getAdminEnquiry = (id) =>
  client.get(`/admin/b2b/enquiries/${id}`).then(r => r.data);

export const respondToEnquiry = (id, payload) =>
  client.patch(`/admin/b2b/enquiries/${id}`, payload).then(r => r.data);

export const getAdminAnnouncements = (params = {}) =>
  client.get('/admin/b2b/announcements', { params }).then(r => r.data);

export const createAnnouncement = (payload) =>
  client.post('/admin/b2b/announcements', payload).then(r => r.data);

export const updateAnnouncement = (id, payload) =>
  client.put(`/admin/b2b/announcements/${id}`, payload).then(r => r.data);

export const deleteAnnouncement = (id) =>
  client.delete(`/admin/b2b/announcements/${id}`).then(r => r.data);
