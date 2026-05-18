import client from './client.js';

export const uploadImages = (files) => {
  const form = new FormData();
  files.forEach(f => form.append('images', f));
  return client.post('/upload', form).then(r => r.data.urls);
};
