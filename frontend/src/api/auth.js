import axios from 'axios';
import client, { BASE_URL } from './client.js';

export const register = (name, email, password) =>
  client.post('/auth/register', { name, email, password }).then(r => r.data);

export const login = (email, password) =>
  client.post('/auth/login', { email, password }).then(r => r.data);

export const getMe = () =>
  client.get('/auth/me').then(r => r.data);

// Use raw axios to avoid triggering the 401 interceptor on refresh failure
export const refreshToken = () =>
  axios.post(`${BASE_URL}/auth/refresh`, {}, { withCredentials: true }).then(r => r.data);

export const logout = () =>
  axios.post(`${BASE_URL}/auth/logout`, {}, { withCredentials: true }).then(r => r.data);

export const updateMe = (data) =>
  client.patch('/auth/me', data).then(r => r.data);

export const changePassword = (data) =>
  client.patch('/auth/me/password', data).then(r => r.data);

export const verifyEmail = (token) =>
  client.post('/auth/verify-email', { token }).then(r => r.data);

export const resendVerification = () =>
  client.post('/auth/send-verification').then(r => r.data);

export const forgotPassword = (email) =>
  client.post('/auth/forgot-password', { email }).then(r => r.data);

export const resetPassword = (token, password) =>
  client.post('/auth/reset-password', { token, password }).then(r => r.data);

export const updatePreferences = (data) =>
  client.patch('/auth/me/preferences', data).then(r => r.data);
