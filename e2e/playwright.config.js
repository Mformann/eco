import 'dotenv/config';
import { defineConfig, devices } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load backend .env so tests can access RAZORPAY_KEY_SECRET for HMAC signing.
// The backend normally loads this file itself when we spawn it via webServer.
dotenv.config({ path: path.join(__dirname, '../backend/.env') });

// Override VITE_API_URL for the frontend dev server so it points at the
// locally-running backend rather than any ngrok URL defined in frontend/.env.
const FRONTEND_API_URL = 'http://localhost:3001/api';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  // E2E tests mutate the DB (seeded data) so run them serially.
  workers: 1,
  retries: 0,
  reporter: [
    ['html', { open: 'never' }],
    ['list'],
  ],
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
    video: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 20_000,
  },
  projects: [
    {
      // Full suite — mega-flow, feature specs, GST tests, and compatibility spec
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // Compatibility-only project — runs compatibility.spec.js on a
      // mobile viewport (Pixel 5, 393×851 DPR 2.75). Keeps per-feature
      // tests desktop-only (they hit APIs) while proving core UI works
      // on a phone-sized viewport.
      name: 'mobile-chrome',
      use: { ...devices['Pixel 5'] },
      testMatch: /compatibility\.spec\.js$/,
    },
  ],
  webServer: [
    {
      // Backend API
      command: 'npm run dev',
      cwd: path.join(__dirname, '../backend'),
      url: 'http://localhost:3001/api/categories',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      stdout: 'pipe',
      stderr: 'pipe',
      env: {
        NODE_ENV: 'development',
        PORT: '3001',
        // Disables rate limiting for the duration of the test run.
        // Honored only when NODE_ENV !== 'production' (see rateLimiter.js).
        E2E_MODE: '1',
        // Allow httpOnly refresh cookie to flow over plain http://localhost.
        // Production still uses secure=true + sameSite=none by default.
        COOKIE_SECURE: 'false',
        COOKIE_SAMESITE: 'lax',
      },
    },
    {
      // Frontend
      command: 'npm run dev -- --port 5173 --strictPort',
      cwd: path.join(__dirname, '../frontend'),
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      stdout: 'pipe',
      stderr: 'pipe',
      env: {
        VITE_API_URL: FRONTEND_API_URL,
        VITE_RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || 'rzp_test_e2e',
      },
    },
  ],
});
