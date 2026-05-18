import client from "./client.js";

export const getOrders = (params) =>
  client.get("/orders", { params }).then((r) => r.data);
// r.data is now { orders: [...], total, page, limit }

export const getOrder = (id) => client.get(`/orders/${id}`).then((r) => r.data);

export const createOrder = (data) =>
  client.post("/orders", data).then((r) => r.data);

export const getAdminOrders = (params) =>
  client.get("/orders/admin", { params }).then((r) => r.data);

export const updateOrderStatus = (id, data) =>
  client.patch(`/orders/${id}/status`, data).then((r) => r.data);

export const cancelOrder = (id, data = {}) =>
  client.post(`/orders/${id}/cancel`, data).then((r) => r.data);

export const getOrderQuote = (data) =>
  client.post("/orders/quote", data).then((r) => r.data);

// ── Guest-checkout helpers ─────────────────────────────────────────────────
// These endpoints are dual-mode on the backend (mixedAuth). The shared
// client.js already attaches the Bearer token if present; for guests it
// falls back to the x-cart-session header set by the cart API, so no
// special config is needed here.

export const createGuestOrder = (payload) =>
  client.post("/orders", payload).then((r) => r.data);

export const getGuestOrderQuote = (payload) =>
  client.post("/orders/quote", payload).then((r) => r.data);

export const trackOrder = (token) =>
  client.get("/orders/track", { params: { token } }).then((r) => r.data);

export const getGuestOrder = (id, token) =>
  client.get(`/orders/${id}`, { params: { token } }).then((r) => r.data);

export const getGuestInvoice = (orderId, token) =>
  client.get(`/invoices/${orderId}`, { params: { token } }).then((r) => r.data);
