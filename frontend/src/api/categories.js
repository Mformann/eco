import client from "./client.js";

export const getCategories = () =>
  client.get("/categories").then((r) => r.data);
export const getCategory = (id) =>
  client.get(`/categories/${id}`).then((r) => r.data);
export const getCategoryBySlug = (slug) =>
  client
    .get(`/categories/slug/${slug}`, { params: { include: "subcategories" } })
    .then((r) => r.data);
export const createCategory = (data) =>
  client.post("/categories", data).then((r) => r.data);
export const updateCategory = (id, data) =>
  client.put(`/categories/${id}`, data).then((r) => r.data);
export const deleteCategory = (id) =>
  client.delete(`/categories/${id}`).then((r) => r.data);
export const reorderCategory = (id, direction) =>
  client.patch(`/categories/${id}/reorder`, { direction }).then((r) => r.data);
