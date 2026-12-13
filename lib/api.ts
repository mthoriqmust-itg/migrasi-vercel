import axios from 'axios';

const api = axios.create({
  // Cukup gunakan '/api' (Path Relatif). 
  // Ini akan otomatis menyesuaikan domain (localhost:3000 atau vercel.app)
  baseURL: '/api',
});

// Interceptor untuk menyisipkan token JWT di setiap request
api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

export default api;