// Helpers for per-test customer lifecycle. Each test gets a unique customer
// via registerCustomer(). This helper drives the Login UI from the resulting
// credentials so downstream UI steps work normally.

import { expect } from '@playwright/test';

/**
 * Drive the Login form with explicit credentials (vs. the seeded customer).
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ email: string, password: string }} creds
 */
export async function loginViaUI(page, creds) {
  await page.goto('/login');
  await page.getByTestId('login-email').fill(creds.email);
  await page.getByTestId('login-password').fill(creds.password);
  await page.getByTestId('login-submit').click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 });
  // Wait for the navbar to acknowledge the auth state
  await expect(page.getByTestId('nav-user-menu')).toBeVisible({ timeout: 15_000 });
}

/**
 * Register a fresh customer through the registration UI. Returns the creds.
 * Prefer this for the mega-flow which wants to exercise the sign-up path.
 */
export async function registerViaUI(page) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const creds = {
    email: `e2e-mega-${suffix}@example.test`,
    password: 'E2eTest!1234',
    name: `E2E Mega ${suffix}`,
  };
  await page.goto('/register');
  await page.getByTestId('register-name').fill(creds.name);
  await page.getByTestId('register-email').fill(creds.email);
  await page.getByTestId('register-password').fill(creds.password);
  await page.getByTestId('register-confirm-password').fill(creds.password);
  await page.getByTestId('register-submit').click();
  await page.waitForURL((url) => !url.pathname.startsWith('/register'), { timeout: 15_000 });
  await expect(page.getByTestId('nav-user-menu')).toBeVisible({ timeout: 15_000 });
  return creds;
}
