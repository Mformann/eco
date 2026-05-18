import client from "./client.js";

export const getSubcategories = (categoryId) =>
  client
    .get("/subcategories", { params: categoryId ? { categoryId } : {} })
    .then((r) => r.data);
export const getSubcategory = (id) =>
  client.get(`/subcategories/${id}`).then((r) => r.data);
export const getSubcategoryWithCategory = (id) =>
  client
    .get(`/subcategories/${id}`, { params: { include: "category" } })
    .then((r) => r.data);
export const getSubcategoryBySlug = (slug) =>
  client
    .get(`/subcategories/slug/${slug}`, { params: { include: "category" } })
    .then((r) => r.data);
export const createSubcategory = (data) =>
  client.post("/subcategories", data).then((r) => r.data);
export const updateSubcategory = (id, data) =>
  client.put(`/subcategories/${id}`, data).then((r) => r.data);
export const deleteSubcategory = (id) =>
  client.delete(`/subcategories/${id}`).then((r) => r.data);
export const reorderSubcategory = (id, direction) =>
  client
    .patch(`/subcategories/${id}/reorder`, { direction })
    .then((r) => r.data);
