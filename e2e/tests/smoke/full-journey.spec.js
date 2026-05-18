// Mega-flow: a single customer journey touching all six features.
//
//   PR #144 Review moderation
//   PR #145 Product marketing (site-wide pixels)
//   PR #146 Analytics per-IP
//   PR #147 Support bot + office hours
//   PR #148 Wallet + RMA returns
//   PR #149 Loyalty points + convert to wallet
//
// Runs serially (workers: 1). Uses the seeded admin + a fresh per-run customer
// that gets registered via the UI.

import { test, expect } from '@playwright/test';
import { loginAsAdmin } from '../../fixtures/auth.js';
import { registerViaUI, loginViaUI } from '../../fixtures/customer.js';
import { apiAsAdmin } from '../../fixtures/api.js';
import {
  configureLoyalty,
  configureMarketing,
  configureBot,
  resetStoreSettings,
} from '../../fixtures/stores.js';
import { installRazorpayStub } from '../../lib/razorpay-stub.js';

const RZP_SECRET = process.env.RAZORPAY_KEY_SECRET;

test.describe.configure({ mode: 'serial' });

test('full customer journey — all 6 features', async ({ browser }) => {
  test.slow(); // 3x default timeout

  // Step 0 — Admin setup (via API for speed)
  await configureMarketing({ analyticsEnabled: true, metaPixelId: '1234567890123456', gaMeasurementId: 'G-TESTE2E1' });
  await configureLoyalty({ enabled: true, pointsPerRupee: 1, redeemRate: 10, minRedeem: 100 });
  await configureBot({ enabled: true, schedule: 'always-open' });

  // Fresh browser contexts for customer vs admin so sessions don't cross-contaminate
  const customerContext = await browser.newContext();
  const customerPage = await customerContext.newPage();
  await installRazorpayStub(customerPage, RZP_SECRET);

  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();

  try {
    // ─────────────────────────────────────────────────────────────
    // Step 1: Register fresh customer
    // ─────────────────────────────────────────────────────────────
    const creds = await registerViaUI(customerPage);

    // ─────────────────────────────────────────────────────────────
    // Step 2: Verify support widget visible on storefront + marketing pixels loaded
    // ─────────────────────────────────────────────────────────────
    await customerPage.goto('/');
    await expect(customerPage.getByTestId('support-widget-launcher')).toBeVisible({ timeout: 10_000 });

    // Meta pixel (window.fbq) and GA4 (window.gtag) are injected by pixels.js
    await customerPage.waitForFunction(() => typeof window.fbq === 'function', null, { timeout: 10_000 });
    await customerPage.waitForFunction(() => typeof window.gtag === 'function', null, { timeout: 10_000 });

    // ─────────────────────────────────────────────────────────────
    // Step 3: Open a product, submit a review (will be pending)
    // ─────────────────────────────────────────────────────────────
    await customerPage.goto('/product/prod-1');
    await expect(customerPage.getByTestId('add-to-cart')).toBeVisible();

    await customerPage.getByTestId('tab-reviews').click();
    await expect(customerPage.getByTestId('reviews-empty-state')).toBeVisible();

    // Select 4 stars and submit
    await customerPage.getByTestId('review-rating-4').click();
    await customerPage.getByTestId('review-title').fill('Great product');
    await customerPage.getByTestId('review-body').fill('Works as advertised, sturdy construction.');
    await customerPage.getByTestId('review-submit').click();
    await expect(customerPage.getByTestId('review-pending-banner')).toBeVisible();

    // ─────────────────────────────────────────────────────────────
    // Step 4: Admin approves the review
    // ─────────────────────────────────────────────────────────────
    await loginAsAdmin(adminPage);
    await adminPage.goto('/dashboard/reviews');
    await adminPage.getByTestId('reviews-tab-pending').click();

    // The newly-pending review row — filter by the full unique customer name
    const pendingRow = adminPage.locator('[data-testid^="review-row-"]').filter({ hasText: creds.name }).first();
    await expect(pendingRow).toBeVisible({ timeout: 10_000 });

    // Extract the row's testid to drive the approve button scoped to it
    const reviewId = await pendingRow.getAttribute('data-testid').then((v) => v.replace('review-row-', ''));
    await adminPage.getByTestId(`review-approve-${reviewId}`).click();

    // Wait for the moderation action to flush (the row disappears from pending)
    await expect(pendingRow).not.toBeVisible({ timeout: 10_000 });

    // Customer reloads product → review now visible
    await customerPage.reload();
    await customerPage.getByTestId('tab-reviews').click();
    await expect(customerPage.getByTestId(`review-item-${reviewId}`)).toBeVisible({ timeout: 10_000 });
    await expect(customerPage.getByTestId(`review-item-${reviewId}`)).toContainText('Great product');

    // ─────────────────────────────────────────────────────────────
    // Step 5: Customer needs an address — add one via the UI in checkout
    // ─────────────────────────────────────────────────────────────
    // First add product to cart: prod-3 (₹3.80) × 150 = ₹570 subtotal → free shipping
    // But easier: just add prod-1 (₹2.50) × 250 = ₹625 → free shipping
    // Even easier: bump quantity via the number input + Buy Now
    await customerPage.goto('/product/prod-1');
    await customerPage.getByTestId('product-quantity').fill('250');
    await customerPage.getByTestId('add-to-cart').click();
    // Wait for "Added to Cart!" state
    await expect(customerPage.getByRole('button', { name: /added to cart/i })).toBeVisible({ timeout: 10_000 });

    // Go to cart → checkout
    await customerPage.getByTestId('nav-cart').click();
    await expect(customerPage).toHaveURL(/\/cart/);
    await customerPage.getByTestId('cart-proceed-checkout').click();
    await expect(customerPage).toHaveURL(/\/checkout/);

    // Step 0: continue to addresses
    await customerPage.getByTestId('continue-to-addresses').click();

    // Step 1: add a new delivery address (Gujarat = intra-state)
    await customerPage.getByTestId('add-delivery-address').click();
    await customerPage.getByTestId('delivery-line1').fill('21 Satellite Road');
    await customerPage.getByTestId('delivery-city').fill('Ahmedabad');
    await customerPage.getByTestId('delivery-state').fill('Gujarat');
    await customerPage.getByTestId('delivery-pincode').fill('380015');
    await customerPage.getByTestId('delivery-save-address').click();

    // Same as delivery
    await customerPage.getByTestId('same-as-delivery').check();

    // Continue to payment
    await customerPage.getByTestId('continue-to-payment').click();

    // Assert Gujarat intra-state: CGST + SGST rows
    await expect(customerPage.getByTestId('place-of-supply')).toContainText('Gujarat');
    await expect(customerPage.getByTestId('cgst-row')).toBeVisible();
    await expect(customerPage.getByTestId('sgst-row')).toBeVisible();

    // Wallet section should NOT be visible — balance is 0
    await expect(customerPage.getByTestId('checkout-wallet-section')).not.toBeVisible();

    // Place the order — Razorpay stub fires a successful handler
    await customerPage.getByTestId('place-order').click();
    await customerPage.waitForURL(/\/payment\/success/, { timeout: 20_000 });

    // Extract the orderId from the URL query
    const url = new URL(customerPage.url());
    const orderId = url.searchParams.get('orderId');
    expect(orderId).toBeTruthy();

    // ─────────────────────────────────────────────────────────────
    // Step 6: Loyalty auto-earn visible
    // ─────────────────────────────────────────────────────────────
    await customerPage.goto('/account/loyalty');
    const balanceLocator = customerPage.getByTestId('loyalty-balance');
    await expect(balanceLocator).toBeVisible();
    const balanceText = await balanceLocator.textContent();
    const balance = parseInt(String(balanceText).replace(/[^\d]/g, ''), 10);
    expect(balance).toBeGreaterThan(0); // earned at least a few points

    // ─────────────────────────────────────────────────────────────
    // Step 7: Analytics — admin sees the customer + IP/user-agent captured
    // ─────────────────────────────────────────────────────────────
    await adminPage.goto('/dashboard/analytics');
    // The KPI cards render numeric counts; confirm unique IPs > 0
    await expect(adminPage.getByText(/Unique IPs/i)).toBeVisible({ timeout: 10_000 });

    // Cross-check via API — events exist with ipAddress and userId populated
    const { ctx: adminApi } = await apiAsAdmin();
    try {
      const eventsRes = await adminApi.get('/api/analytics/events?page=1&limit=20');
      expect(eventsRes.ok()).toBeTruthy();
      const { events } = await eventsRes.json();
      expect(events.length).toBeGreaterThan(0);
      const hasAnyIp = events.some((e) => e.ipAddress && e.ipAddress.length > 0);
      expect(hasAnyIp).toBeTruthy();
    } finally {
      await adminApi.dispose();
    }

    // ─────────────────────────────────────────────────────────────
    // Step 8: Admin progresses order paid → processing → shipped → delivered
    // ─────────────────────────────────────────────────────────────
    {
      const { ctx: adminApi2 } = await apiAsAdmin();
      try {
        for (const next of ['processing', 'shipped', 'delivered']) {
          const res = await adminApi2.patch(`/api/orders/${orderId}/status`, {
            data: { status: next, note: `E2E advance to ${next}` },
          });
          expect(res.ok()).toBeTruthy();
        }
      } finally {
        await adminApi2.dispose();
      }
    }

    // ─────────────────────────────────────────────────────────────
    // Step 9: Customer requests a return
    // ─────────────────────────────────────────────────────────────
    await customerPage.goto(`/account/orders/${orderId}`);
    await expect(customerPage.getByTestId('order-request-return')).toBeVisible({ timeout: 10_000 });
    await customerPage.getByTestId('order-request-return').click();

    // Fill the modal — reason is 'damaged' by default; bump qty from 0 to 50
    await customerPage.getByTestId('return-modal-reason').selectOption('damaged');

    // Look up the order's item id from a seen testid
    const qtyInputs = await customerPage.locator('[data-testid^="return-modal-item-qty-"]').all();
    expect(qtyInputs.length).toBeGreaterThan(0);
    await qtyInputs[0].fill('50');
    await customerPage.getByTestId('return-modal-submit').click();

    // Modal closes on success
    await expect(customerPage.getByTestId('return-modal-submit')).not.toBeVisible({ timeout: 10_000 });

    // ─────────────────────────────────────────────────────────────
    // Step 10: Admin approves the return → wallet credited
    // ─────────────────────────────────────────────────────────────
    await adminPage.goto('/dashboard/returns');
    await adminPage.getByTestId('returns-admin-tab-pending').click();

    const returnRow = adminPage.locator('[data-testid^="returns-admin-row-"]').filter({ hasText: creds.name }).first();
    await expect(returnRow).toBeVisible({ timeout: 10_000 });
    const returnId = await returnRow.getAttribute('data-testid').then((v) => v.replace('returns-admin-row-', ''));

    await adminPage.getByTestId(`returns-admin-approve-${returnId}`).click();

    // Set refund amount to ₹200 in the modal
    const refundField = adminPage.getByTestId('approve-return-refund-amount');
    await refundField.fill('200');
    await adminPage.getByTestId('approve-return-submit').click();

    // Modal closes → row moves out of pending
    await expect(adminPage.getByTestId(`returns-admin-approve-${returnId}`)).not.toBeVisible({ timeout: 10_000 });

    // Customer: wallet balance now shows ₹200
    await customerPage.goto('/account/wallet');
    await expect(customerPage.getByTestId('wallet-balance')).toContainText('200', { timeout: 10_000 });

    // ─────────────────────────────────────────────────────────────
    // Step 11: Customer converts loyalty points to wallet credit
    // ─────────────────────────────────────────────────────────────
    await customerPage.goto('/account/loyalty');
    await expect(customerPage.getByTestId('loyalty-balance')).toBeVisible();

    // The conversion input defaults to the max multiple of 10. We want to
    // convert at least 100 (min). If balance >= 100, round down to nearest 10.
    const currentBalanceText = await customerPage.getByTestId('loyalty-balance').textContent();
    const currentBalance = parseInt(String(currentBalanceText).replace(/[^\d]/g, ''), 10);
    expect(currentBalance).toBeGreaterThanOrEqual(100);
    const toConvert = Math.floor(currentBalance / 10) * 10;

    await customerPage.getByTestId('loyalty-convert-amount').fill(String(toConvert));
    await expect(customerPage.getByTestId('loyalty-convert-rupees-preview')).toContainText(String(Math.floor(toConvert / 10)));
    await customerPage.getByTestId('loyalty-convert-submit').click();

    // Success message should appear
    await expect(customerPage.getByText(/Converted \d+ points to/i)).toBeVisible({ timeout: 10_000 });

    // Wallet balance should be 200 + (toConvert / 10)
    await customerPage.goto('/account/wallet');
    const expectedBalance = 200 + Math.floor(toConvert / 10);
    await expect(customerPage.getByTestId('wallet-balance')).toContainText(String(expectedBalance), { timeout: 10_000 });

    // ─────────────────────────────────────────────────────────────
    // Step 12: Support widget — online path
    // ─────────────────────────────────────────────────────────────
    await customerPage.goto('/');
    // Before opening, the launcher's green online dot must be visible
    await expect(customerPage.getByTestId('support-widget-status-online')).toBeVisible({ timeout: 10_000 });
    await customerPage.getByTestId('support-widget-launcher').click();
    await expect(customerPage.getByTestId('support-widget-panel')).toBeVisible();
    await expect(customerPage.getByTestId('support-widget-panel')).toContainText(/Agents online/i);

    // Order status lookup
    await customerPage.getByTestId('support-menu-order-status').click();
    await customerPage.getByTestId('support-order-id').fill(orderId);
    await customerPage.getByTestId('support-order-email').fill(creds.email);
    await customerPage.getByTestId('support-order-lookup-submit').click();
    await expect(customerPage.getByTestId('support-order-result')).toBeVisible({ timeout: 10_000 });
    // Order was returned in step 10; status may be 'refunded' or 'returned'
    await expect(customerPage.getByTestId('support-order-result-status')).toContainText(/returned|refunded/i);
    await customerPage.getByTestId('support-order-result-done').click();

    // Done view appears briefly; click "Back to menu" to return to the main menu
    await expect(customerPage.getByTestId('support-done-view')).toBeVisible();
    await customerPage.getByRole('button', { name: /back to menu/i }).click();

    // Contact form
    await customerPage.getByTestId('support-menu-contact').click();
    await customerPage.getByTestId('support-contact-subject').fill('Thanks for the help');
    await customerPage.getByTestId('support-contact-message').fill('Just wanted to say thanks for the quick return processing!');
    await customerPage.getByTestId('support-contact-submit').click();
    await expect(customerPage.getByTestId('support-done-view')).toBeVisible({ timeout: 10_000 });
    await expect(customerPage.getByTestId('support-done-message')).toContainText(/message|reply/i);

    // ─────────────────────────────────────────────────────────────
    // Step 13: Support bot — offline path
    // ─────────────────────────────────────────────────────────────
    await configureBot({ enabled: true, schedule: 'always-closed' });

    // Close the widget, clear the persisted-open flag, then reload so the
    // widget re-fetches the now-offline status. The gray offline dot should
    // appear on the launcher. Note: the widget persists open/closed state in
    // localStorage (not sessionStorage) via lib/storage.js.
    await customerPage.evaluate(() => {
      try { localStorage.removeItem('pack_support_open'); } catch { /* ignore */ }
    });
    await customerPage.reload();
    await expect(customerPage.getByTestId('support-widget-status-offline')).toBeVisible({ timeout: 10_000 });
    await customerPage.getByTestId('support-widget-launcher').click();
    await expect(customerPage.getByTestId('support-widget-panel')).toContainText(/Agents offline/i);

    await customerPage.getByTestId('support-menu-contact').click();
    await expect(customerPage.getByTestId('support-offline-banner')).toBeVisible();

    // Restore always-open for any downstream tests
    await configureBot({ enabled: true, schedule: 'always-open' });
  } finally {
    await resetStoreSettings().catch(() => {});
    await customerContext.close();
    await adminContext.close();
  }
});
