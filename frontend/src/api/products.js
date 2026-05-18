import client from './client.js';

export const getProducts = (params) => client.get('/products', { params }).then(r => r.data);
export const getProduct = (id, params) => client.get(`/products/${id}`, { params }).then(r => r.data);
export const getProductDetail = (id) =>
  client.get(`/products/${id}`, { params: { include: 'subcategory,category,features,related' } }).then(r => r.data);
export const getProductDetailBySlug = (slug) =>
  client.get(`/products/slug/${slug}`, { params: { include: 'subcategory,category,features,related' } }).then(r => r.data);
export const createProduct = (data) => client.post('/products', data).then(r => r.data);
export const updateProduct = (id, data) => client.put(`/products/${id}`, data).then(r => r.data);
export const deleteProduct = (id) => client.delete(`/products/${id}`).then(r => r.data);
export const updateProductStock = (id, stock) => client.put(`/products/${id}/stock`, { stock }).then(r => r.data);
