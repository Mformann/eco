# PackCatalog — Codex Guide

## Project Overview
B2B packaging e-commerce catalog. React frontend + Node.js/Express backend with SQLite/Prisma.

## Repo Structure
```
packeging-ecom/
├── frontend/     # React 19 + Vite + Tailwind CSS
├── backend/      # Node.js + Express + Prisma (SQLite)
├── TODO.md       # Remaining task list
└── AGENTS.md     # This file
```

## Git Workflow (IMPORTANT)
- **Never commit directly to `main`**
- Every task gets its own feature branch: `feat/<name>`, `fix/<name>`, `docs/<name>`, `chore/<name>`
- Merge back to `main` via Pull Request only
- After each task branch: commit, push, open PR
- Branch naming examples: `feat/backend-init`, `feat/orders-api`, `feat/checkout-flow`

## Backend (Node.js)
- Runtime: Node.js with Express (ES Modules — `"type": "module"`)
- Database: SQLite via Prisma ORM (v5.22)
- Port: `3001`
- Entry point: `backend/server.js`
- Env file: `backend/.env` (see `backend/.env.example`)
- Start: `npm run dev` inside `/backend` (uses nodemon)
- Seed DB: `npm run seed` inside `/backend`

### Backend Structure
```
backend/
├── server.js
├── package.json           # "type": "module"
├── .env.example
├── prisma/
│   └── schema.prisma      # 20+ models (Product, Order, User, Offer, etc.)
├── src/
│   ├── lib/
│   │   ├── prisma.js      # Prisma client singleton
│   │   ├── mailer.js      # Nodemailer transporter
│   │   └── emailService.js # Email templates (verification, invite, order confirmation, etc.)
│   ├── services/
│   │   ├── authService.js    # JWT sign/verify, password hash/compare
│   │   ├── invoiceService.js # PDF invoice generation (pdfkit)
│   │   ├── taxService.js     # GST tax calculation (configurable per category/site)
│   │   └── shippingService.js # Shipping rate calculation (weight/amount rules)
│   ├── middleware/
│   │   ├── requireAuth.js # JWT verification + tokenVersion check
│   │   ├── requireRole.js # Role-based access control
│   │   └── rateLimiter.js # Rate limiting (express-rate-limit, stricter on auth endpoints)
│   └── routes/
│       ├── auth.js        # Register, login, refresh, logout, profile, password reset, email verify
│       ├── categories.js  # Full CRUD
│       ├── subcategories.js # Full CRUD + subcategory-scoped features
│       ├── products.js    # Full CRUD + discount enrichment + stock tracking
│       ├── features.js    # Full CRUD
│       ├── units.js       # Full CRUD
│       ├── users.js       # Admin user management
│       ├── orders.js      # Create, list, detail, status updates, cancel + refund, status emails
│       ├── addresses.js   # Customer address CRUD
│       ├── cart.js        # DB-backed cart (guest + auth sessions)
│       ├── payments.js    # Razorpay order creation, verification, webhook
│       ├── offers.js      # Discount/offer CRUD + active offers endpoint
│       ├── wishlist.js    # Add/remove/list wishlist items
│       ├── invoices.js    # PDF invoice view + download per order
│       ├── settings.js    # Admin: store settings, tax config CRUD, shipping config CRUD
│       ├── reviews.js     # POST /reviews, GET /reviews/products/:id, GET/DELETE /reviews (admin)
│       ├── dashboard.js   # GET /dashboard/stats (admin — live counts + revenue + recent orders)
│       ├── analytics.js   # POST /analytics/track, GET /analytics/summary, GET /analytics/events (admin)
│       ├── contact.js     # Contact form
│       └── upload.js      # Image + video upload with WebP conversion (admin/editor only)
└── scripts/
    └── seed.js
```

### API Endpoints
All prefixed with `/api`.

| Method | Path | Auth? | Notes |
|--------|------|-------|-------|
| POST | /auth/register | No | Customer self-registration |
| POST | /auth/login | No | Returns JWT access + refresh tokens |
| POST | /auth/refresh | No | Rotate refresh token |
| POST | /auth/logout | No | Invalidates tokens |
| GET | /auth/me | Yes | Current user profile |
| PATCH | /auth/me | Yes | Update name/email |
| PATCH | /auth/me/password | Yes | Change password |
| POST | /auth/invite | Admin | Create + invite user |
| POST | /auth/forgot-password | No | Send password reset email |
| POST | /auth/reset-password | No | Reset password with token |
| POST | /auth/send-verification | Yes | Resend email verification |
| POST | /auth/verify-email | No | Verify email with token |
| GET/POST/PUT/DELETE | /categories | CRUD | |
| GET/POST/PUT/DELETE | /subcategories | CRUD | |
| GET/POST/PUT/DELETE | /products | CRUD | GET includes discount info |
| GET/POST/PUT/DELETE | /features | CRUD | |
| GET/POST/PUT/DELETE | /units | CRUD | |
| GET/PATCH/DELETE | /users | Admin | User management |
| POST | /orders | Yes | Create order from cart |
| GET | /orders | Yes | Customer order history |
| GET | /orders/:id | Yes | Order detail |
| GET | /orders/admin | Admin | All orders (paginated) |
| PATCH | /orders/:id/status | Admin | Update order status |
| POST | /orders/:id/cancel | Yes | Cancel order (admin or customer); triggers Razorpay refund if paid |
| GET/POST/PATCH/DELETE | /addresses | Yes | Customer addresses |
| GET/POST/PATCH/DELETE | /cart | Mixed | Guest (header) + auth cart |
| POST | /payments/order | No | Create Razorpay order |
| POST | /payments/verify | No | Verify payment signature |
| GET/POST/PUT/DELETE | /offers | Admin | Offer management |
| GET | /offers/active | No | Active offers (public) |
| GET/POST/DELETE | /wishlist | Yes | Wishlist management |
| GET | /invoices/:orderId | Yes | View invoice for an order |
| GET | /invoices/:orderId/download | Yes | Download PDF invoice |
| GET/PUT | /settings/store | Admin | Store info (name, contact, address, theme) |
| GET/POST/PUT/DELETE | /settings/tax | Admin | GST tax config rules |
| GET/POST/PUT/DELETE | /settings/shipping | Admin | Shipping rate rules |
| POST | /cart/merge | Yes | Merge guest cart into user cart on login |
| POST | /reviews | Yes | Submit a product review (verified purchase check) |
| GET | /reviews/products/:id | No | Get reviews for a product (paginated) |
| GET/DELETE | /reviews | Admin | Review moderation |
| GET | /dashboard/stats | Admin | Live counts: products, orders, users, revenue, recent orders |
| POST | /analytics/track | No | Record a visitor event |
| GET | /analytics/summary | Admin | Visitor analytics summary data |
| GET | /analytics/events | Admin | Paginated visitor event log |
| GET | /settings/public | No | Public store info + theme + home page CMS |
| POST | /orders/quote | Yes | Preview order pricing (tax + shipping) |
| PUT | /products/:id/stock | Admin | Update product stock level |
| GET | /wishlist/ids | Yes | Return wishlist product IDs only |
| GET | /categories/slug/:slug | No | Slug-based category lookup |
| GET | /subcategories/slug/:slug | No | Slug-based subcategory lookup |
| POST | /payments/webhook | No | Razorpay webhook handler |

### Auth
- JWT access tokens (15min) + refresh tokens (7 days) with rotation
- `tokenVersion` pattern for instant revocation on logout and password reset
- Access token in memory, refresh token in httpOnly cookie (secure, sameSite=lax, path=/api/auth)
- `requireAuth` middleware verifies JWT + checks tokenVersion per request
- `requireRole('admin')` middleware for admin-only routes
- Roles: `admin`, `editor`, `customer` (viewer role removed; editor is default staff role)
- Password reset invalidates all sessions (increments `tokenVersion`, deletes all refresh tokens)
- All seeded users have password: `password123`
- Admin user: `admin@packcatalog.com`
- First seeded admin: `alice@packcatalog.com` / `password123` (usr-1)

## Frontend (React)
- Framework: React 19 + Vite
- Styling: Tailwind CSS
- Routing: React Router v6
- Port: `5173` (dev)
- Start: `npm run dev` inside `/frontend`
- Env: `VITE_API_URL` and `VITE_RAZORPAY_KEY_ID` in `frontend/.env`

### Frontend Structure
```
frontend/src/
├── api/
│   ├── client.js        # axios instance with auto-refresh interceptor
│   ├── auth.js          # register, login, updateMe, changePassword, forgotPassword, resetPassword, etc.
│   ├── categories.js
│   ├── subcategories.js
│   ├── products.js
│   ├── features.js
│   ├── units.js
│   ├── users.js         # Admin user management
│   ├── orders.js        # createOrder, getOrders, getAdminOrders, updateOrderStatus, cancelOrder
│   ├── addresses.js
│   ├── cart.js          # Cart with session header management + mergeCart
│   ├── payments.js      # Razorpay createOrder + verifyPayment
│   ├── offers.js        # Offer CRUD
│   ├── wishlist.js      # Wishlist add/remove/list
│   ├── invoices.js      # getInvoice, downloadInvoicePdf
│   ├── reviews.js       # submitReview, getProductReviews
│   ├── contact.js       # submitContact (POST /api/contact)
│   ├── dashboard.js     # getDashboardStats
│   ├── analytics.js     # trackEvent, getAnalytics
│   ├── upload.js        # uploadImages (images + videos)
│   └── settings.js      # getStoreSettings, updateStoreSettings, tax/shipping CRUD
├── context/
│   ├── AuthContext.jsx   # JWT auth with auto-refresh, register/login/logout/refreshUser
│   ├── CartContext.jsx   # Cart state with fetchCart/addItem/updateItem/removeItem/clearCart + error state
│   ├── WishlistContext.jsx # Wishlist IDs with optimistic toggle
│   └── ThemeContext.jsx  # Dynamic theme provider — fetches theme from public settings, sets CSS vars on :root, caches in localStorage
├── components/
│   ├── layout/
│   │   ├── Navbar.jsx         # User dropdown when logged in
│   │   ├── Footer.jsx
│   │   ├── DashboardLayout.jsx # Admin sidebar layout
│   │   └── AccountLayout.jsx   # Customer account sidebar
│   └── ui/
│       ├── Badge.jsx
│       ├── Modal.jsx
│       ├── StepIndicator.jsx
│       └── Breadcrumb.jsx
├── data/
│   └── mockData.js      # Source of truth for DB seed — DO NOT DELETE
└── pages/
    ├── Home.jsx              # Featured products + categories
    ├── CategoryPage.jsx
    ├── SubcategoryPage.jsx
    ├── ProductDetail.jsx     # Product + features + Add to Cart + Razorpay Buy Now + reviews tab
    ├── Cart.jsx              # Cart with Proceed to Checkout
    ├── Checkout.jsx          # 3-step: Cart Review → Address → Payment
    ├── PaymentSuccess.jsx    # Order confirmation with details
    ├── Login.jsx / Register.jsx / AdminLogin.jsx
    ├── ForgotPassword.jsx    # Request password reset email
    ├── ResetPassword.jsx     # Set new password via ?token= link
    ├── VerifyEmail.jsx
    ├── NotFound.jsx          # 404 page for unknown routes
    ├── About.jsx / Contact.jsx
    ├── account/
    │   ├── ProfilePage.jsx
    │   ├── OrdersPage.jsx
    │   ├── OrderDetailPage.jsx
    │   ├── AddressesPage.jsx
    │   ├── WishlistPage.jsx
    │   └── ChangePasswordPage.jsx
    └── dashboard/
        ├── DashboardHome.jsx
        ├── ProductsModule.jsx
        ├── AddEditProduct.jsx
        ├── CategoriesModule.jsx
        ├── FeaturesModule.jsx
        ├── UnitsModule.jsx
        ├── UsersModule.jsx
        ├── OrdersModule.jsx
        ├── OrderDetailAdmin.jsx
        ├── OffersModule.jsx
        ├── ReviewsModule.jsx   # Review moderation (paginated table + delete)
        ├── AnalyticsModule.jsx # Visitor tracking dashboard
        └── SettingsModule.jsx  # Store info, theme config, tax config, shipping rates, page content
```

## Data Model Summary (Prisma)
- **Categories** (5): Boxes, Bags, Labels, Tapes, Protective
- **Subcategories** (12): linked to categories via `categoryId`
- **Products** (20): linked to subcategories, features, images, basePrice, unit, status, featured, SKU, stock
- **Features** (8): configurable product options with price modifiers; scoped per subcategory
- **Users** (10): admin/editor/customer roles (viewer role removed)
- **Orders**: multi-item with OrderItem, OrderStatusHistory, shipping address snapshot, cancellation + refund
- **CartSession + CartItem**: DB-backed cart (guest via UUID, auth via userId)
- **Addresses**: customer shipping addresses with default flag
- **Offers**: percentage/flat discounts scoped to product/category/site
- **WishlistItem**: user-product unique pairs
- **Invoice**: generated PDF invoice per order
- **StoreSettings**: store name, contact, address, theme config (primary/accent colors, pattern type, gradient stops, presets JSON), marketing pixel IDs (Meta/GTM/GA4/TikTok/Pinterest/Snapchat/LinkedIn/Hotjar + analyticsEnabled master gate)
- **TaxConfig**: GST rules (rate, scope, category-specific)
- **ShippingConfig**: shipping rate rules (weight/amount thresholds)
- **Reviews**: fully wired — submit (pending by default), list, admin moderate (approve/reject/hide/delete), verified purchase badge, avg rating on cards (approved + not hidden only)
- **BulkPricingTier**: fully wired — CRUD via product create/update routes, returned in product detail
- **SocialAccount**: model exists, not yet wired (social links use flat StoreSettings fields)

## Known Issues (from full codebase audit)

See `issues.md` for the full 92-issue audit with file references and fix details.

### Critical / Security — ALL 12 FIXED

| # | Issue | PR |
|---|-------|----|
| 1 | Missing `requireRole('admin')` on mutation routes | PR #47 |
| 2 | Unauthenticated payment endpoint + client-supplied amount | PR #49 |
| 3 | Cart `unitPrice` accepted from client (price manipulation) | PR #50 |
| 4 | Double stock decrement race (`/verify` vs `/webhook`) | PR #49 |
| 5 | Stock can go negative (no floor check) | PR #49 |
| 6 | Stock not restored on order cancellation | PR #51 |
| 7 | Cart cleared before payment completes | PR #52 |
| 8 | JWT secrets not validated at startup | PR #53 |
| 9 | No auth-specific rate limiting | PR #54 |
| 10 | XSS in email templates | PR #55 |
| 11 | ID collision via `Date.now()` | PR #56 |
| 12 | Internal error messages exposed to clients (87 catch blocks) | PR #57 |

### High Priority Bugs — ALL FIXED

- ~~Currency display inconsistency: `$` on product pages, `₹` on checkout~~ — FIXED (PR #59)
- ~~ProductDetail has hardcoded star rating (4 stars / 24 reviews) instead of using API data~~ — FIXED (PR #60)
- ~~SubcategoryPage filters are decorative only — do not actually filter~~ — FIXED (PR #61)
- ~~Contact form `handleSubmit` is a no-op (never calls API)~~ — FIXED (PR #62)
- ~~ForgotPassword and ResetPassword frontend pages are missing~~ — FIXED (PR #63)
- ~~Missing ~10 DB indexes~~ — FIXED (PR #64)
- ~~CartContext unhandled promise rejection / no error state~~ — FIXED (PR #65)
- ~~`api/reviews.js` `deleteReview` doesn't unwrap `.data`~~ — FIXED (PR #66)
- ~~OrderDetailAdmin renders duplicate "Total" row~~ — FIXED (PR #67)
- ~~Webhook uses `RAZORPAY_KEY_SECRET` instead of dedicated webhook secret~~ — FIXED (PR #68)
- ~~Guest cart sessions not checked for expiry~~ — FIXED (PR #69)
- ~~Feature→Subcategory relation missing `onDelete: Cascade`~~ — FIXED (PR #70)
- ~~VerifyEmail page links to admin login instead of customer login~~ — FIXED (PR #71)
- ~~No 404 page (unknown routes silently redirect to `/`)~~ — FIXED (PR #72)
- ~~Reset password doesn't invalidate sessions~~ — FIXED (PR #73)
- ~~Refund uses wrong amount field~~ — FIXED (PR #74)
- ~~Modal missing ARIA attributes and focus trap (accessibility)~~ — FIXED (PR #75)
- ~~Webhook raw body capture race condition~~ — FIXED (PR #76)
- ~~StoreSettings not seeded~~ — FIXED (PR #77)
- ~~Seed script doesn't clear all tables~~ — FIXED (PR #78)

### Medium Priority Bugs — ALL FIXED

- ~~No scroll restoration on route changes~~ — FIXED (PR #80)
- ~~Login/Register accessible to authenticated users~~ — FIXED (PR #81)
- ~~No global Express error handler~~ — FIXED (PR #82)
- ~~Upload endpoint lacks admin role check~~ — FIXED (PR #83)
- ~~Offer percentage value not validated for range~~ — FIXED (PR #84)
- ~~No order status transition validation~~ — FIXED (PR #85)
- ~~CORS wide open (`cors()` with no origin restriction)~~ — FIXED (PR #87)
- ~~Missing pagination on users, customer orders, and offers endpoints~~ — FIXED (PR #88)
- ~~Slug generation fails on non-ASCII names~~ — FIXED (PR #90)
- ~~`localStorage` access without try/catch crashes in private browsing~~ — FIXED (PR #91)
- ~~Page title always shows "catalog" — no per-page titles~~ — FIXED (PR #93)

### Active Backlog (from NEXT-STEPS-OPEN-ITEMS.md)

See `NEXT-STEPS-OPEN-ITEMS.md` for the full active backlog with code locations. Summary below:

**P0 — Critical — ALL FIXED**
1. ~~Legacy payment-order flow (`POST /payments/order`) still exists~~ — FIXED (removed legacy route)
2. ~~Order creation is not idempotent~~ — FIXED (returns existing pending order on double-submit)
3. ~~Razorpay order is created before the DB transaction succeeds~~ — FIXED (DB first, Razorpay after, with cleanup on failure)
4. ~~Checkout still allows orders without a real shipping address~~ — FIXED (backend requires addressId, frontend enforces selection)
5. ~~Guest cart merge does not validate stock~~ — FIXED (validates stock per item, partial merge with skipped items)

**P1 — High — ALL FIXED**
6. ~~Bulk pricing UI exists but payload/backend support is still incomplete~~ — FIXED (buildPayload sends bulkPricing, backend persists BulkPricingTier on create/update, GET detail returns tiers)
7. ~~Product SEO fields are still only partly persisted~~ — FIXED (added metaDescription, slug, keywords to Product model + routes + frontend payload)
8. ~~Product wizard validation is too weak~~ — FIXED (step 0 requires description, step 3 requires at least one image)
9. ~~Add/Edit Product initial load has no failure path~~ — FIXED (error state + retry UI on fetch failure)
10. ~~Invoice bank details can never render~~ — FIXED (loads StoreSettings directly from DB in PDF generator)

**P2 — Medium — ALL FIXED**
11. ~~Wishlist context needs a loading state~~ — FIXED
12. ~~Wishlist toggle has a stale-closure bug~~ — FIXED (functional state updates)
13. ~~Wishlist toggle has a double-click race~~ — FIXED (pending ref prevents concurrent toggles)
14. ~~AuthContext swallows guest cart merge failures and clears the guest token anyway~~ — FIXED (only clears on success)
15. ~~Refresh token is still stored in localStorage~~ — FIXED (moved to httpOnly cookie with secure/sameSite/path flags)
16. ~~Cross-tab refresh race still exists~~ — FIXED (BroadcastChannel coordination — one tab refreshes, others pick up the new access token)
17. ~~Orders dashboard search performs duplicate fetches~~ — FIXED (single debounced fetch path)
18. ~~Dashboard breadcrumb is still static~~ — FIXED (derives title from current route)
19. ~~Dashboard notification bell is decorative only~~ — FIXED (removed decorative bell)

**P3 — Low — ALL FIXED**
20. ~~Product list endpoint returns full catalog when `page` is omitted~~ — FIXED (always paginated, default page=1 limit=20)
21. ~~Contact route still lacks proper validation and abuse protection~~ — FIXED (contactLimiter 5/hr, email regex, length limits)
22. ~~Mailer configuration is too loose for production~~ — FIXED (dynamic `secure`, SMTP env validation at startup, `isMailerConfigured` flag)
23. ~~Auth login/register responses are inconsistent~~ — FIXED (login now uses `safeUser()` matching register)
24. ~~Analytics unique-session counting needs DB-side aggregation~~ — FIXED (`COUNT(DISTINCT sessionId)` via raw SQL)
25. ~~Footer legal links still point nowhere~~ — FIXED (Privacy and Terms pages with routes)

**Platform / Optimization — ALL FIXED**
26. ~~App still eagerly imports every page~~ — FIXED (React.lazy + Suspense for all 37 page components)
27. ~~Razorpay script still blocks every page load~~ — FIXED (removed from index.html, loaded on-demand via loadRazorpay utility)
28. ~~Duplicate shared-data fetches~~ — FIXED (CategoriesProvider + StoreSettingsProvider contexts, shared across Navbar/Footer/Home/About/Contact)

**Production Hardening — MOSTLY DONE**
29. ~~Backend Dockerfile, Frontend Dockerfile, Docker Compose~~ — FIXED (multi-stage Dockerfiles, nginx SPA config, dev + prod compose files; backend Dockerfile rewritten as proper two-stage build in PR #108)
30. PostgreSQL migration from SQLite — DEFERRED (requires careful data migration of 14 JSON string fields)
31. ~~Startup env validation for production config~~ — FIXED (DATABASE_URL required; RAZORPAY/FRONTEND_URL fatal in production, warn in dev)
32. Sentry backend/frontend — DEFERRED (requires Sentry account + DSN)
33. ~~Structured logging (pino)~~ — FIXED (pino + pino-pretty, replaced all 114 console.* calls across 21 backend files)
34. ~~CI/CD workflows (GitHub Actions)~~ — FIXED (lint + build frontend, syntax check backend, Docker image builds; lint errors fixed in PR #102)
35. ~~Automated backups~~ — FIXED (SQLite backup script with timestamp + retention pruning, npm run backup)

## Running Locally
```bash
# Terminal 1 — backend
cd backend && npm install && npm run dev

# Terminal 2 — frontend
cd frontend && npm install && npm run dev

# Seed the database (first time only, or to reset)
cd backend && npm run seed
```

## Key Conventions
- Database: SQLite via Prisma (file: `backend/prisma/dev.db`)
- IDs: seeded records use string format (`cat-1`, `sub-1`, `prod-1`); new records use `prefix-{crypto.randomUUID()}` or cuid
- All API responses return JSON; errors follow `{ error: "message" }` shape (generic messages only — internal details logged server-side)
- GET routes are public; mutations require `requireAuth` (some require `requireRole('admin')`)
- JSON string fields used for arrays in SQLite (images, features, selectedOptions, targetIds)
- Razorpay test mode: keys in `.env` files (`RAZORPAY_KEY_ID`, `RAZORPAY_WEBHOOK_SECRET`, `VITE_RAZORPAY_KEY_ID`)
- **Startup validation**: `server.js` validates `JWT_SECRET` and `JWT_REFRESH_SECRET` at boot — exits if missing; warns if `RAZORPAY_WEBHOOK_SECRET` is not set
- **Rate limiting**: General (100/min), login (10/15min), register (5/hr), password reset (5/15min), order creation (30/15min), analytics tracking (60/min per IP), email verification (3/hr per user)
- **Cart pricing**: `unitPrice` is always fetched server-side from `product.basePrice` — never trust client
- **Cart lifecycle**: Cart is only cleared after successful payment (in `/payments/verify` and `/payments/webhook`), not on order creation
- **Cart expiry**: Both guest and authenticated cart sessions are filtered by `expiresAt` — expired sessions are rejected
- **Stock management**: Decremented on payment, restored on cancellation (inside transactions with floor checks)
- **Refunds**: Uses `order.totalAmount || order.amount` to ensure tax and shipping are included in refund amount
- **Email security**: All user-supplied values HTML-escaped via `esc()` in email templates
- **Webhook verification**: Uses `RAZORPAY_WEBHOOK_SECRET` (falls back to `RAZORPAY_KEY_SECRET`); raw body captured via `express.json({ verify })` callback — no race condition
- **Webhook idempotency**: Webhook handler skips status update, history insert, stock decrement, and cart clear when `alreadyPaid` is true — prevents status regression and duplicate processing on Razorpay retries
- **Modal accessibility**: `Modal.jsx` includes `role="dialog"`, `aria-modal`, `aria-labelledby`, focus trap (Tab/Shift+Tab), body scroll lock, and focus restoration. All dashboard modals pass `isOpen={true}` (conditionally rendered, so `isOpen` is always true when mounted).
- **Seed script**: Clears all 25 tables in FK-safe order; seeds StoreSettings with default seller state for tax calculations; uses `upsert` for StoreSettings to preserve admin customizations; products seeded with realistic stock values (50–200)
- **Feature cascade**: Deleting a subcategory automatically cascades to its features (`onDelete: Cascade`)
- **Scroll restoration**: `ScrollToTop` component in `App.jsx` scrolls to top on every route change
- **Auth page guards**: `RedirectIfAuth` component redirects logged-in users away from `/login`, `/register`, `/admin/login` (customers → `/`, admin/editor → `/dashboard`)
- **Global error handler**: `server.js` has a catch-all `(err, req, res, next)` middleware after all routes — logs full stack server-side, returns generic error to client
- **Upload restrictions**: Upload endpoint requires `requireAuth` + `requireRole('admin', 'editor')` — customers cannot upload files
- **Offer validation**: Percentage offers validated to 0–100 range; negative values rejected on both create and update; NaN values rejected; `endDate >= startDate` enforced; PUT validates `type`/`scope` enums same as POST
- **Order status transitions**: State machine (`ALLOWED_TRANSITIONS` map) enforces valid transitions — e.g. `created` → `paid`/`cancelled`. `cancelled` → `refunded` is allowed (for post-cancel refund upgrade). `delivered` and `refunded` are fully terminal.
- **CORS**: In production (`NODE_ENV=production`), CORS is restricted to `ALLOWED_ORIGINS` env var (comma-separated) or `FRONTEND_URL`. In development, all origins are allowed. Credentials are enabled.
- **Pagination**: Users, customer orders, and offers list endpoints accept `page`/`limit` query params (default 20, max 100) and return `{ data, total, page, limit }`. Admin orders endpoint was already paginated.
- **Slug generation**: Shared `generateSlug()` utility in `backend/src/lib/slug.js` handles accented characters (NFD normalization + combining mark removal) and falls back to `item-<shortUUID>` for fully non-Latin names. Used by `categories.js` and `subcategories.js`.
- **`localStorage` safety**: All `localStorage` calls go through `frontend/src/lib/storage.js` wrappers (`getItem`/`setItem`/`removeItem`) that catch exceptions — prevents crashes in private browsing mode or when storage quota is exceeded.
- **Page titles**: Every page component calls `usePageTitle(title)` hook from `frontend/src/hooks/usePageTitle.js`. Titles follow the pattern `"Page | PackCatalog"`. Dynamic pages (product detail, category, order detail) use loaded data for the title. Home page shows just "PackCatalog".
- **Theming**: `brand-blue`/`brand-orange` Tailwind colors are backed by CSS custom properties (`--theme-primary-rgb`, `--theme-accent-rgb`) set by `ThemeContext`. The dashboard is isolated via `.dashboard-shell` CSS scope override so admin UI stays fixed. Gradient support uses inline styles in `Home.jsx` hero/CTA and `Footer.jsx`.
- **Auth input validation**: Email format validated via regex on register, login, forgot-password, invite, and profile update. Max lengths enforced: name 100, email 254, password 128. Refresh token only accepted from httpOnly cookie (no `req.body` fallback).
- **Email change verification**: `PATCH /auth/me` resets `emailVerified` to `false` when email changes, generates a new verification token, and sends a verification email to the new address.
- **Email service safety**: All 6 email functions in `emailService.js` guard against unconfigured SMTP — check `isMailerConfigured` and return early with a pino warning if mailer is not set up. Prevents 500 errors when SMTP env vars are missing.
- **Checkout loading guard**: `Checkout.jsx` checks `!loading && items.length === 0` before redirecting to `/cart`, preventing false redirects while `CartContext` is still fetching. `CartContext` initializes `loading` to `true`.
- **Logout**: Revokes ALL refresh tokens for the user (`deleteMany({ where: { userId } })`), not just the current session token. Combined with `tokenVersion` increment, this invalidates all devices.
- **Cart quantity validation**: `Number.isFinite(qty) && Number.isInteger(qty) && qty >= 1` enforced on add and update. NaN, Infinity, negative, and fractional values rejected with 400.
- **Product route validation**: POST requires `name`, `subcategoryId`, `basePrice`, `unit`; `basePrice` validated as non-negative number. PUT uses `images || []` fallback to prevent data corruption. GET uses `safeParse()` helper for all `JSON.parse` calls — one corrupted row won't crash the endpoint. Negative `limit` query param clamped to 1.
- **Users admin validation**: `role` whitelisted to `['admin', 'editor', 'customer']`, `status` to `['active', 'inactive']`. Email change resets `emailVerified` to `false`.
- **Reviews validation**: `isNaN(r)` check prevents non-numeric ratings from bypassing the 1–5 range check.
- **Shipping rate validation**: `flatRate`, `perSlabRate`, `freeThreshold` reject negative values on both create and update. Zero-weight orders correctly get 0 shipping slabs (not 1).
- **Invoice paise extraction**: Uses integer math (`Math.round(amount * 100)` then modulo) to avoid IEEE-754 floating-point precision issues.
- **Trust proxy**: `app.set('trust proxy', 1)` enabled so `req.ip` reflects the real client IP behind nginx/Docker, fixing per-IP rate limiting.
- **Nginx security headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `X-XSS-Protection: 1; mode=block`, `Referrer-Policy: strict-origin-when-cross-origin`. Also `client_max_body_size 50m` on `/api/` to match backend upload limits.
- **Docker**: Backend Dockerfile uses two-stage build — build stage installs all deps + generates Prisma client, runtime stage has only production deps. Docker Compose volumes mount `/app/prisma/data` (not `/app/prisma`) so schema and migrations aren't hidden.
- **Frontend console calls**: Remaining `console.warn`/`console.error` calls gated behind `import.meta.env.DEV` — stripped in production builds.
- **ThemeContext safety**: `hexToRgb()` validates input and returns default brand-blue RGB on null/undefined/invalid hex.
- **VerifyEmail**: Ref guard prevents React StrictMode double-fire from consuming the verification token twice.
- **sessionStorage safety**: `useTracking.js` wraps all `sessionStorage` access and `JSON.parse` in try/catch — prevents crashes in restricted environments.
- **Frontend JSON safety**: `About.jsx` and `Contact.jsx` use `safeParse()` for CMS JSON fields — malformed data falls back to defaults instead of crashing.
- **Status transition UI**: `OrdersModule` and `OrderDetailAdmin` dropdown menus filter options by `ALLOWED_TRANSITIONS` map, matching backend state machine. Terminal statuses show no options.
- **WishlistPage error handling**: `handleRemove` wrapped in try/catch with inline error banner — failed removal doesn't desync UI or leave errors unhandled.
- **Package.json**: Both packages declare `"engines": { "node": ">=18.17.0" }`. Backend has `"postinstall": "prisma generate"`. Frontend removed unused `@types/react` and `@types/react-dom`.
- **API client**: `BASE_URL` exported from `client.js` as single source of truth; `auth.js` imports it instead of duplicating.
- **Option IDs**: `crypto.randomUUID()` used instead of `Date.now()` in `FeaturesModule` and `AddEditProduct` to prevent collisions on rapid clicks.
- **Contact route logging**: Catch block logs errors via pino before returning 500.
- **`.env.example` files**: Razorpay keys replaced with obvious placeholders (`your_razorpay_key_id_here`).
- **Graceful shutdown**: `server.js` handles `SIGTERM` and `SIGINT` — stops accepting connections, disconnects Prisma, exits cleanly. Prevents in-flight request kills on deploy/container stop.
- **Process error handlers**: `unhandledRejection` and `uncaughtException` handlers log via `logger.fatal` and exit with code 1 — no silent swallowing of errors outside Express middleware.
- **Refresh token rotation**: Delete old + create new token wrapped in `prisma.$transaction()` — atomic, no session loss on server crash between operations.
- **Settings atomicity**: Tax config `isDefault` clear + set operations wrapped in `prisma.$transaction()` — if create/update fails, the clear is rolled back.
- **Delete confirmations**: `FeaturesModule` and `OffersModule` use `window.confirm()` before delete operations — prevents accidental permanent deletions.
- **Product search debounce**: `ProductsModule` debounces search input (400ms) — same pattern as `OrdersModule`, prevents excessive API calls.
- **Cart merge pricing**: Merge endpoint uses current `product.basePrice` instead of stale `guestItem.unitPrice` — consistent with `POST /cart/items` server-side pricing.
- **Seed data**: TaxConfig (3 configs: 18% default, 12%, 5% GST) and ShippingConfig (2 configs: flat ₹50 with free above ₹500, weight-based ₹30/slab) seeded by default.
- **Nginx caching**: `index.html` served with `Cache-Control: no-cache, no-store, must-revalidate` — prevents stale HTML referencing old hashed assets after deployments. Static assets (JS/CSS/images) cached 30 days with `immutable`.
- **Editor role guard**: `OrderDetailAdmin` hides quick action buttons and manual status update form from editor users — only admins see mutation UI. Editors can still view order details and download invoices.
- **OrderDetailPage inline errors**: Cancel and invoice download failures show as inline banners above the order content, not full-page error replacements. Full-page error only shown when initial order fetch fails (`error && !order`).
- **PaymentSuccess auth**: `/payment/success` route wrapped in `RequireAuth` — unauthenticated users redirected to login instead of seeing empty success page.
- **Checkout IGST label**: IGST percentage derived from `quote.items[0].gstRate` instead of hardcoded "18%" — reflects actual tax config.
- **Settings JSON validation**: JSON string fields (`aboutStats`, `teamMembers`, `faqItems`, `featureHighlights`, `themePresets`) validated with `JSON.parse` before storing — malformed JSON rejected with 400.
- **OrderDetailPage currency**: All currency symbols (`₹`/`$`) derived from `order.currency` — header, item rows, and totals are consistent.
- **Checkout payment flow**: `verifyPayment` and `fetchCart` in separate try/catch blocks — cart refresh failure after successful payment no longer shows "Payment verification failed".
- **Catch block HTTP status**: All 11 generic catch blocks in `categories.js`, `subcategories.js`, `products.js`, `features.js`, `units.js` return 500 for unknown errors (not 400). `P2002` (unique constraint) returns 409, `P2003` (FK constraint) returns 400 with descriptive message.
