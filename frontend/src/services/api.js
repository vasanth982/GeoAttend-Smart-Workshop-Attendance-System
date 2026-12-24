import axios from 'axios';

const configuredUrl = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const api = axios.create({ baseURL: configuredUrl.replace(/\/api$/, '') + '/api' });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('geoattend_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('geoattend_token');
      localStorage.removeItem('geoattend_user');
    }
    return Promise.reject(error);
  }
);

export default api;
