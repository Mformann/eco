// PR #144 — Review moderation focused tests.

import { test, expect } from '@playwright/test';
import { loginAsAdmin } from '../../fixtures/auth.js';
import { registerCustomer, apiAsAdmin } from '../../fixtures/api.js';

test.describe('Review moderation', () => {
  test('review submitted by customer starts as pending and is invisible to guests', async ({ page, request }) => {
    const customer = await registerCustomer('rev-pending');
    try {
      // Submit review via API (faster than UI for this assertion)
      const res = await customer.api.post('/api/reviews', {
        data: { productId: 'prod-1', rating: 5, title: 'Integration test', body: 'Pending review body' },
      });
      expect(res.ok()).toBeTruthy();

      // Public list should NOT include the pending review
      const pub = await request.get('http://localhost:3001/api/reviews/products/prod-1?page=1');
      const data = await pub.json();
      const found = data.reviews.find((r) => r.body === 'Pending review body');
      expect(found).toBeFalsy();

      // And UI reflects it: guest viewer sees it absent
      await page.goto('/product/prod-1');
      await page.getByTestId('tab-reviews').click();
      await expect(page.getByText('Pending review body')).not.toBeVisible({ timeout: 3_000 });
    } finally {
      await customer.api.dispose();
    }
  });

  test('admin rejects review → review does not appear + rejection reason stored', async ({ page }) => {
    const customer = await registerCustomer('rev-reject');
    try {
      const res = await customer.api.post('/api/reviews', {
        data: { productId: 'prod-2', rating: 2, title: 'Buggy', body: 'Reject-me-please' },
      });
      expect(res.ok()).toBeTruthy();
      const submitted = await res.json();

      await loginAsAdmin(page);
      await page.goto('/dashboard/reviews');
      await page.getByTestId('reviews-tab-pending').click();

      // Handle the native prompt for rejection reason
      page.once('dialog', async (dialog) => {
        await dialog.accept('Return window expired');
      });
      await page.getByTestId(`review-reject-${submitted.id}`).click();

      // Reload the rejected tab and confirm presence
      await page.getByTestId('reviews-tab-rejected').click();
      await expect(page.getByTestId(`review-row-${submitted.id}`)).toBeVisible({ timeout: 10_000 });
      await expect(page.getByTestId(`review-row-${submitted.id}`)).toContainText(/Return window expired/i);
    } finally {
      await customer.api.dispose();
    }
  });

  test('admin hides approved review → disappears from product page', async ({ page, request }) => {
    const customer = await registerCustomer('rev-hide');
    try {
      const res = await customer.api.post('/api/reviews', {
        data: { productId: 'prod-5', rating: 5, title: 'Hide me', body: 'Hide-target-body' },
      });
      const review = await res.json();

      // Admin approves via API for speed
      const { ctx: admin } = await apiAsAdmin();
      try {
        await admin.patch(`/api/reviews/${review.id}`, { data: { status: 'approved' } });

        // Visible initially
        const beforeRes = await request.get('http://localhost:3001/api/reviews/products/prod-5?page=1');
        const beforeData = await beforeRes.json();
        expect(beforeData.reviews.some((r) => r.id === review.id)).toBeTruthy();

        // Hide via UI
        await loginAsAdmin(page);
        await page.goto('/dashboard/reviews');
        await page.getByTestId('reviews-tab-approved').click();
        await page.getByTestId(`review-hide-${review.id}`).click();

        // After reload, verify hidden tab has it
        await page.getByTestId('reviews-tab-hidden').click();
        await expect(page.getByTestId(`review-row-${review.id}`)).toBeVisible({ timeout: 10_000 });

        // And public API doesn't include it
        const afterRes = await request.get('http://localhost:3001/api/reviews/products/prod-5?page=1');
        const afterData = await afterRes.json();
        expect(afterData.reviews.some((r) => r.id === review.id)).toBeFalsy();
      } finally {
        await admin.dispose();
      }
    } finally {
      await customer.api.dispose();
    }
  });

  test('duplicate review submission returns 409', async () => {
    const customer = await registerCustomer('rev-dup');
    try {
      const first = await customer.api.post('/api/reviews', {
        data: { productId: 'prod-6', rating: 4, body: 'First' },
      });
      expect(first.ok()).toBeTruthy();

      const second = await customer.api.post('/api/reviews', {
        data: { productId: 'prod-6', rating: 3, body: 'Second' },
      });
      expect(second.status()).toBe(409);
      const err = await second.json();
      expect(err.error).toMatch(/already reviewed/i);
    } finally {
      await customer.api.dispose();
    }
  });
});
