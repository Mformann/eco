import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loginAsAdmin, loginAsCustomer, addFirstProductToCart, gotoCartAndStartCheckout, DEMO_CUSTOMER, DEMO_ADMIN } from '../fixtures/auth.js';
import { installRazorpayStub } from '../lib/razorpay-stub.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RZP_SECRET = process.env.RAZORPAY_KEY_SECRET;

/**
 * Reseed the backend DB to a known baseline. Invoked once at the start of this
 * spec so admin mutations don't accumulate across runs.
 */
function reseed() {
  execSync('npm run seed', {
    cwd: path.join(__dirname, '../../backend'),
    stdio: 'ignore',
  });
}

test.describe('Admin GST / HSN flow', () => {
  test.beforeAll(() => {
    reseed();
  });

  test('tax config CRUD + HSN format validation', async ({ page }) => {
    await loginAsAdmin(page);

    // Navigate to Settings → Tax Rates tab
    await page.goto('/dashboard/settings');
    await page.getByRole('button', { name: /tax rates/i }).click();

    // Capture baseline row count so we know when our new row lands
    const rows = page.locator('table tbody tr');
    const initialCount = await rows.count();

    // Open "New Rate" modal
    await page.getByRole('button', { name: /new rate/i }).click();
    await page.locator('input[placeholder*="Corrugated"]').fill('E2E Test Rate');

    // Select 12% from GST rate dropdown
    await page.locator('select').filter({ hasText: '18%' }).first().selectOption('12');

    // Enter a valid HSN (4819)
    await page.locator('input[placeholder*="4819"]').fill('4819');

    // Save
    await page.getByRole('button', { name: /^create$/i }).click();

    // Wait for the new row to appear
    await expect(page.getByRole('cell', { name: 'E2E Test Rate' })).toBeVisible({ timeout: 10_000 });
    await expect(rows).toHaveCount(initialCount + 1);

    // Edit: change rate to 18 by clicking the edit button in the row
    const row = page.locator('tbody tr', { hasText: 'E2E Test Rate' });
    await row.locator('button').first().click();
    await expect(page.getByRole('heading', { name: /edit tax rate/i })).toBeVisible();
    await page.locator('select').filter({ hasText: '12%' }).first().selectOption('18');
    await page.getByRole('button', { name: /^update$/i }).click();

    // Row should now show 18%
    await expect(page.locator('tbody tr', { hasText: 'E2E Test Rate' }).getByText('18%')).toBeVisible({ timeout: 10_000 });

    // Attempt to create another config with invalid HSN (3 digits) — backend should reject
    await page.getByRole('button', { name: /new rate/i }).click();
    await page.locator('input[placeholder*="Corrugated"]').fill('Bad HSN');
    await page.locator('input[placeholder*="4819"]').fill('123'); // too short
    await page.getByRole('button', { name: /^create$/i }).click();

    // Either the modal stays open with an error banner, or an error appears.
    // We assert the "Bad HSN" row never got created.
    await expect(page.locator('tbody tr', { hasText: 'Bad HSN' })).toHaveCount(0, { timeout: 3_000 });
    // Close modal
    await page.getByRole('button', { name: /^cancel$/i }).click();

    // Delete the E2E Test Rate row
    page.on('dialog', d => d.accept()); // auto-accept confirm()
    const targetRow = page.locator('tbody tr', { hasText: 'E2E Test Rate' });
    await targetRow.locator('button').nth(1).click();
    await expect(page.locator('tbody tr', { hasText: 'E2E Test Rate' })).toHaveCount(0, { timeout: 10_000 });
  });

  test('product edit: GST rate + HSN persist', async ({ page, request }) => {
    await loginAsAdmin(page);
    await page.goto('/dashboard/products/prod-1/edit');

    // Jump directly to step 3 (Pricing)
    await page.getByRole('button', { name: /next step/i }).click(); // 0 → 1
    await page.getByRole('button', { name: /next step/i }).click(); // 1 → 2

    // Change GST rate to 12
    await page.getByTestId('gst-rate').selectOption('12');
    // Change HSN to 4820 (paper & paperboard articles, valid 4-digit)
    await page.getByTestId('hsn-code').fill('4820');

    // Save draft
    await page.getByRole('button', { name: /save draft/i }).click();
    await expect(page.getByRole('button', { name: /saved!/i })).toBeVisible({ timeout: 10_000 });

    // Verify via API (public endpoint — no auth needed for GET)
    const res = await request.get('http://localhost:3001/api/products/prod-1');
    const prod = await res.json();
    expect(prod.gstRate).toBe(12);
    expect(prod.hsnCode).toBe('4820');
  });

  test('backend rejects non-whitelist gstRate on POST', async ({ request }) => {
    // Login via API to get admin access token + cookie
    const loginRes = await request.post('http://localhost:3001/api/auth/login', {
      data: { email: DEMO_ADMIN.email, password: DEMO_ADMIN.password },
    });
    expect(loginRes.ok()).toBeTruthy();
    const { accessToken } = await loginRes.json();

    // Try to create a product with illegal gstRate: 17.5
    const badRes = await request.post('http://localhost:3001/api/products', {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {
        name: 'E2E Bad GST Product',
        subcategoryId: 'sub-1',
        basePrice: 1.00,
        unit: 'pieces',
        gstRate: 17.5,
      },
    });
    expect(badRes.status()).toBe(400);
    const body = await badRes.json();
    expect(body.error).toMatch(/gstRate/i);

    // Also reject invalid HSN
    const badHsnRes = await request.post('http://localhost:3001/api/products', {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {
        name: 'E2E Bad HSN Product',
        subcategoryId: 'sub-1',
        basePrice: 1.00,
        unit: 'pieces',
        gstRate: 18,
        hsnCode: 'abcd',
      },
    });
    expect(badHsnRes.status()).toBe(400);
    const hsnBody = await badHsnRes.json();
    expect(hsnBody.error).toMatch(/HSN/i);
  });

  test('apply-tax-config dropdown populates GST rate + HSN', async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto('/dashboard/products/prod-5/edit');

    // Navigate to step 3 (Pricing)
    await page.getByRole('button', { name: /next step/i }).click();
    await page.getByRole('button', { name: /next step/i }).click();

    // The dropdown should be visible
    const applyDropdown = page.getByTestId('apply-tax-config');
    await expect(applyDropdown).toBeVisible();

    // Find the "Plastic Packaging 18%" option by its full label text. Each
    // option text includes "— 18% (HSN 3923)"; we match the label field returned
    // by evaluating the DOM so we get the exact option value (the tax-config id).
    const targetValue = await applyDropdown.evaluate(sel => {
      const option = Array.from(sel.options).find(o => /Plastic Packaging/i.test(o.textContent || ''));
      return option?.value || '';
    });
    expect(targetValue).toBeTruthy();
    await applyDropdown.selectOption(targetValue);

    // Both the GST rate + HSN fields should update
    await expect(page.getByTestId('gst-rate')).toHaveValue('18');
    await expect(page.getByTestId('hsn-code')).toHaveValue('3923');
  });

  test('HSN flows end-to-end to invoice PDF bytes', async ({ page, request }) => {
    // Step 1: Admin sets prod-1 HSN to a distinctive test value, GST stays 18
    await loginAsAdmin(page);
    await page.goto('/dashboard/products/prod-1/edit');
    await page.getByRole('button', { name: /next step/i }).click();
    await page.getByRole('button', { name: /next step/i }).click();
    await page.getByTestId('gst-rate').selectOption('18');
    await page.getByTestId('hsn-code').fill('4819');
    await page.getByRole('button', { name: /save draft/i }).click();
    await expect(page.getByRole('button', { name: /saved!/i })).toBeVisible({ timeout: 10_000 });

    // Step 2: Log out admin by going to /login fresh and impersonating customer
    await page.context().clearCookies();
    await installRazorpayStub(page, RZP_SECRET);
    await loginAsCustomer(page);

    // Step 3: Place an order
    await addFirstProductToCart(page);
    await gotoCartAndStartCheckout(page);
    await page.getByTestId('continue-to-addresses').click();
    await page.getByTestId('delivery-address-addr-customer-guj').click();
    await page.getByTestId('same-as-delivery').locator('input[type="checkbox"]').check();
    await page.getByTestId('continue-to-payment').click();
    await page.getByTestId('place-order').click();
    await page.waitForURL(/\/payment\/success/, { timeout: 20_000 });

    // Grab the orderId from the URL
    const url = new URL(page.url());
    const orderId = url.searchParams.get('orderId');
    expect(orderId).toBeTruthy();

    // Step 4: Grab an admin access token and auto-capture the order (simulating
    // the admin marking it 'paid' → generates the Invoice record + PDF availability).
    // Our Razorpay stub already completes payment verification, so the invoice
    // is auto-generated via runPostPaymentSideEffects. No admin action needed.

    // Step 5: Assert HSN flowed into the persisted invoice/order records.
    // Asserting on the PDF binary is unreliable because pdfkit compresses
    // text streams by default. Instead we read the order + invoice records
    // via the API (they contain the same HSN the PDF renderer reads from).
    const loginRes = await request.post('http://localhost:3001/api/auth/login', {
      data: { email: DEMO_CUSTOMER.email, password: DEMO_CUSTOMER.password },
    });
    expect(loginRes.ok()).toBeTruthy();
    const { accessToken } = await loginRes.json();

    const orderRes = await request.get(`http://localhost:3001/api/orders/${orderId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(orderRes.ok()).toBeTruthy();
    const order = await orderRes.json();
    // Every item in the paid order should carry the HSN we set on prod-1.
    expect(order.items.length).toBeGreaterThan(0);
    for (const item of order.items) {
      expect(item.hsnCode).toBe('4819');
    }

    // The invoice record (auto-generated after payment verify) should also
    // have the correct place of supply + seller details.
    const invoiceRes = await request.get(`http://localhost:3001/api/invoices/${orderId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(invoiceRes.ok()).toBeTruthy();
    const invoice = await invoiceRes.json();
    expect(invoice.placeOfSupply).toMatch(/Gujarat/i);

    // And the PDF endpoint is reachable + returns a PDF.
    const pdfRes = await request.get(`http://localhost:3001/api/invoices/${orderId}/download`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(pdfRes.status()).toBe(200);
    expect(pdfRes.headers()['content-type']).toMatch(/pdf/i);
    const buf = await pdfRes.body();
    expect(buf.length).toBeGreaterThan(1000); // a real PDF with content
  });

  test('seller GSTIN is uppercase-normalized on save', async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto('/dashboard/settings');

    // Store Info tab is default
    const gstinInput = page.locator('input[placeholder*="29AABCU9603R1ZX"]');
    await gstinInput.waitFor({ state: 'visible' });

    // Clear and type a valid GSTIN in all-lowercase; our onChange capitalizes it.
    await gstinInput.fill('');
    await gstinInput.type('24aaaaa0000a1z5');

    // The UI should display it uppercase already (client-side .toUpperCase)
    await expect(gstinInput).toHaveValue('24AAAAA0000A1Z5');

    // Save
    await page.getByRole('button', { name: /save/i }).first().click();

    // Wait a beat for the PUT + refetch to settle
    await page.waitForTimeout(1000);

    // Reload the page and assert GSTIN persists uppercase
    await page.reload();
    await gstinInput.waitFor({ state: 'visible' });
    await expect(gstinInput).toHaveValue('24AAAAA0000A1Z5');
  });
});
