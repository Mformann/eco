// Mobile + desktop compatibility suite.
//
// This spec runs under two Playwright projects:
//   - chromium (desktop, 1280×720)
//   - mobile-chrome (Pixel 5, 393×851)
//
// It verifies that every feature's UI surface renders and is interactable
// on both viewports. It does NOT re-run exhaustive feature logic — the
// feature specs cover that on desktop. This spec focuses on responsive
// rendering + critical touch/click paths.

import { test, expect } from '@playwright/test';
import { registerCustomer, apiAsAdmin } from '../../fixtures/api.js';
import {
  configureLoyalty,
  configureMarketing,
  configureBot,
  seedWalletCredit,
  seedLoyaltyPoints,
  resetStoreSettings,
} from '../../fixtures/stores.js';
import {
  isMobileViewport,
  clickCart,
  clickLoginLink,
  clickAccount,
  expectLoggedIn,
  expectLoggedOut,
} from '../../fixtures/viewport.js';

test.describe('Compatibility — mobile + desktop', () => {
  test.beforeAll(async () => {
    // Enable features so their UI renders
    await configureMarketing({ analyticsEnabled: true, metaPixelId: '1234567890123456', gaMeasurementId: 'G-TESTCOMPAT' });
    await configureLoyalty({ enabled: true, pointsPerRupee: 1, redeemRate: 10, minRedeem: 100 });
    await configureBot({ enabled: true, schedule: 'always-open' });
  });

  test.afterAll(async () => {
    await resetStoreSettings().catch(() => {});
  });

  test('home page renders with nav + support widget', async ({ page }, testInfo) => {
    await page.goto('/');

    // Support widget launcher is positioned bottom-right with fixed pixel
    // offsets. It must be visible on both viewports without overlap.
    await expect(page.getByTestId('support-widget-launcher')).toBeVisible({ timeout: 10_000 });

    // Logged-out nav state must be reachable on both viewports
    await expectLoggedOut(page);

    // Verify no horizontal overflow on mobile (common responsive bug)
    if (await isMobileViewport(page)) {
      const overflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > window.innerWidth + 1;
      });
      expect(overflow, 'home page should not overflow horizontally on mobile').toBeFalsy();
    }

    testInfo.annotations.push({ type: 'viewport', description: `${await page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`)}` });
  });

  test('login + register UI works on both viewports', async ({ page }) => {
    await page.goto('/');
    await clickLoginLink(page);
    await expect(page).toHaveURL(/\/login/);

    // Form fields must be interactable on both viewports
    await expect(page.getByTestId('login-email')).toBeVisible();
    await expect(page.getByTestId('login-password')).toBeVisible();
    await expect(page.getByTestId('login-submit')).toBeVisible();

    // Try an invalid login — we should stay on /login (server returns 401)
    await page.getByTestId('login-email').fill('nonexistent-compat-user@example.test');
    await page.getByTestId('login-password').fill('wrong-password');
    await page.getByTestId('login-submit').click();
    // Stay on login page — any 4xx keeps us here
    await page.waitForTimeout(1500);
    await expect(page).toHaveURL(/\/login/);

    // Go to register
    await page.getByRole('link', { name: /sign up/i }).click();
    await expect(page).toHaveURL(/\/register/);
    await expect(page.getByTestId('register-name')).toBeVisible();
    await expect(page.getByTestId('register-email')).toBeVisible();
    await expect(page.getByTestId('register-password')).toBeVisible();
    await expect(page.getByTestId('register-submit')).toBeVisible();
  });

  test('product detail: add-to-cart button + reviews tab visible', async ({ page }) => {
    // Use prod-5 (Retail Folding Carton, stock 180) — the smoke mega-flow
    // depletes prod-1's 150-unit stock, so compat tests running after it
    // would hit an out-of-stock disabled button.
    await page.goto('/product/prod-5');

    // Core CTAs must be visible without horizontal scrolling
    await expect(page.getByTestId('add-to-cart')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('buy-now')).toBeVisible();
    await expect(page.getByTestId('product-quantity')).toBeVisible();

    // Tabs should render and be clickable
    await expect(page.getByTestId('tab-description')).toBeVisible();
    await expect(page.getByTestId('tab-reviews')).toBeVisible();

    await page.getByTestId('tab-reviews').click();
    await expect(page.getByTestId('reviews-empty-state')).toBeVisible({ timeout: 10_000 });

    // No overflow
    if (await isMobileViewport(page)) {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      expect(overflow).toBeFalsy();
    }
  });

  test('cart page + checkout step 0 render on both viewports', async ({ page }) => {
    // Add an item via the product page first
    await page.goto('/product/prod-5');
    await page.getByTestId('add-to-cart').click();
    await expect(page.getByRole('button', { name: /added to cart/i })).toBeVisible({ timeout: 10_000 });

    await clickCart(page);
    await expect(page).toHaveURL(/\/cart/);

    // Cart row + CTA must be visible
    await expect(page.getByRole('heading', { name: /your cart/i })).toBeVisible();
    await expect(page.getByTestId('cart-proceed-checkout')).toBeVisible();

    await page.getByTestId('cart-proceed-checkout').click();
    await expect(page).toHaveURL(/\/(login|checkout)/);
  });

  test('account pages (wallet + loyalty) render with balance cards', async ({ page, request }) => {
    const customer = await registerCustomer(`compat-acct-${Date.now()}`);
    try {
      // Seed balances so the UI shows something
      await seedWalletCredit(customer.userId, 250, 'compat test');
      await seedLoyaltyPoints(customer.userId, 550, 'compat test');

      // Log in via UI so AuthContext hydrates
      await page.goto('/login');
      await page.getByTestId('login-email').fill(customer.email);
      await page.getByTestId('login-password').fill(customer.password);
      await page.getByTestId('login-submit').click();
      await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15_000 });
      await expectLoggedIn(page);

      // Wallet page
      await page.goto('/account/wallet');
      await expect(page.getByTestId('wallet-balance')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByTestId('wallet-balance')).toContainText('250');

      // Loyalty page — conversion form must be usable
      await page.goto('/account/loyalty');
      await expect(page.getByTestId('loyalty-balance')).toBeVisible();
      await expect(page.getByTestId('loyalty-balance')).toContainText('550');
      await expect(page.getByTestId('loyalty-convert-amount')).toBeVisible();
      await expect(page.getByTestId('loyalty-convert-submit')).toBeVisible();

      // No overflow on account pages
      if (await isMobileViewport(page)) {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        expect(overflow).toBeFalsy();
      }

      // Expect `request` parameter is used elsewhere — silence lint
      expect(request).toBeTruthy();
    } finally {
      await customer.api.dispose();
    }
  });

  test('support widget panel is usable on both viewports', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('support-widget-launcher')).toBeVisible({ timeout: 10_000 });
    await page.getByTestId('support-widget-launcher').click();

    const panel = page.getByTestId('support-widget-panel');
    await expect(panel).toBeVisible();
    await expect(panel).toContainText(/agents online/i);

    // All three menu actions must be visible and tappable
    await expect(page.getByTestId('support-menu-order-status')).toBeVisible();
    await expect(page.getByTestId('support-menu-faq')).toBeVisible();
    await expect(page.getByTestId('support-menu-contact')).toBeVisible();

    // Tap contact and verify form fields render
    await page.getByTestId('support-menu-contact').click();
    await expect(page.getByTestId('support-contact-name')).toBeVisible();
    await expect(page.getByTestId('support-contact-email')).toBeVisible();
    await expect(page.getByTestId('support-contact-message')).toBeVisible();
    await expect(page.getByTestId('support-contact-submit')).toBeVisible();

    // On mobile the panel is 22rem wide but viewport is 393px — ensure it
    // doesn't get clipped off-screen (no negative x, no overflow beyond viewport)
    if (await isMobileViewport(page)) {
      const box = await panel.boundingBox();
      expect(box).toBeTruthy();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(393 + 1);
    }
  });

  test('admin dashboard renders + sidebar navigable on both viewports', async ({ page }) => {
    await page.goto('/admin/login');
    // AdminLogin.jsx uses id=admin-email / id=admin-password (no testids)
    await page.locator('#admin-email').fill('admin@packcatalog.com');
    await page.locator('#admin-password').fill('password123');
    await page.getByRole('button', { name: /sign in/i }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 15_000 });

    // On mobile, open the sidebar drawer. On desktop, sidebar is always visible.
    if (await isMobileViewport(page)) {
      await expect(page.getByTestId('dashboard-sidebar-toggle')).toBeVisible();
      await page.getByTestId('dashboard-sidebar-toggle').click();
    }

    // Core nav entries must be visible
    const sidebar = page.locator('aside').first();
    await expect(sidebar.getByRole('link', { name: /^Reviews$/ })).toBeVisible({ timeout: 10_000 });
    await expect(sidebar.getByRole('link', { name: /^Returns$/ })).toBeVisible();
    await expect(sidebar.getByRole('link', { name: /^Wallets$/ })).toBeVisible();
    await expect(sidebar.getByRole('link', { name: /^Loyalty$/ })).toBeVisible();
    await expect(sidebar.getByRole('link', { name: /^Support$/ })).toBeVisible();

    // Navigate to Reviews
    await sidebar.getByRole('link', { name: /^Reviews$/ }).click();
    await expect(page).toHaveURL(/\/dashboard\/reviews/);
    await expect(page.getByTestId('reviews-tab-pending')).toBeVisible({ timeout: 10_000 });

    // On mobile, the sidebar drawer stays open after a NavLink click. Close
    // via the X button inside the sidebar header, then reopen to navigate
    // to Returns.
    if (await isMobileViewport(page)) {
      await page.getByTestId('dashboard-sidebar-close').click();
      // Wait for slide-out animation to complete so the toggle isn't obscured
      await page.waitForTimeout(400);
      await page.getByTestId('dashboard-sidebar-toggle').click();
    }
    await sidebar.getByRole('link', { name: /^Returns$/ }).click();
    await expect(page).toHaveURL(/\/dashboard\/returns/);
    await expect(page.getByTestId('returns-admin-tab-pending')).toBeVisible({ timeout: 10_000 });
  });

  test('checkout wallet redemption UI works on both viewports', async ({ page }) => {
    const customer = await registerCustomer(`compat-checkout-${Date.now()}`);
    try {
      await seedWalletCredit(customer.userId, 500, 'compat test');

      await page.goto('/login');
      await page.getByTestId('login-email').fill(customer.email);
      await page.getByTestId('login-password').fill(customer.password);
      await page.getByTestId('login-submit').click();
      await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15_000 });

      // Add an item to cart
      await page.goto('/product/prod-5');
      await page.getByTestId('add-to-cart').click();
      await expect(page.getByRole('button', { name: /added to cart/i })).toBeVisible({ timeout: 10_000 });

      // Checkout
      await clickCart(page);
      await page.getByTestId('cart-proceed-checkout').click();
      await page.getByTestId('continue-to-addresses').click();

      // Add an address
      await page.getByTestId('add-delivery-address').click();
      await page.getByTestId('delivery-line1').fill('21 Compat Street');
      await page.getByTestId('delivery-city').fill('Ahmedabad');
      await page.getByTestId('delivery-state').fill('Gujarat');
      await page.getByTestId('delivery-pincode').fill('380015');
      await page.getByTestId('delivery-save-address').click();
      await page.getByTestId('same-as-delivery').check();
      await page.getByTestId('continue-to-payment').click();

      // Wallet section must render with the seeded balance
      await expect(page.getByTestId('checkout-wallet-section')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByTestId('checkout-wallet-balance')).toContainText('500');

      await page.getByTestId('checkout-wallet-enable').check();
      await expect(page.getByTestId('checkout-wallet-amount')).toBeVisible();

      // No overflow during checkout on mobile
      if (await isMobileViewport(page)) {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        expect(overflow).toBeFalsy();
      }
    } finally {
      await customer.api.dispose();
    }
  });

  test('logout flow works on both viewports', async ({ page }) => {
    const customer = await registerCustomer(`compat-logout-${Date.now()}`);
    try {
      await page.goto('/login');
      await page.getByTestId('login-email').fill(customer.email);
      await page.getByTestId('login-password').fill(customer.password);
      await page.getByTestId('login-submit').click();
      await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15_000 });
      await expectLoggedIn(page);

      // Logout via the viewport-aware helper
      const { clickLogout } = await import('../../fixtures/viewport.js');
      await clickLogout(page);

      await expectLoggedOut(page);
    } finally {
      await customer.api.dispose();
    }
  });
});

// Stub: make sure apiAsAdmin is exported (silences lint on unused import in case tests are trimmed)
test('admin API reachable (sanity)', async () => {
  const { ctx } = await apiAsAdmin();
  try {
    const res = await ctx.get('/api/settings/public');
    expect(res.ok()).toBeTruthy();
  } finally {
    await ctx.dispose();
  }
});
