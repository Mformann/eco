// Stubs `window.Razorpay` in the browser context so Playwright tests can
// drive the "Place Order" flow end-to-end without talking to the real
// Razorpay checkout iframe.
//
// The stub:
//   1. Captures the options passed to `new Razorpay(options)`.
//   2. On `rzp.open()`, computes a real HMAC-SHA256 signature using the
//      secret that was injected into window.__TEST_RZP_SECRET__.
//   3. Calls `options.handler({ razorpay_order_id, razorpay_payment_id,
//      razorpay_signature })` so the frontend's verifyPayment call hits
//      the real backend with a valid signature.

/**
 * Install the stub onto the page via addInitScript, before any navigation.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} secret - RAZORPAY_KEY_SECRET from backend/.env
 */
export async function installRazorpayStub(page, secret) {
  if (!secret) {
    throw new Error(
      '[razorpay-stub] RAZORPAY_KEY_SECRET is required. ' +
      'Check that backend/.env has RAZORPAY_KEY_SECRET set and that ' +
      'playwright.config.js loads it via dotenv.'
    );
  }

  await page.addInitScript((rzpSecret) => {
    // Store the secret on the window for the stub to use.
    window.__TEST_RZP_SECRET__ = rzpSecret;

    // HMAC-SHA256 using Web Crypto API.
    async function hmacSha256Hex(message, secret) {
      const enc = new TextEncoder();
      const key = await crypto.subtle.importKey(
        'raw',
        enc.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
      const bytes = new Uint8Array(sig);
      return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
    }

    class FakeRazorpay {
      constructor(options) {
        this.options = options;
        // Expose capture so tests can assert on it
        window.__LAST_RZP_OPTIONS__ = options;
      }

      async open() {
        const orderId = this.options.order_id;
        const paymentId = `pay_e2e_${Date.now()}`;
        const secret = window.__TEST_RZP_SECRET__;
        const signature = await hmacSha256Hex(`${orderId}|${paymentId}`, secret);

        // Fire the success handler asynchronously to mimic real UX timing
        setTimeout(() => {
          if (this.options.handler) {
            this.options.handler({
              razorpay_order_id: orderId,
              razorpay_payment_id: paymentId,
              razorpay_signature: signature,
            });
          }
        }, 50);
      }

      on() {
        // Razorpay's real API supports event subscription; our stub ignores it.
      }

      close() {
        if (this.options?.modal?.ondismiss) {
          this.options.modal.ondismiss();
        }
      }
    }

    // Install the stub globally — overrides the real Razorpay SDK if it loads.
    window.Razorpay = FakeRazorpay;
  }, secret);
}
