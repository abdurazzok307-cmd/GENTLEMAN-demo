import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { TOKEN_KEYS, authHeader, setUnauthorizedHandler } from '../services/api';
import { storage } from '../utils/storage';
import { getInitData, isTelegram } from '../telegram/telegram';

const AuthContext = createContext(null);

const STAFF_ROLES = ['ADMIN', 'SUPER_ADMIN'];

/**
 * Two independent sessions live side by side:
 *   customer — the storefront (CUSTOMER role)
 *   staff    — the dashboards (ADMIN / SUPER_ADMIN)
 * The backend re-checks the role on every request; this context only decides what to show.
 */
export function AuthProvider({ children }) {
  const [customer, setCustomer] = useState(null);
  const [staff, setStaff] = useState(null);
  const [loading, setLoading] = useState(true);
  const [telegramWarning, setTelegramWarning] = useState('');

  const logoutCustomer = useCallback(() => {
    storage.remove(TOKEN_KEYS.customer);
    setCustomer(null);
  }, []);
  const logoutStaff = useCallback(() => {
    storage.remove(TOKEN_KEYS.staff);
    setStaff(null);
  }, []);

  const acceptCustomer = useCallback((data) => {
    if (data.user.role !== 'CUSTOMER') {
      const error = new Error('STAFF_ACCOUNT');
      error.code = 'STAFF_ACCOUNT';
      throw error;
    }
    storage.set(TOKEN_KEYS.customer, data.token);
    setCustomer(data.user);
    return data.user;
  }, []);

  const loginCustomer = useCallback(async (login, password) => acceptCustomer((await api.post('/auth/login', { login, password })).data), [acceptCustomer]);
  const registerCustomer = useCallback(async (form) => acceptCustomer((await api.post('/auth/register', form)).data), [acceptCustomer]);
  const demoLogin = useCallback(async () => acceptCustomer((await api.post('/auth/demo-customer')).data), [acceptCustomer]);
  const telegramLogin = useCallback(async () => {
    const { data } = await api.post('/auth/telegram', { initData: getInitData() });
    setTelegramWarning(data.warning || '');
    return acceptCustomer(data);
  }, [acceptCustomer]);

  const loginStaff = useCallback(async (login, password) => {
    const { data } = await api.post('/auth/login', { login, password });
    if (!STAFF_ROLES.includes(data.user.role)) {
      const error = new Error('NOT_STAFF');
      error.code = 'NOT_STAFF';
      throw error;
    }
    storage.set(TOKEN_KEYS.staff, data.token);
    setStaff(data.user);
    return data.user;
  }, []);

  /** DEMO ONLY: signs in as the seeded Admin or Super Admin without typing a password. */
  /** Staff sign-in inside the Telegram Mini App (the Telegram account must be linked in Settings). */
  const telegramStaffLogin = useCallback(async () => {
    const { data } = await api.post('/auth/telegram-staff', { initData: getInitData() });
    storage.set(TOKEN_KEYS.staff, data.token);
    setStaff(data.user);
    return data.user;
  }, []);

  const demoStaffLogin = useCallback(async (role) => {
    const { data } = await api.post('/auth/demo-staff', { role });
    storage.set(TOKEN_KEYS.staff, data.token);
    setStaff(data.user);
    return data.user;
  }, []);

  /** Applies a fresh { token, user } pair (after a password change) or just a user update. */
  const applySession = useCallback((scope, data) => {
    if (data.token) storage.set(TOKEN_KEYS[scope], data.token);
    if (scope === 'staff') setStaff(data.user);
    else setCustomer(data.user);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler((scope) => (scope === 'staff' ? logoutStaff() : logoutCustomer()));
    let cancelled = false;

    const restore = async (scope) => {
      const token = storage.get(TOKEN_KEYS[scope]);
      if (!token) return null;
      try {
        const { data } = await api.get('/auth/me', authHeader(token));
        const ok = scope === 'staff' ? STAFF_ROLES.includes(data.user.role) : data.user.role === 'CUSTOMER';
        if (ok) return data.user;
      } catch (error) {
        if (!error.response) return undefined; // server unreachable: keep the token for the next try
      }
      storage.remove(TOKEN_KEYS[scope]);
      return null;
    };

    (async () => {
      const [c, s] = await Promise.all([restore('customer'), restore('staff')]);
      if (cancelled) return;
      if (c) setCustomer(c);
      if (s) setStaff(s);
      // Inside Telegram the customer is signed in automatically with initData.
      if (!c && isTelegram) await telegramLogin().catch(() => {});
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [logoutCustomer, logoutStaff, telegramLogin]);

  const value = useMemo(
    () => ({ customer, staff, loading, telegramWarning, loginCustomer, registerCustomer, demoLogin, telegramLogin, logoutCustomer, loginStaff, demoStaffLogin, telegramStaffLogin, logoutStaff, applySession }),
    [customer, staff, loading, telegramWarning, loginCustomer, registerCustomer, demoLogin, telegramLogin, logoutCustomer, loginStaff, demoStaffLogin, telegramStaffLogin, logoutStaff, applySession]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
