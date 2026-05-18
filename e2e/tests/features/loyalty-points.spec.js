// PR #149 — Loyalty points focused tests.

import { test, expect } from '@playwright/test';
import { registerCustomer, apiAsAdmin } from '../../fixtures/api.js';
import { configureLoyalty, seedLoyaltyPoints, resetStoreSettings } from '../../fixtures/stores.js';

test.describe('Loyalty points', () => {
  test.afterEach(async () => {
    await resetStoreSettings().catch(() => {});
  });

  test('auto-provision empty loyalty account on first read', async () => {
    await configureLoyalty({ enabled: true });
    const customer = await registerCustomer('loy-init');
    try {
      const res = await customer.api.get('/api/loyalty');
      expect(res.ok()).toBeTruthy();
      const body = await res.json();
      expect(body.balance).toBe(0);
      expect(body.lifetime).toBe(0);
      expect(body.settings.enabled).toBeTruthy();
    } finally {
      await customer.api.dispose();
    }
  });

  test('convert below minRedeem returns 400', async () => {
    await configureLoyalty({ enabled: true, minRedeem: 100, redeemRate: 10 });
    const customer = await registerCustomer('loy-min');
    try {
      await seedLoyaltyPoints(customer.userId, 50, 'E2E partial seed');

      const res = await customer.api.post('/api/loyalty/convert', {
        data: { points: 50 },
      });
      expect(res.status()).toBe(400);
      const body = await res.json();
      expect(body.error).toMatch(/Minimum 100 points/i);
    } finally {
      await customer.api.dispose();
    }
  });

  test('convert non-multiple of redeemRate returns 400', async () => {
    await configureLoyalty({ enabled: true, minRedeem: 100, redeemRate: 10 });
    const customer = await registerCustomer('loy-multi');
    try {
      await seedLoyaltyPoints(customer.userId, 500, 'seed');

      const res = await customer.api.post('/api/loyalty/convert', {
        data: { points: 105 }, // min met but not multiple of 10
      });
      expect(res.status()).toBe(400);
      const body = await res.json();
      expect(body.error).toMatch(/multiples of/i);
    } finally {
      await customer.api.dispose();
    }
  });

  test('convert > balance returns 400', async () => {
    await configureLoyalty({ enabled: true, minRedeem: 100, redeemRate: 10 });
    const customer = await registerCustomer('loy-over');
    try {
      await seedLoyaltyPoints(customer.userId, 100, 'seed');

      const res = await customer.api.post('/api/loyalty/convert', {
        data: { points: 500 },
      });
      expect(res.status()).toBe(400);
      const body = await res.json();
      expect(body.error).toMatch(/insufficient/i);
    } finally {
      await customer.api.dispose();
    }
  });

  test('successful conversion debits points + credits wallet in one transaction', async () => {
    await configureLoyalty({ enabled: true, minRedeem: 100, redeemRate: 10 });
    const customer = await registerCustomer('loy-convert');
    try {
      await seedLoyaltyPoints(customer.userId, 500, 'seed');

      // Convert 200 points → ₹20
      const res = await customer.api.post('/api/loyalty/convert', { data: { points: 200 } });
      expect(res.ok()).toBeTruthy();
      const body = await res.json();
      expect(body.pointsRedeemed).toBe(200);
      expect(body.rupeesCredited).toBe(20);

      // Verify balances
      const loyaltyRes = await customer.api.get('/api/loyalty');
      expect((await loyaltyRes.json()).balance).toBe(300);

      const walletRes = await customer.api.get('/api/wallet');
      expect((await walletRes.json()).balance).toBe(20);
    } finally {
      await customer.api.dispose();
    }
  });

  test('disabled program: convert returns 400 and UI shows disabled banner', async ({ page }) => {
    await configureLoyalty({ enabled: false });
    const customer = await registerCustomer('loy-disabled');
    try {
      // Direct API
      const res = await customer.api.post('/api/loyalty/convert', { data: { points: 200 } });
      expect(res.status()).toBe(400);

      // UI side — login + visit page, assert disabled banner
      await page.goto('/login');
      await page.getByTestId('login-email').fill(customer.email);
      await page.getByTestId('login-password').fill(customer.password);
      await page.getByTestId('login-submit').click();
      await page.waitForURL(/^(?!.*\/login)/);

      await page.goto('/account/loyalty');
      await expect(page.getByText(/loyalty program is currently disabled/i)).toBeVisible({ timeout: 10_000 });
    } finally {
      await customer.api.dispose();
    }
  });

  test('admin adjust awards + revokes points', async () => {
    const customer = await registerCustomer('loy-admin-adjust');
    try {
      // Award
      await seedLoyaltyPoints(customer.userId, 1000, 'Bonus award');
      let balanceRes = await customer.api.get('/api/loyalty');
      expect((await balanceRes.json()).balance).toBe(1000);

      // Revoke via negative adjust
      const { ctx: admin } = await apiAsAdmin();
      try {
        const adj = await admin.post(`/api/loyalty/admin/${customer.userId}/adjust`, {
          data: { points: -300, note: 'Corrective adjustment' },
        });
        expect(adj.ok()).toBeTruthy();
      } finally {
        await admin.dispose();
      }

      balanceRes = await customer.api.get('/api/loyalty');
      expect((await balanceRes.json()).balance).toBe(700);
    } finally {
      await customer.api.dispose();
    }
  });
});
