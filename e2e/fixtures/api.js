// Thin axios-style API client for direct backend interaction from tests.
// Used for (a) admin-only setup that bypasses the slow UI (e.g. toggle a
// StoreSettings flag), and (b) out-of-band assertions against the DB state.

import { request } from '@playwright/test';

export const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3001';

/**
 * Low-level wrapper around APIRequestContext. Most callers prefer the
 * helpers below (loginAs, apiAsAdmin, etc.).
 */
async function makeContext(accessToken) {
  return request.newContext({
    baseURL: BACKEND_URL,
    extraHTTPHeaders: accessToken
      ? { Authorization: `Bearer ${accessToken}` }
      : {},
  });
}

/** Log in via POST /auth/login and return `{ accessToken, user }`. */
export async function loginAs(email, password) {
  const ctx = await request.newContext({ baseURL: BACKEND_URL });
  const res = await ctx.post('/api/auth/login', {
    data: { email, password },
  });
  if (!res.ok()) {
    const body = await res.text();
    throw new Error(`loginAs(${email}) failed: ${res.status()} ${body}`);
  }
  const body = await res.json();
  await ctx.dispose();
  return body; // { accessToken, user }
}

// Cache the admin session for the duration of a single test process so that
// helpers firing multiple admin PUTs don't collide on the refresh token
// unique constraint (JWT iat is second-precision).
let cachedAdminToken = null;
let cachedAdminAt = 0;

/** Return an APIRequestContext pre-authed as admin@packcatalog.com. */
export async function apiAsAdmin() {
  const now = Date.now();
  // Re-use token within a 5-minute window; still well under 15-min expiry.
  if (cachedAdminToken && now - cachedAdminAt < 5 * 60 * 1000) {
    return { ctx: await makeContext(cachedAdminToken), accessToken: cachedAdminToken };
  }
  const { accessToken } = await loginAs('admin@packcatalog.com', 'password123');
  cachedAdminToken = accessToken;
  cachedAdminAt = now;
  return { ctx: await makeContext(accessToken), accessToken };
}

/** Return an APIRequestContext pre-authed as a customer (existing seeded or new). */
export async function apiAsCustomer(accessToken) {
  return makeContext(accessToken);
}

/**
 * Register a fresh customer via POST /auth/register. Returns their credentials
 * and a ready-to-use APIRequestContext. Per-test isolation without colliding
 * on email addresses.
 */
export async function registerCustomer(prefix = 'e2e') {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `${prefix}-${suffix}@example.test`;
  const password = 'E2eTest!1234';
  const name = `E2E ${prefix} ${suffix}`;

  const ctx = await request.newContext({ baseURL: BACKEND_URL });
  const res = await ctx.post('/api/auth/register', {
    data: { name, email, password },
  });
  if (!res.ok()) {
    const msg = `registerCustomer failed: ${res.status()} ${await res.text()}`;
    await ctx.dispose();
    throw new Error(msg);
  }
  const body = await res.json();
  await ctx.dispose();
  return {
    email,
    password,
    name,
    accessToken: body.accessToken,
    userId: body.user.id,
    api: await makeContext(body.accessToken),
  };
}
