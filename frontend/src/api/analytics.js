import client from './client.js';

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  if (params.page)  qs.set('page', params.page);
  if (params.limit) qs.set('limit', params.limit);
  if (params.from)  qs.set('from', params.from);
  if (params.to)    qs.set('to', params.to);
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export const trackEvent = (data) =>
  client.post('/analytics/track', data).catch(() => {}); // fire-and-forget, never breaks UI

export const attachSession = (sessionId) =>
  client.post('/analytics/attach', { sessionId }).then(r => r.data).catch(() => null);

export const getAnalyticsSummary = (params = {}) =>
  client.get(`/analytics/summary${buildQuery(params)}`).then(r => r.data);

export const getAnalyticsEvents = (params = {}) =>
  client.get(`/analytics/events${buildQuery(params)}`).then(r => r.data);

export const getAnalyticsByIp = (params = {}) =>
  client.get(`/analytics/by-ip${buildQuery(params)}`).then(r => r.data);

export const getAnalyticsByUser = (params = {}) =>
  client.get(`/analytics/by-user${buildQuery(params)}`).then(r => r.data);

export const getSessionTimeline = (sessionId) =>
  client.get(`/analytics/sessions/${encodeURIComponent(sessionId)}`).then(r => r.data);
