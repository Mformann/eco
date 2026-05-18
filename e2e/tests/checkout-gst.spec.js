import { test, expect } from '@playwright/test';
import { loginAsCustomer, addFirstProductToCart, gotoCartAndStartCheckout } from '../fixtures/auth.js';
import { installRazorpayStub } from '../lib/razorpay-stub.js';

const RZP_SECRET = process.env.RAZORPAY_KEY_SECRET;

test.describe('Checkout — billing/delivery addresses + GST split', () => {
  test.beforeEach(async ({ page }) => {
    // Install Razorpay stub BEFORE any navigation so it's in place when checkout opens the widget
    await installRazorpayStub(page, RZP_SECRET);
    await loginAsCustomer(page);
  });

  test('Gujarat billing → CGST + SGST (intra-state)', async ({ page }) => {
    await addFirstProductToCart(page);
    await gotoCartAndStartCheckout(page);

    // Step 1: Cart Review → Continue
    await page.getByTestId('continue-to-addresses').click();

    // Step 2: Select Maharashtra as delivery, Gujarat as billing (unchecked checkbox)
    await page.getByTestId('delivery-section').waitFor({ state: 'visible' });
    await page.getByTestId('delivery-address-addr-customer-mh').click(); // Maharashtra delivery
    await page.getByTestId('billing-section').waitFor({ state: 'visible' }); // billing is shown by default (checkbox unchecked)
    await page.getByTestId('billing-address-addr-customer-guj').click(); // Gujarat billing

    await page.getByTestId('continue-to-payment').click();

    // Assert Place of Supply + GST split
    const pos = page.getByTestId('place-of-supply');
    await expect(pos).toBeVisible();
    await expect(pos).toContainText('Gujarat');
    await expect(pos).toContainText('Matches seller state');

    await expect(page.getByTestId('cgst-row')).toBeVisible();
    await expect(page.getByTestId('sgst-row')).toBeVisible();
    await expect(page.getByTestId('igst-row')).not.toBeVisible();

    // Click Place Order — the Razorpay stub fires the success handler
    await page.getByTestId('place-order').click();

    // Navigate to the success page
    await page.waitForURL(/\/payment\/success/, { timeout: 20_000 });
    await expect(page.getByRole('heading', { name: /payment successful/i })).toBeVisible();

    // Both addresses are shown on the success page
    await expect(page.getByTestId('success-delivery-address')).toContainText('Mumbai');
    await expect(page.getByTestId('success-billing-address')).toContainText('Ahmedabad');
  });

  test('Maharashtra billing → IGST (inter-state)', async ({ page }) => {
    await addFirstProductToCart(page);
    await gotoCartAndStartCheckout(page);

    await page.getByTestId('continue-to-addresses').click();

    // Delivery = Gujarat, Billing = Maharashtra
    await page.getByTestId('delivery-address-addr-customer-guj').click();
    await page.getByTestId('billing-address-addr-customer-mh').click();

    await page.getByTestId('continue-to-payment').click();

    const pos = page.getByTestId('place-of-supply');
    await expect(pos).toBeVisible();
    await expect(pos).toContainText('Maharashtra');
    await expect(pos).toContainText('Different from seller state');

    await expect(page.getByTestId('igst-row')).toBeVisible();
    await expect(page.getByTestId('cgst-row')).not.toBeVisible();
    await expect(page.getByTestId('sgst-row')).not.toBeVisible();

    await page.getByTestId('place-order').click();
    await page.waitForURL(/\/payment\/success/, { timeout: 20_000 });

    // The billing address shown on the success page should reflect Maharashtra
    await expect(page.getByTestId('success-billing-address')).toContainText('Mumbai');
    await expect(page.getByTestId('success-delivery-address')).toContainText('Ahmedabad');
  });

  test('"Same as delivery" checkbox reuses delivery as billing (Gujarat → CGST+SGST)', async ({ page }) => {
    await addFirstProductToCart(page);
    await gotoCartAndStartCheckout(page);

    await page.getByTestId('continue-to-addresses').click();

    // Pick Gujarat as delivery, then check the box
    await page.getByTestId('delivery-address-addr-customer-guj').click();
    await page.getByTestId('same-as-delivery').locator('input[type="checkbox"]').check();

    // Billing section should disappear now
    await expect(page.getByTestId('billing-section')).not.toBeVisible();

    await page.getByTestId('continue-to-payment').click();

    await expect(page.getByTestId('place-of-supply')).toContainText('Gujarat');
    await expect(page.getByTestId('cgst-row')).toBeVisible();
    await expect(page.getByTestId('sgst-row')).toBeVisible();
    await expect(page.getByTestId('igst-row')).not.toBeVisible();

    await page.getByTestId('place-order').click();
    await page.waitForURL(/\/payment\/success/, { timeout: 20_000 });

    // Billing address should appear with "same as delivery" marker
    await expect(page.getByTestId('success-billing-address')).toContainText('same as delivery');
  });

  test('Validation: cannot continue without billing address when checkbox is unchecked', async ({ page }) => {
    await addFirstProductToCart(page);
    await gotoCartAndStartCheckout(page);

    await page.getByTestId('continue-to-addresses').click();

    // Pick delivery but not billing
    await page.getByTestId('delivery-address-addr-customer-guj').click();
    // Leave billing unselected
    await page.getByTestId('continue-to-payment').click();

    const err = page.getByTestId('checkout-error');
    await expect(err).toBeVisible();
    await expect(err).toContainText(/billing/i);

    // Still on step 2 — payment testids should NOT be visible
    await expect(page.getByTestId('totals-breakdown')).not.toBeVisible();
  });
});
