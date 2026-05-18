# PackCatalog — E2E tests

Playwright suite covering all 6 shipped feature areas plus the existing GST
baseline tests.

## Structure

```
e2e/
├── playwright.config.js          # chromium project, serial workers, webServer (backend + frontend)
├── fixtures/
│   ├── api.js                    # axios-style context helpers (loginAs, apiAsAdmin, registerCustomer)
│   ├── auth.js                   # UI login helpers (customer + admin seeded accounts)
│   ├── customer.js               # UI register + login for per-test customers
│   └── stores.js                 # admin StoreSettings helpers (loyalty, marketing, bot)
├── lib/
│   └── razorpay-stub.js          # browser-side window.Razorpay stub with HMAC-SHA256 signing
└── tests/
    ├── admin-gst.spec.js         # existing — GST config + HSN + invoice flow
    ├── checkout-gst.spec.js      # existing — intra/inter-state GST on checkout
    ├── smoke/
    │   └── full-journey.spec.js  # single test touching all 6 features end-to-end
    └── features/
        ├── review-moderation.spec.js
        ├── product-marketing.spec.js
        ├── analytics-per-ip.spec.js
        ├── support-bot.spec.js
        ├── wallet-returns.spec.js
        └── loyalty-points.spec.js
```

## Run locally

```bash
# One-time:
cd e2e && npm install
npm run install-browsers         # downloads chromium

# Before each test run (resets DB to a clean seeded state):
cd ../backend && npm run seed
cd ../e2e

# Run:
npm test                         # all tests, headless
npm run test:headed              # show the browser
npm run test:ui                  # Playwright UI mode
npm run report                   # open HTML report

# Subsets:
npx playwright test tests/smoke      # mega-flow only (~20s)
npx playwright test tests/features   # 33 focused tests (~40s)
```

## Environment

`playwright.config.js` loads `backend/.env` so `RAZORPAY_KEY_SECRET` is
available for HMAC-signing the verify payload. The webServer block launches
both backend + frontend with `E2E_MODE=1`:

- Rate limits are bypassed (set by `rateLimiter.js`)
- `POST /orders` returns a synthetic Razorpay order ID instead of calling the
  live API
- Everything else (payment verify, webhooks, invoices) runs real code

## Coverage map

| Feature | Spec | Tests |
|---|---|---|
| PR #144 Review moderation | `features/review-moderation.spec.js` | 4 — pending invisibility, admin reject, admin hide, duplicate 409 |
| PR #145 Marketing pixels | `features/product-marketing.spec.js` | 5 — valid save, invalid 400, pixels load gated on `analyticsEnabled`, per-product override |
| PR #146 Analytics per-IP | `features/analytics-per-ip.spec.js` | 4 — IP + UA captured, session backfill on login, by-ip drill-down, session timeline |
| PR #147 Support bot | `features/support-bot.spec.js` | 7 — widget hidden on admin routes, 404 anti-enumeration, message length bounds, online/offline status, offline flag on submission |
| PR #148 Wallet + RMA | `features/wallet-returns.spec.js` | 6 — auto-provision, admin credit/debit, insufficient balance, non-delivered return 400, 404 on approve |
| PR #149 Loyalty points | `features/loyalty-points.spec.js` | 7 — auto-provision, min redeem, multiples-of-rate, insufficient balance, successful convert, disabled-program banner, admin award/revoke |
| **All 6 integrated** | `smoke/full-journey.spec.js` | 1 — 13-step mega-flow covering register → review → approve → pixels → checkout → HMAC verify → loyalty earn → ship/deliver → return → wallet credit → points convert → support bot online → support bot offline |

## Adding new tests

1. Use `fixtures/api.js:registerCustomer()` for per-test fresh customers — avoids state collisions since tests run serially.
2. Use `fixtures/stores.js` helpers for admin StoreSettings config. Always call `resetStoreSettings()` in `afterEach` if you mutate them.
3. Follow the existing kebab-case `data-testid` convention (see `CLAUDE.md` / `AGENTS.md`).
4. Tests run with `workers: 1` (serial) because seed data is shared. Don't rely on parallelism.
