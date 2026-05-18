// PR #145 — Product marketing (site-wide pixels + per-product overrides).

import { test, expect } from '@playwright/test';
import { apiAsAdmin } from '../../fixtures/api.js';
import { configureMarketing, resetStoreSettings } from '../../fixtures/stores.js';

test.describe('Product marketing / pixels', () => {
  test.afterEach(async () => {
    await resetStoreSettings().catch(() => {});
  });

  test('valid Meta pixel ID saves and is returned in /settings/public', async ({ request }) => {
    await configureMarketing({ analyticsEnabled: true, metaPixelId: '9876543210987654' });

    const res = await request.get('http://localhost:3001/api/settings/public');
    const data = await res.json();
    expect(data.metaPixelId).toBe('9876543210987654');
    expect(data.analyticsEnabled).toBeTruthy();
  });

  test('invalid Meta pixel ID returns 400 with readable error', async () => {
    const { ctx: admin } = await apiAsAdmin();
    try {
      // Get current settings first to preserve other fields
      const currentRes = await admin.get('/api/settings/store');
      const current = await currentRes.json();

      const res = await admin.put('/api/settings/store', {
        data: { ...current, metaPixelId: 'not-a-pixel-id' },
      });
      expect(res.status()).toBe(400);
      const err = await res.json();
      expect(err.error).toMatch(/Invalid metaPixelId/i);
    } finally {
      await admin.dispose();
    }
  });

  test('pixels load on storefront when analyticsEnabled=true', async ({ page }) => {
    await configureMarketing({
      analyticsEnabled: true,
      metaPixelId: '1234567890123456',
      gaMeasurementId: 'G-TESTPIXEL',
    });

    await page.goto('/');
    await expect.poll(async () => page.evaluate(() => typeof window.fbq)).toBe('function');
    await expect.poll(async () => page.evaluate(() => typeof window.gtag)).toBe('function');
  });

  test('pixels do NOT load when analyticsEnabled=false', async ({ page }) => {
    await configureMarketing({ analyticsEnabled: false, metaPixelId: '1234567890123456' });

    await page.goto('/');
    // Wait a bit to make sure pixels would have loaded if they were going to
    await page.waitForTimeout(1000);
    const fbqType = await page.evaluate(() => typeof window.fbq);
    expect(fbqType).toBe('undefined');
  });

  test('per-product override is accepted + returned on product detail', async () => {
    const { ctx: admin } = await apiAsAdmin();
    try {
      const updateRes = await admin.put('/api/products/prod-1', {
        data: {
          name: 'Heavy-Duty Corrugated Box',
          subcategoryId: 'sub-1',
          basePrice: 2.5,
          unit: 'pieces',
          metaPixelIdOverride: '1111222233334444',
          gaMeasurementIdOverride: 'G-PRODUCT1',
        },
      });
      expect(updateRes.ok()).toBeTruthy();

      const detailRes = await admin.get('/api/products/prod-1');
      const prod = await detailRes.json();
      expect(prod.metaPixelIdOverride).toBe('1111222233334444');
      expect(prod.gaMeasurementIdOverride).toBe('G-PRODUCT1');
    } finally {
      await admin.dispose();
    }
  });
});
