import axios from 'axios';

// Access token lives in memory only — never in localStorage
let _accessToken = null;

export function setAccessToken(token) { _accessToken = token; }
export function clearAccessToken() { _accessToken = null; }

export const BASE_URL = import.meta.env.VITE_API_URL;

if (!BASE_URL) {
  console.error('CRITICAL: VITE_API_URL is not set. API calls will fail.');
}

const client = axios.create({
  baseURL: BASE_URL,
  withCredentials: true, // send httpOnly cookies with every request
  headers: {
    // Bypass ngrok's free-tier HTML interstitial on every XHR
    'ngrok-skip-browser-warning': 'true',
  },
});

// Attach in-memory access token to every request
client.interceptors.request.use((config) => {
  if (_accessToken) config.headers.Authorization = `Bearer ${_accessToken}`;
  return config;
});

// ── BroadcastChannel for cross-tab refresh coordination ─────────────────────
let bc;
try { bc = new BroadcastChannel('auth-refresh'); } catch { bc = null; }

// When another tab successfully refreshes, pick up the new access token
if (bc) {
  bc.onmessage = (event) => {
    const { type, accessToken } = event.data;
    if (type === 'refreshed' && accessToken) {
      setAccessToken(accessToken);
    } else if (type === 'refresh-failed') {
      clearAccessToken();
      window.dispatchEvent(new Event('auth:logout'));
    }
  };
}

// ── Auto-refresh on 401 with cross-tab coordination ─────────────────────────
// navigator.locks prevents two tabs from refreshing simultaneously (which would
// cause the second tab's token rotation to fail with P2025).  Falls back to a
// per-tab flag when the Locks API is unavailable (e.g. HTTP, older browsers).

let isRefreshing = false;
let failedQueue = [];

function processQueue(error, token = null) {
  failedQueue.forEach((p) => (error ? p.reject(error) : p.resolve(token)));
  failedQueue = [];
}

const hasLocks = typeof navigator !== 'undefined' && 'locks' in navigator;

/** Perform the actual refresh call.  Called inside the lock (or directly). */
async function doRefresh() {
  const { data } = await axios.post(`${BASE_URL}/auth/refresh`, {}, {
    withCredentials: true,
    headers: { 'ngrok-skip-browser-warning': 'true' },
  });
  setAccessToken(data.accessToken);
  if (bc) bc.postMessage({ type: 'refreshed', accessToken: data.accessToken });
  return data.accessToken;
}

/** Acquire the cross-tab lock, refresh, and return the new token. */
function refreshWithLock() {
  if (hasLocks) {
    return navigator.locks.request('auth-refresh', async () => doRefresh());
  }
  return doRefresh();
}

client.interceptors.response.use(
  (response) => {
    if (import.meta.env.DEV) {
      console.log(`API Success: ${response.config.url}`, response.data);
    }
    return response;
  },
  async (error) => {
    console.error(`API Error: ${error.config?.url}`, error.response?.data || error.message);
    const original = error.config;

    if (error.response?.status !== 401 || original._retry) {
      return Promise.reject(error);
    }

    // Queue concurrent 401s within the same tab
    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      }).then((token) => {
        original.headers.Authorization = `Bearer ${token}`;
        return client(original);
      });
    }

    original._retry = true;
    isRefreshing = true;

    try {
      const newToken = await refreshWithLock();

      processQueue(null, newToken);
      original.headers.Authorization = `Bearer ${newToken}`;
      return client(original);
    } catch (refreshError) {
      processQueue(refreshError, null);
      clearAccessToken();

      if (bc) bc.postMessage({ type: 'refresh-failed' });
      window.dispatchEvent(new Event('auth:logout'));
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  }
);

export default client;
