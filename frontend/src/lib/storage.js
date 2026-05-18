/**
 * Safe localStorage wrappers.
 *
 * In private-browsing mode (some browsers) or when storage quota is exceeded,
 * localStorage calls can throw. These helpers catch exceptions so that the
 * auth and cart flows never crash due to storage issues.
 */

export function getItem(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function setItem(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage full or unavailable — silently ignore
  }
}

export function removeItem(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage unavailable — silently ignore
  }
}
