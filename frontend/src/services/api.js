import axios from 'axios';
import { storage } from '../utils/storage';

export const API_ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export const TOKEN_KEYS = { customer: 'gm_customer_token', staff: 'gm_staff_token' };

/** Staff pages (dashboards) and the storefront keep separate sessions, so a demo
 *  can show the shop and an admin panel side by side in the same browser. */
export const isStaffPath = (pathname = window.location.pathname) => /^\/(admin|super|staff)(\/|$)/.test(pathname);

const api = axios.create({ baseURL: `${API_ORIGIN}/api`, timeout: 20000 });

api.interceptors.request.use((config) => {
  if (!config.headers.Authorization) {
    const token = storage.get(isStaffPath() ? TOKEN_KEYS.staff : TOKEN_KEYS.customer);
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn;
};

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';
    // An expired/revoked session: drop it (login endpoints report 401 for bad credentials instead).
    if (status === 401 && !url.startsWith('/auth/') && onUnauthorized) onUnauthorized(isStaffPath() ? 'staff' : 'customer');
    return Promise.reject(error);
  }
);

/** Human-readable message from an API error. */
export const errorMessage = (error, fallback = 'Something went wrong. Please try again.') => {
  if (error?.response?.data?.message) return error.response.data.message;
  if (error?.code === 'ERR_NETWORK' || error?.code === 'ECONNABORTED') return 'Cannot reach the server. Is the backend running?';
  return fallback;
};

export const authHeader = (token) => ({ headers: { Authorization: `Bearer ${token}` } });

export default api;
