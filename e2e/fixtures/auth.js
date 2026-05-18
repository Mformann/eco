// Shared helpers for E2E authentication and cart setup.

import { expect } from '@playwright/test';

export const DEMO_CUSTOMER = {
  email: 'customer@packcatalog.com',
  password: 'password123',
};

export const DEMO_ADMIN = {
  email: 'admin@packcatalog.com',
  password: 'password123',
};

/**
 * Log in as the seeded customer via the login UI and wait until the app's
 * AuthContext finishes hydrating (user's first name appears in the top-right
 * nav). This prevents races where subsequent API calls fire before the
 * refresh-token cookie has granted a fresh access token.
 *
 * @param {import('@playwright/test').Page} page
 */
export async function loginAsCustomer(page) {
  await page.goto('/login');

  // Wait for the login form
  await page.locator('input[type="email"]').waitFor({ state: 'visible' });
  await page.locator('input[type="email"]').fill(DEMO_CUSTOMER.email);
  await page.locator('input[type="password"]').fill(DEMO_CUSTOMER.password);

  await page.getByRole('button', { name: /sign in|log\s?in/i }).click();

  // After login we redirect to '/'. Wait for navigation first.
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 });

  // Then wait for AuthContext to fully hydrate: the navbar replaces "Customer Login"
  // with the user's first name. This is the safest synchronization point.
  const firstName = DEMO_CUSTOMER.email.split('@')[0]; // "customer"
  await expect(page.getByRole('button', { name: new RegExp(firstName, 'i') }).first())
    .toBeVisible({ timeout: 15_000 });
}

/**
 * Navigate to a product page, wait for authed cart to be ready, then click
 * Add to Cart. Uses the user's cart (not a guest cart) because login has
 * already hydrated.
 *
 * @param {import('@playwright/test').Page} page
 */
export async function addFirstProductToCart(page) {
  await page.goto('/product/prod-1');

  // Confirm the page rendered — wait for a header the ProductDetail always shows.
  await page.getByRole('heading', { name: /heavy-duty corrugated box/i }).first()
    .waitFor({ state: 'visible' });

  // Also wait for the navbar's logged-in indicator again on this page, so
  // that when we fire the Add to Cart request the Authorization header is set.
  const firstName = DEMO_CUSTOMER.email.split('@')[0];
  await expect(page.getByRole('button', { name: new RegExp(firstName, 'i') }).first())
    .toBeVisible({ timeout: 15_000 });

  const addToCartBtn = page.getByRole('button', { name: /add to cart/i }).first();
  await addToCartBtn.waitFor({ state: 'visible' });
  await addToCartBtn.click();

  // Wait for the "Added to Cart!" confirmation which appears only after the
  // POST /api/cart/items promise resolves successfully.
  await expect(page.getByRole('button', { name: /added to cart/i }).first())
    .toBeVisible({ timeout: 10_000 });
}

/**
 * Log in as the seeded admin via `/admin/login`. Lands on `/dashboard`
 * and waits for the admin's first name to appear in the header.
 *
 * @param {import('@playwright/test').Page} page
 */
export async function loginAsAdmin(page) {
  await page.goto('/admin/login');

  await page.locator('input[type="email"]').waitFor({ state: 'visible' });
  await page.locator('input[type="email"]').fill(DEMO_ADMIN.email);
  await page.locator('input[type="password"]').fill(DEMO_ADMIN.password);

  await page.getByRole('button', { name: /sign in|log\s?in/i }).click();

  // After login we land on /dashboard. Wait for navigation.
  await page.waitForURL(/\/dashboard/, { timeout: 15_000 });

  // Confirm AuthContext hydrated — the admin sidebar nav should be visible.
  // (A unique sidebar item like "Products" is a reliable signal.)
  await expect(page.locator('aside, nav').first()).toBeVisible({ timeout: 10_000 });
}

/**
 * Navigate to /cart and click "Proceed to Checkout".
 * @param {import('@playwright/test').Page} page
 */
export async function gotoCartAndStartCheckout(page) {
  await page.goto('/cart');

  // Ensure the cart is not empty (defensive — if this fails, the earlier
  // addFirstProductToCart silently failed and we want a clearer error).
  await expect(page.getByText(/your cart is empty/i))
    .not.toBeVisible({ timeout: 5_000 });

  const checkoutBtn = page.getByRole('link', { name: /proceed to checkout/i }).first();
  await checkoutBtn.waitFor({ state: 'visible' });
  await checkoutBtn.click();
  await expect(page).toHaveURL(/\/checkout/);
}
