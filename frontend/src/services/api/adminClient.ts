import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

const getBaseUrl = () => {
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL;
  if (typeof window !== 'undefined' && window.location.hostname.includes('mybabystore.net')) {
    return 'https://api.mybabystore.net/api/v1';
  }
  return 'http://localhost:4000/api/v1';
};

const BASE_URL = getBaseUrl();

export const adminApiClient = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
  timeout: 20000,
});

adminApiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('adminToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const forceLogin = () => {
  localStorage.removeItem('adminToken');
  localStorage.removeItem('adminRefreshToken');
  window.location.href = '/admin/login';
};

// One refresh at a time; every request that hit a 401 waits for the same result
let refreshing: Promise<string> | null = null;
const refreshAccessToken = (): Promise<string> => {
  if (!refreshing) {
    const refreshToken = localStorage.getItem('adminRefreshToken');
    if (!refreshToken) return Promise.reject(new Error('No refresh token'));
    // Plain axios (not adminApiClient) so this call can't trigger the interceptor again
    refreshing = axios.post(`${BASE_URL}/auth/refresh`, { refreshToken })
      .then(res => {
        const { accessToken, refreshToken: newRefresh } = res.data.data;
        localStorage.setItem('adminToken', accessToken);
        if (newRefresh) localStorage.setItem('adminRefreshToken', newRefresh);
        return accessToken as string;
      })
      .finally(() => { refreshing = null; });
  }
  return refreshing;
};

adminApiClient.interceptors.response.use(
  (res) => res,
  async (err: AxiosError) => {
    const original = err.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const isAuthCall = original?.url?.includes('/auth/login') || original?.url?.includes('/auth/refresh');

    // A wrong password is a normal error to show on the form, not an expired session
    if (err.response?.status === 401 && original && !isAuthCall && !original._retry) {
      original._retry = true;
      try {
        const token = await refreshAccessToken();
        original.headers.Authorization = `Bearer ${token}`;
        return adminApiClient(original);
      } catch {
        forceLogin();
      }
    }
    return Promise.reject(err);
  }
);
