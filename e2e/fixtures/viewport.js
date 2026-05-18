// Helpers that abstract desktop vs mobile layout differences.
//
// On desktop, the main nav is inline (md:flex) and the dashboard sidebar
// is always visible (md:ml-64). On mobile, the nav collapses behind a
// hamburger (data-testid=nav-mobile-toggle) and the dashboard sidebar is
// a drawer (opened via data-testid=dashboard-sidebar-toggle).
//
// These helpers pick the right testid based on the browser's viewport
// width so test code can be written once and run on both.

import { expect } from '@playwright/test';

// Tailwind `md` breakpoint is 768px.
const MD_BREAKPOINT = 768;

/** True when the current viewport is below Tailwind's md breakpoint. */
export async function isMobileViewport(page) {
  return page.evaluate(() => window.innerWidth < 768);
}

/**
 * Click the cart link. On mobile, opens the hamburger first.
 * @param {import('@playwright/test').Page} page
 */
export async function clickCart(page) {
  if (await isMobileViewport(page)) {
    await page.getByTestId('nav-mobile-toggle').click();
    await page.getByTestId('nav-mobile-cart').click();
    return;
  }
  await page.getByTestId('nav-cart').click();
}

/**
 * Click "Customer Login" link. On mobile, opens the hamburger first.
 */
export async function clickLoginLink(page) {
  if (await isMobileViewport(page)) {
    await page.getByTestId('nav-mobile-toggle').click();
    await page.getByTestId('nav-mobile-login-link').click();
    return;
  }
  await page.getByTestId('nav-login-link').click();
}

/**
 * Click "My Account". On mobile, opens the hamburger first.
 */
export async function clickAccount(page) {
  if (await isMobileViewport(page)) {
    await page.getByTestId('nav-mobile-toggle').click();
    await page.getByTestId('nav-mobile-account-link').click();
    return;
  }
  await page.getByTestId('nav-user-menu').click();
  const link = page.getByTestId('nav-account-link');
  await link.waitFor({ state: 'visible', timeout: 10_000 });
  await link.click();
}

/**
 * Logout. On mobile, opens the hamburger first.
 * Desktop: open user menu dropdown, then click Sign Out inside it.
 */
export async function clickLogout(page) {
  if (await isMobileViewport(page)) {
    const toggle = page.getByTestId('nav-mobile-toggle');
    await toggle.waitFor({ state: 'visible', timeout: 10_000 });
    await toggle.click();
    const logout = page.getByTestId('nav-mobile-logout');
    await logout.waitFor({ state: 'visible', timeout: 10_000 });
    await logout.click();
    return;
  }
  await page.getByTestId('nav-user-menu').click();
  const logout = page.getByTestId('nav-logout');
  await logout.waitFor({ state: 'visible', timeout: 10_000 });
  await logout.click();
}

/**
 * Assert the auth state is "logged in" by checking for at least one
 * logged-in signal that works on both viewports.
 */
export async function expectLoggedIn(page) {
  if (await isMobileViewport(page)) {
    const toggle = page.getByTestId('nav-mobile-toggle');
    await toggle.waitFor({ state: 'visible', timeout: 10_000 });
    await toggle.click();
    await expect(page.getByTestId('nav-mobile-account-link')).toBeVisible({ timeout: 10_000 });
    await toggle.click(); // close
    return;
  }
  await expect(page.getByTestId('nav-user-menu')).toBeVisible({ timeout: 10_000 });
}

/**
 * Assert the auth state is "logged out". Navbar.handleLogout navigates to
 * /login after clearing session, so this helper always navigates home first
 * to bring the navbar into view regardless of where the logout landed.
 */
export async function expectLoggedOut(page) {
  await page.goto('/');
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
  if (await isMobileViewport(page)) {
    const toggle = page.getByTestId('nav-mobile-toggle');
    await toggle.waitFor({ state: 'visible', timeout: 10_000 });
    await toggle.click();
    await expect(page.getByTestId('nav-mobile-login-link')).toBeVisible({ timeout: 10_000 });
    await toggle.click();
    return;
  }
  await expect(page.getByTestId('nav-login-link')).toBeVisible({ timeout: 10_000 });
}

export { MD_BREAKPOINT };
