import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { store } from '../../store';
import { clearCredentials } from '../../store/slices/authSlice';

const getBaseUrl = () => {
  // Explicit env var always wins
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL;
  // Auto-detect production domain
  if (typeof window !== 'undefined' && window.location.hostname.includes('mybabystore.net')) {
    return 'https://api.mybabystore.net/api/v1';
  }
  // Local development
  return 'http://localhost:4000/api/v1';
};

const BASE_URL = getBaseUrl();

export const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
  timeout: 15000,
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem('accessToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// One refresh at a time; every request that hit a 401 waits for the same result
let refreshing: Promise<string> | null = null;
const refreshAccessToken = (): Promise<string> => {
  if (!refreshing) {
    const refreshToken = localStorage.getItem('refreshToken');
    if (!refreshToken) return Promise.reject(new Error('No refresh token'));
    // Plain axios (not apiClient) so this call can't trigger the interceptor again
    refreshing = axios.post(`${BASE_URL}/auth/refresh`, { refreshToken })
      .then(res => {
        const { accessToken, refreshToken: newRefresh } = res.data.data;
        localStorage.setItem('accessToken', accessToken);
        if (newRefresh) localStorage.setItem('refreshToken', newRefresh);
        return accessToken as string;
      })
      .finally(() => { refreshing = null; });
  }
  return refreshing;
};

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const url = original?.url || '';
    // A wrong password or a duplicate sign-up is a normal error for the form to show, not an expired session
    const isAuthCall = url.includes('/auth/login') || url.includes('/auth/register') || url.includes('/auth/refresh');

    if (error.response?.status === 401 && original && !isAuthCall && !original._retry) {
      original._retry = true;
      try {
        const token = await refreshAccessToken();
        original.headers.Authorization = `Bearer ${token}`;
        return apiClient(original);
      } catch {
        store.dispatch(clearCredentials());
        window.location.href = '/login';
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient;
