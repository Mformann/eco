import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { register as apiRegister, login as apiLogin, refreshToken as apiRefresh, logout as apiLogout, getMe } from '../api/auth.js';
import { setAccessToken, clearAccessToken } from '../api/client.js';
import { mergeCart } from '../api/cart.js';
import { getItem, setItem, removeItem } from '../lib/storage.js';
import { attachSession } from '../api/analytics.js';
import { getOrCreateSessionId } from '../hooks/useTracking.js';

const AUTH_FLAG = 'pack_auth_active';

async function tryMergeGuestCart() {
  if (!getItem('cartSessionId')) return;
  try {
    await mergeCart();
    removeItem('cartSessionId'); // only on success
  } catch (err) {
    if (import.meta.env.DEV) console.warn('[Auth] Guest cart merge failed, keeping guest cart for retry:', err.message || err);
  }
}

function tryAttachAnalyticsSession() {
  try {
    const sid = getOrCreateSessionId();
    if (sid) attachSession(sid);
  } catch { /* ignore */ }
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  // Single-flight guard: React StrictMode double-invokes mount effects in dev,
  // which would fire two concurrent /auth/refresh calls. The second one consumes
  // the already-rotated refresh token and fails with 401, clearing the session.
  // This ref ensures the mount refresh runs exactly once per AuthProvider instance.
  const hydratedOnce = useRef(false);

  const performLogout = useCallback(async () => {
    try { await apiLogout(); } catch { /* silent */ }
    clearAccessToken();
    removeItem(AUTH_FLAG);
    setUser(null);
  }, []);

  // Listen for forced-logout events fired by the axios interceptor / BroadcastChannel
  useEffect(() => {
    const handler = () => {
      clearAccessToken();
      removeItem(AUTH_FLAG);
      setUser(null);
    };
    window.addEventListener('auth:logout', handler);
    return () => window.removeEventListener('auth:logout', handler);
  }, []);

  // Restore session on mount — try refreshing via httpOnly cookie
  useEffect(() => {
    if (hydratedOnce.current) return; // StrictMode double-fire guard
    hydratedOnce.current = true;

    // No prior login in this browser — skip the refresh call entirely
    const shouldRefresh = !!getItem(AUTH_FLAG);
    (shouldRefresh
      ? apiRefresh()
          .then(({ accessToken }) => { setAccessToken(accessToken); return getMe(); })
          .then(setUser)
          .catch(() => { clearAccessToken(); removeItem(AUTH_FLAG); })
      : Promise.resolve()
    ).finally(() => setLoading(false));
  }, []);

  // Authenticate without side effects — returns data for role checking before committing
  async function authenticate(email, password) {
    const data = await apiLogin(email, password);
    return data;
  }

  // Commit the login: set tokens, user state, and merge guest cart
  function finalizeLogin(data) {
    setAccessToken(data.accessToken);
    setItem(AUTH_FLAG, '1');
    setUser(data.user);
    // Fire-and-forget cart merge (failure is non-fatal)
    tryMergeGuestCart();
    // Link anonymous visitor events to this user
    tryAttachAnalyticsSession();
  }

  async function login(email, password) {
    const data = await apiLogin(email, password);
    setAccessToken(data.accessToken);
    setItem(AUTH_FLAG, '1');
    setUser(data.user);
    await tryMergeGuestCart();
    tryAttachAnalyticsSession();
    return data;
  }

  async function register(name, email, password) {
    const data = await apiRegister(name, email, password);
    setAccessToken(data.accessToken);
    setItem(AUTH_FLAG, '1');
    setUser(data.user);
    await tryMergeGuestCart();
    tryAttachAnalyticsSession();
    return data;
  }

  async function refreshUser() {
    const userData = await getMe();
    setUser(userData);
  }

  async function logout() {
    await performLogout();
  }

  return (
    <AuthContext.Provider value={{ user, register, login, authenticate, finalizeLogin, logout, refreshUser, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
