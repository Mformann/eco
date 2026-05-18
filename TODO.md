# PackCatalog — Master TODO

Consolidated from: 50-agent codebase audit (April 2026), FEATURES.md, and NEXT-STEPS-OPEN-ITEMS.md.

> **Note:** `FEATURES.md` describes the wrong stack (Fastify/TypeScript/Stripe/Zod) — the actual stack is Express/JavaScript/Razorpay. All 15 features from FEATURES.md are implemented except the items listed below. `NEXT-STEPS-OPEN-ITEMS.md` is fully completed (35/35 items fixed, 2 deferred).

---

## Critical / High Priority

### ~~1. "Buy Now" button calls removed backend endpoint~~ — FIXED (PR #133)
- **Files:** `frontend/src/api/payments.js:3-4`, `frontend/src/pages/ProductDetail.jsx:195-248`
- `POST /payments/order` was removed (P0 fix #1) but the frontend `createOrder()` still calls it
- Every "Buy Now" click returns a 404
- Also sends client-supplied `amount` (price manipulation vector) and skips address/tax/shipping
- **Fix:** Buy Now now adds to cart and navigates to `/checkout`, using the secure cart-based flow. Removed dead `createOrder` export from `payments.js`.

### ~~2. Dashboard modals broken — missing `isOpen` prop~~ — FIXED (PR #110)
- **Files:** `CategoriesModule.jsx:192`, `FeaturesModule.jsx:211`, `OffersModule.jsx:266`, `SettingsModule.jsx:1126,1147,1179,1201,1233,1268,1293`
- `Modal.jsx:71` returns `null` when `isOpen` is falsy
- These modules use conditional rendering (`{condition && <Modal>}`) but never pass `isOpen={true}`
- All CRUD modals in these modules silently never render
- `UnitsModule.jsx` is the only module that correctly passes `isOpen`
- **Fix:** Add `isOpen={true}` (or the relevant boolean) to every `<Modal>` usage, or change `Modal` to default `isOpen` to `true` when the component is mounted

### ~~3. Webhook unconditionally overwrites order status~~ — FIXED (PR #113)
- **File:** `backend/src/routes/payments.js:200-209`
- Webhook always writes `status: 'captured'` even when `alreadyPaid` is true
- Can regress `processing`/`shipped` orders back to `captured`
- Creates duplicate `OrderStatusHistory` entries on every Razorpay retry
- **Fix:** Skip status update and history insert when `alreadyPaid` is true

### ~~4. Insufficient stock silently skipped during payment~~ — FIXED (PR #137)
- **File:** `backend/src/routes/payments.js:90-100`, `payments.js:213-221`
- When `product.stock < item.quantity`, code logs a warning but continues
- Order is still marked `paid` — customer gets confirmation for items not actually reserved
- **Fix:** `decrementStockWithTracking()` returns items with insufficient stock; `recordStockWarning()` creates OrderStatusHistory entry listing affected items. Applied to both `/verify` and `/webhook`.

### ~~5. Webhook skips invoice generation and confirmation email~~ — FIXED (PR #137)
- **File:** `backend/src/routes/payments.js:192-231`
- `/verify` generates invoice + sends email (lines 103-121), but webhook does not
- If user closes browser after payment, webhook is the only processing path — customer never gets confirmation
- **Fix:** Extracted `runPostPaymentSideEffects()` shared by `/verify` and `/webhook`. Webhook now generates invoice + sends email after transaction.

### ~~6. Admin status update to `refunded` is label-only~~ — FIXED (PR #137)
- **File:** `backend/src/routes/orders.js:397-465`
- `ALLOWED_TRANSITIONS` permits `paid -> refunded`, `processing -> refunded`
- But the handler is purely a status label change — no Razorpay refund, no stock restoration
- **Fix:** Removed `refunded` from all manual transition maps (backend + 2 frontend files). Refunds only happen through Cancel endpoint which does actual Razorpay refund + stock restoration.

### ~~7. Order cancellation can double-refund~~ — FIXED
- **File:** `backend/src/routes/orders.js:472-549`
- Razorpay refund call happens BEFORE the DB transaction (line 506)
- Two concurrent cancellation requests can both issue separate refund API calls
- Also double-restores stock (lines 520-525)
- **Fix:** Restructured cancel handler: Phase 1 atomically re-reads order inside `$transaction`, validates status, sets to `cancelled`, and restores stock. Phase 2 issues Razorpay refund only after transaction commits (order is now `cancelled`, blocking concurrent requests). On refund success, upgrades to `refunded`. On failure, logs error and records history for manual retry.

### ~~8. Stale order reuse — idempotency too broad~~ — FIXED (PR #138)
- **File:** `backend/src/routes/orders.js:146-163`
- Finds ANY `created` order for the user, not one matching current cart contents
- Abandoned orders with stale items/amounts are returned on next checkout
- No expiry/cleanup for `created` orders
- **Fix:** Only reuse orders younger than 30 min with matching cart contents (product:quantity hash). Stale/mismatched orders auto-cancelled.

### ~~9. Cross-tab token refresh race causes logout~~ — FIXED (PR #133 + #143)
- **File:** `frontend/src/api/client.js:22-97`, `backend/src/routes/auth.js`
- `isRefreshing` flag is per-tab (not shared)
- Two tabs with expired tokens both call `POST /auth/refresh` — first succeeds, second fails
- **Fix:** Backend catches P2025 (PR #133). Frontend uses `navigator.locks.request('auth-refresh')` to ensure only one tab refreshes at a time (PR #143). Falls back to per-tab flag when Locks API unavailable.

### ~~10. Email change doesn't reset `emailVerified`~~ — FIXED (PR #114)
- **File:** `backend/src/routes/auth.js:219-247`
- `PATCH /auth/me` stores new email without setting `emailVerified: false`
- New email is implicitly "verified" without verification
- **Fix:** When email changes, set `emailVerified: false`, generate new verification token, send verification email

### ~~11. Checkout empty-cart redirect races with cart loading~~ — FIXED (PR #111)
- **File:** `frontend/src/pages/Checkout.jsx:40-42`
- Effect redirects to `/cart` when `items.length === 0`
- On mount, `CartContext` is still loading (`items` is `[]`)
- User is redirected before cart data loads
- **Fix:** Add `loading` check: `if (!loading && items.length === 0) navigate('/cart')`

### ~~12. Login/AdminLogin session leak on role mismatch~~ — FIXED
- **Files:** `frontend/src/pages/Login.jsx:28-33`, `frontend/src/pages/AdminLogin.jsx:28-33`
- `login()` establishes full session (access token + cart merge) BEFORE checking role
- On role mismatch, `logout()` is called — but cart merge side effects already ran
- `logout()` is also not awaited
- **Fix:** Split `login()` into `authenticate()` (API call only, no side effects) + `finalizeLogin()` (sets tokens, user state, merges cart). Login/AdminLogin now call `authenticate()` first, check role, and only call `finalizeLogin()` on success. On role mismatch, `await apiLogout()` cleans up the server session without touching client state or cart.

### ~~13. Backend Dockerfile — Prisma build broken~~ — FIXED (PR #108)
- **File:** `backend/Dockerfile:6,12,17`
- `npm ci --production` skips devDependencies, but `prisma` is a devDep
- `npx prisma generate` (line 12) and `prisma migrate deploy` (line 17) will fail
- **Fix:** Use a two-stage build: install all deps in build stage, run `prisma generate`, copy to lean runtime stage

### ~~14. Docker Compose — Prisma volume hides migrations~~ — FIXED (PR #108)
- **Files:** `docker-compose.yml:11`, `docker-compose.prod.yml:13`
- `backend-data:/app/prisma` named volume overwrites the `prisma/` directory from the image
- New schema changes and migrations are hidden by stale volume contents
- In production, `prisma migrate deploy` becomes a no-op on new deploys
- **Fix:** Don't mount a volume over `/app/prisma` — only persist the database file

### ~~15. Product PUT corrupts data when `images` is omitted~~ — FIXED (PR #106)
- **File:** `backend/src/routes/products.js:316`
- `JSON.stringify(images)` with no fallback — `undefined` produces the string `"undefined"` or JS `undefined`
- POST uses `images || []` but PUT does not
- **Fix:** Add `images || []` fallback: `JSON.stringify(images || [])`

### ~~16. Unguarded `JSON.parse` crashes product listing~~ — FIXED (PR #107)
- **File:** `backend/src/routes/products.js:19-20`
- `parseProduct` calls `JSON.parse(p.images)` and `JSON.parse(p.features)` with no try/catch
- One corrupted DB row crashes `GET /products` with a 500 for all users
- Same issue in feature detail at `products.js:191-192` and `enrichWithOffers` at `products.js:76,79`
- **Fix:** Wrap all `JSON.parse` calls in try/catch with sensible fallbacks (`[]`)

### ~~17. `OrderItem.product` cascade deletes order history~~ — FIXED
- **File:** `backend/prisma/schema.prisma:233`
- `onDelete: Cascade` on `OrderItem.product` relation
- Deleting a product destroys all `OrderItem` records — historical orders lose their line items
- **Fix:** Changed to `onDelete: Restrict`. Product delete endpoint now checks for existing order items first and returns 409 with a message to set the product to "inactive" instead. Prisma migration applied.

### ~~18. All products seeded with `stock: 0`~~ — FIXED (PR #107)
- **File:** `backend/scripts/seed.js:44-65`
- Product model defaults `stock` to 0; seed script doesn't set it
- After `npm run seed`, no product can be purchased (stock validation blocks checkout)
- **Fix:** Add realistic `stock` values (e.g., 50-200) to seeded products

### ~~19. No TaxConfig or ShippingConfig seeded~~ — FIXED (PR #122)
- **File:** `backend/scripts/seed.js:94-210`
- Both tables are cleared but never re-populated
- `taxService.js` falls back to hardcoded 18%, `shippingService.js` defaults to free shipping
- Order pricing calculations produce unexpected results
- **Fix:** Seed default GST config (18% standard) and default shipping config

### ~~20. Razorpay test secret in `.env.example`~~ — FIXED (PR #106)
- **File:** `backend/.env.example:14-15`
- Contains what appears to be real test keys: `rzp_test_SZ5ZlmPtJWBjCR` / `CWamT4OlFhmiGF2L7x8LOXrd`
- Also in `frontend/.env.example:2`
- **Fix:** Replace with obvious placeholders like `your_razorpay_key_id_here` and rotate the exposed keys

---

## Medium Priority

### ~~21. No `trust proxy` — rate limiting broken behind reverse proxy~~ — FIXED (PR #106)
- **File:** `backend/server.js:58` (missing)
- Express defaults `trust proxy` to `false`
- Behind nginx/Docker, `req.ip` is always the proxy IP — all users share one rate-limit bucket
- **Fix:** Add `app.set('trust proxy', 1)` after app creation

### ~~22. No graceful shutdown~~ — FIXED (PR #118)
- **File:** `backend/server.js:125`
- No SIGTERM/SIGINT handlers — in-flight requests killed on deploy/container stop
- Prisma connection never cleanly disconnected
- **Fix:** Store server reference, add `process.on('SIGTERM', () => server.close(...))`

### ~~23. No `unhandledRejection` / `uncaughtException` handlers~~ — FIXED (PR #120)
- **File:** `backend/server.js` (missing)
- Unhandled rejections outside Express middleware are silently swallowed or crash with no logging
- **Fix:** Add process handlers that log via pino and exit on uncaught exceptions

### ~~24. Email functions crash when SMTP not configured~~ — FIXED (PR #115)
- **File:** `backend/src/lib/emailService.js:34,56,79,102,130,194,213`
- All email functions call `transporter.sendMail()` — `transporter` is `null` when SMTP vars are missing
- Registration at `auth.js:73` fails with 500 despite user being created
- **Fix:** Guard all `sendMail` calls with `if (!transporter)` early return or `isMailerConfigured` check

### ~~25. Logout doesn't revoke all refresh tokens~~ — FIXED (PR #107)
- **File:** `backend/src/routes/auth.js:174-204`
- Deletes only the single refresh token from the request (line 191)
- Other-device sessions survive — next refresh on another device succeeds
- **Fix:** `deleteMany({ where: { userId } })` instead of `deleteMany({ where: { token } })`

### ~~26. `send-verification` has no rate limiting~~ — FIXED (PR #112)
- **File:** `backend/src/routes/auth.js:380`
- Authenticated endpoint with no rate limiter
- User can spam unlimited verification emails
- **Fix:** Add rate limiter (e.g., 3 requests per hour)

### ~~27. Cart — no quantity validation~~ — FIXED (PR #107)
- **File:** `backend/src/routes/cart.js:97,151`
- `Number(quantity)` accepts NaN, Infinity, negative, fractional values
- NaN propagates into Prisma; negative quantities create negative subtotals
- **Fix:** Validate `Number.isFinite(qty) && Number.isInteger(qty) && qty > 0`

### ~~28. Cart merge copies stale `unitPrice`~~ — FIXED (PR #121)
- **File:** `backend/src/routes/cart.js:268`
- Merge creates/updates cart items with `guestItem.unitPrice` instead of current `product.basePrice`
- Inconsistent with `POST /items` which always uses server-side pricing
- **Fix:** Fetch product and use `product.basePrice` during merge

### ~~29. Category delete cascades with no safety check~~ — FIXED (PR #138)
- **File:** `backend/src/routes/categories.js:95-104`
- Single `DELETE /categories/:id` destroys all subcategories, products, features, reviews, order items
- No count of affected children, no soft-delete, no `?force=true` parameter
- **Fix:** Counts child subcategories + products, returns 409 with counts. Requires `?force=true` to confirm cascade.

### ~~30. Invoice — floating-point paise extraction bug~~ — FIXED (PR #106)
- **File:** `backend/src/services/invoiceService.js:53-54`
- `Math.round((amount - rupees) * 100)` has IEEE-754 precision issues
- `amountToWords(0.295)` produces 29 paise instead of 30
- **Fix:** `const total = Math.round(amount * 100); const rupees = Math.floor(total / 100); const paise = total % 100;`

### ~~31. Invoice number generation race condition~~ — FIXED (PR #138)
- **File:** `backend/src/services/invoiceService.js:20-33`
- Two concurrent invoice creations can read the same sequence number
- Second creation fails on unique constraint (`P2002`) with no retry
- **Fix:** Retry loop (max 3 attempts) catches P2002 and retries with next available sequence number.

### ~~32. Shipping — zero-weight order charged 1 slab~~ — FIXED (PR #106)
- **File:** `backend/src/services/shippingService.js:30`
- `Math.ceil(0 / 500) || 1` = `0 || 1` = `1` — zero-weight orders get charged for 1 slab
- **Fix:** `Math.ceil(totalWeightGrams / 500)` without the `|| 1` fallback, or handle 0 explicitly

### ~~33. Nginx — no security headers~~ — FIXED (PR #107)
- **File:** `frontend/nginx.conf:1-31`
- Missing: `X-Content-Type-Options`, `X-Frame-Options`, `X-XSS-Protection`, `Referrer-Policy`, `Content-Security-Policy`
- **Fix:** Add `add_header` directives in the `server` block

### ~~34. Nginx — no `client_max_body_size`~~ — FIXED (PR #106)
- **File:** `frontend/nginx.conf:13-18`
- Default 1MB limit silently rejects image/video uploads with 413 error
- Backend allows 50MB per file
- **Fix:** Add `client_max_body_size 50m;` in the `/api/` location block

### ~~35. `About.jsx` / `Contact.jsx` — unguarded `JSON.parse`~~ — FIXED (PR #107)
- **Files:** `frontend/src/pages/About.jsx:108-109`, `frontend/src/pages/Contact.jsx:52`
- `JSON.parse(settings.aboutStats)`, `JSON.parse(settings.teamMembers)`, `JSON.parse(settings.faqItems)`
- Malformed CMS data crashes the entire page
- **Fix:** Wrap in try/catch with fallback to defaults

### 36. Navbar mega-menu is mouse-only
- **File:** `frontend/src/components/layout/Navbar.jsx:53-105`
- Opens on `onMouseEnter`/`onMouseLeave` only
- No keyboard trigger (Enter/Space), no `onFocus`/`onBlur`, no arrow key navigation
- Keyboard users cannot access category/subcategory links
- **Fix:** Add `onClick` toggle, `onKeyDown` for Enter/Space, Escape to close, focus management

### 37. Accessibility gaps across frontend
- No skip navigation link (`App.jsx`)
- 10+ icon-only buttons lack `aria-label` (Navbar, ProductDetail, Home, StepIndicator)
- Tab widget in ProductDetail has no ARIA roles (`role="tablist"`, `role="tab"`, `role="tabpanel"`)
- Breadcrumb missing `aria-label="Breadcrumb"` and `aria-current="page"`
- StepIndicator missing `aria-label` on step buttons and `aria-current="step"`
- Loading spinners have no `role="status"` or accessible text
- Dynamic error messages lack `role="alert"`
- Form inputs not linked to labels via `htmlFor`/`id` across all auth pages
- **Fix:** Address incrementally, prioritizing keyboard navigation and screen reader essentials

### ~~38. SubcategoryPage filters hidden on mobile~~ — FIXED (PR #140)
- **File:** `frontend/src/pages/SubcategoryPage.jsx:180`
- `hidden lg:block` on filter sidebar — no toggle, drawer, or bottom sheet for mobile
- ~50% of viewport sizes have no filter access
- **Fix:** Added mobile filter drawer (slide-in from right) with backdrop + toggle button visible below `lg`.

### ~~39. Hover colors break dynamic theming~~ — FIXED (PR #140)
- **Files:** `frontend/tailwind.config.js:8-9`, components throughout
- `brand-blue`/`brand-orange` use CSS variables for base colors
- But `hover:bg-blue-800`, `hover:bg-orange-600` etc. are hardcoded Tailwind palette values (~100+ instances)
- When admin changes theme, base color changes but hover states stay default blue/orange
- **Fix:** Replaced 16 hardcoded hover classes on customer-facing pages with `hover:bg-brand-blue/90` / `hover:bg-brand-orange/90` / `hover:bg-brand-blue/10` which respect CSS vars. Dashboard excluded (isolated).

### ~~40. Customer-facing images missing `onError` handlers~~ — FIXED (PR #140)
- **Files:** `Home.jsx:239`, `SubcategoryPage.jsx:281`, `ProductDetail.jsx:287,694`, `CategoryPage.jsx:78,108`, `WishlistPage.jsx:52`, `ProductsModule.jsx:155`
- 12 `<img>` tags on customer-facing pages have no fallback for broken URLs
- Also missing null guards on `images[0]` access — `undefined` src shows broken image icon
- **Fix:** Shared `imgFallback.js` with placeholder SVG. `onError={handleImgError}` on all 12 `<img>` tags + `images?.[0]` optional chaining.

---

## Low Priority

### ~~41. Refresh token accepted from request body (weakens httpOnly)~~ — FIXED (PR #107)
- **File:** `backend/src/routes/auth.js:133,175`
- `req.cookies?.refreshToken || req.body?.refreshToken` — body fallback weakens cookie security
- **Fix:** Remove `req.body` fallback if all clients use cookie-based refresh

### ~~42. No email format validation on auth endpoints~~ — FIXED (PR #105)
- **File:** `backend/src/routes/auth.js:49,93,285,346`
- Email checked for presence but not format — `"x"` passes validation
- **Fix:** Add basic email regex check

### ~~43. No max-length validation on auth inputs~~ — FIXED (PR #106)
- **File:** `backend/src/routes/auth.js:49-54`
- No upper bound on `name`, `email`, or `password` length
- Very long passwords still pass through bcrypt (72-byte truncation)
- **Fix:** Cap `password` at 128 chars, `name` at 100, `email` at 254

### ~~44. Refresh token rotation not atomic~~ — FIXED (PR #119)
- **File:** `backend/src/routes/auth.js:156-163`
- Delete old token + create new token are separate operations, not in a `$transaction`
- Server crash between delete and create loses the session
- **Fix:** Wrap in `prisma.$transaction()`

### ~~45. Products — negative `limit` not clamped~~ — FIXED (PR #104)
- **File:** `backend/src/routes/products.js:128`
- `parseInt("-5")` is truthy, `Math.min(100, -5)` = -5, Prisma `take: -5` crashes
- **Fix:** `Math.max(1, Math.min(100, ...))`

### ~~46. Products — no required field validation on POST~~ — FIXED (PR #106)
- **File:** `backend/src/routes/products.js:235-259`
- `name`, `subcategoryId`, `basePrice`, `unit` are non-nullable but never validated
- Missing fields produce cryptic Prisma errors caught as generic "Bad request"
- **Fix:** Validate required fields before Prisma call

### ~~47. Offers — `endDate` can precede `startDate`~~ — FIXED (PR #105)
- **File:** `backend/src/routes/offers.js:87-88`
- No date range coherence validation — offer is silently broken (never active)
- **Fix:** Validate `endDate >= startDate`

### ~~48. Offers — PUT doesn't validate `type`/`scope` enums~~ — FIXED (PR #105)
- **File:** `backend/src/routes/offers.js:99-131`
- POST validates `type in {percentage, flat}` and `scope in {product, category, site}`
- PUT accepts any string for these fields
- **Fix:** Add same enum checks to PUT

### ~~49. Offers — `NaN` propagation on invalid `value`~~ — FIXED (PR #104)
- **File:** `backend/src/routes/offers.js:71,74,83`
- `Number("abc")` = NaN passes all validation checks (`NaN < 0` is false, `NaN > 100` is false)
- Stored as NaN — produces `discountedPrice: NaN` on product listing
- **Fix:** Add `if (isNaN(Number(value))) return 400`

### ~~50. Reviews — `NaN` rating passes validation~~ — FIXED (PR #104)
- **File:** `backend/src/routes/reviews.js:50-52`
- `parseInt("abc")` = NaN passes `r < 1 || r > 5` check (both false for NaN)
- Prisma rejects it but returns 500 instead of 400
- **Fix:** Add `isNaN(r)` check

### ~~51. Settings — `isDefault` clear + set not atomic~~ — FIXED (PR #123)
- **File:** `backend/src/routes/settings.js:182-188,204-208`
- `updateMany` (clear defaults) and `create` (set new default) are separate operations
- If create fails, zero default configs remain
- **Fix:** Wrap in `prisma.$transaction()`

### ~~52. Settings — negative shipping rates accepted~~ — FIXED (PR #105)
- **File:** `backend/src/routes/settings.js:259-266,289-291`
- `flatRate`, `perSlabRate`, `freeThreshold` can be negative
- Negative shipping = customer gets credited
- **Fix:** Validate non-negative values

### ~~53. Settings — no JSON validation on JSON string fields~~ — FIXED (PR #129)
- **File:** `backend/src/routes/settings.js:109-148`
- `aboutStats`, `teamMembers`, `faqItems`, `featureHighlights`, `themePresets` stored as JSON strings
- No validation that values contain valid JSON — frontend crashes on `JSON.parse`
- **Fix:** Try `JSON.parse()` before storing; reject malformed JSON

### ~~54. Upload — MIME type spoofing on video path~~ — FIXED (PR #142)
- **File:** `backend/src/routes/upload.js:43-48`
- `fileFilter` only checks `file.mimetype` (client-supplied)
- Video path writes raw buffer to disk as-is with trusted extension
- **Fix:** `isValidVideo()` checks magic bytes (ftyp/EBML/OggS) before writing; spoofed files silently skipped.

### ~~55. Upload — no total upload size limit~~ — FIXED (PR #141)
- **File:** `backend/src/routes/upload.js:22,32`
- 50MB per file, up to 10 files = 500MB in memory per request
- **Fix:** Max 5 files, 100MB total cap with 413 response.

### ~~56. Users — no enum validation on `role`/`status`~~ — FIXED (PR #105)
- **File:** `backend/src/routes/users.js:57-84`
- Admin can set `role` to any string (e.g., `"superadmin"`)
- **Fix:** Whitelist `role` in `['admin', 'editor', 'customer']`

### ~~57. Users — email update doesn't reset `emailVerified`~~ — FIXED (PR #105)
- **File:** `backend/src/routes/users.js:77-84`
- Admin changes user email — `emailVerified` stays `true`
- **Fix:** Set `emailVerified: false` on email change

### ~~58. Analytics — no rate limiting on `POST /track`~~ — FIXED (PR #106)
- **File:** `backend/src/routes/analytics.js:12`
- Public, unauthenticated, no rate limiter — attacker can flood `VisitorEvent` table
- **Fix:** Add rate limiter (e.g., 60/min per IP)

### ~~59. FeaturesModule — `Date.now()` for option IDs~~ — FIXED (PR #105)
- **File:** `frontend/src/pages/dashboard/FeaturesModule.jsx:72`, `AddEditProduct.jsx:495`
- Same anti-pattern flagged as critical in PR #56 — rapid clicks create duplicate IDs
- **Fix:** Use `crypto.randomUUID()`

### ~~60. FeaturesModule — missing React key on fragment~~ — FIXED (PR #104)
- **File:** `frontend/src/pages/dashboard/FeaturesModule.jsx:171-204`
- `<>` fragment wrapping rows in `.map()` has no `key` prop (key is on inner `<tr>`)
- React requires key on outermost element from `.map()`
- **Fix:** Use `<React.Fragment key={feat.id}>`

### ~~61. FeaturesModule — delete has no confirmation~~ — FIXED (PR #117)
- **File:** `frontend/src/pages/dashboard/FeaturesModule.jsx:98-105`
- `handleDelete` immediately calls `deleteFeature(id)` — one accidental click deletes permanently
- **Fix:** Add confirmation modal

### ~~62. OffersModule — products limited to first 20~~ — FIXED (PR #139)
- **File:** `frontend/src/pages/dashboard/OffersModule.jsx:52`
- `getProducts()` with no params — backend returns page 1 (20 items)
- Admin can only select from first 20 products as offer targets
- **Fix:** Pass `limit=500` to fetch all products for the selector.

### ~~63. OffersModule — delete has no confirmation~~ — FIXED (PR #117)
- **File:** `frontend/src/pages/dashboard/OffersModule.jsx:127-135`
- Same as FeaturesModule — no confirmation dialog

### ~~64. OrdersModule — shows `amount` instead of `totalAmount`~~ — FIXED (PR #105)
- **File:** `frontend/src/pages/dashboard/OrdersModule.jsx:193`
- Amount column shows base amount, not total (tax + shipping)
- DashboardHome correctly uses `totalAmount`
- **Fix:** Use `order.totalAmount || order.amount`

### ~~65. OrdersModule — dropdown allows invalid status transitions~~ — FIXED (PR #107)
- **File:** `frontend/src/pages/dashboard/OrdersModule.jsx:273`, `OrderDetailAdmin.jsx:399`
- Shows all statuses except current — includes terminal statuses and invalid transitions
- Backend rejects with confusing error
- **Fix:** Only show statuses from `ALLOWED_TRANSITIONS[order.status]`

### ~~66. OrderDetailAdmin — editor role sees mutation UI but backend rejects~~ — FIXED (PR #127)
- **File:** `frontend/src/pages/dashboard/OrderDetailAdmin.jsx:248-422`
- Dashboard allows admin + editor, but status update requires admin only
- Editors see forms, fill them, click update — get 403
- **Fix:** Check `user.role === 'admin'` before rendering status mutation UI

### ~~67. AddEditProduct — "Save Draft" creates duplicates~~ — FIXED (PR #139)
- **File:** `frontend/src/pages/dashboard/AddEditProduct.jsx:192-207`
- On create, `handleSaveDraft` doesn't navigate to edit URL or set `isEdit`
- Second click creates another product
- **Fix:** After `createProduct()`, navigates to `/dashboard/products/:id/edit` (replace). Subsequent saves call `updateProduct()`.

### ~~68. AddEditProduct — currency symbol `$` instead of `₹`~~ — FIXED (PR #104)
- **File:** `frontend/src/pages/dashboard/AddEditProduct.jsx:692,803`, `FeaturesModule.jsx:285,661`
- Pricing labels say "Base Price ($)" and "Price +$"
- App uses INR (₹) everywhere else — this was supposed to be fixed in PR #59
- **Fix:** Replace `$` with `₹` in these labels

### ~~69. AddEditProduct — slugify diverges from backend~~ — FIXED (PR #139)
- **File:** `frontend/src/pages/dashboard/AddEditProduct.jsx:39-41`
- Frontend `slugify` strips non-Latin chars entirely: "Cafe Boxes" -> "caf-boxes"
- Backend `generateSlug` does proper NFD normalization: "Cafe Boxes" -> "cafe-boxes"
- **Fix:** Frontend `slugify` now matches backend: NFD normalization + combining mark removal + `item-<uuid>` fallback.

### ~~70. ProductsModule — search fires on every keystroke~~ — FIXED (PR #124)
- **File:** `frontend/src/pages/dashboard/ProductsModule.jsx:119`
- No debounce on search input — every character triggers an API call
- Fixed for OrdersModule (PR #98) but not ProductsModule
- **Fix:** Add debounced search (same pattern as OrdersModule)

### ~~71. OrderDetailPage — action errors replace entire view~~ — FIXED (PR #127)
- **File:** `frontend/src/pages/account/OrderDetailPage.jsx:52-63`
- Cancel/download failure sets `error` state
- `if (error)` at line 52 returns error-only screen — entire order detail disappears
- **Fix:** Show error as inline banner, not a full-page replacement

### ~~72. WishlistPage — `handleRemove` has no try/catch~~ — FIXED (PR #106)
- **File:** `frontend/src/pages/account/WishlistPage.jsx:21-23`
- `toggle()` can throw; local state update on line 23 runs regardless
- Product vanishes from list even though it's still wishlisted
- **Fix:** Wrap in try/catch; only update local state on success

### ~~73. OrderDetailPage — currency inconsistency~~ — FIXED (PR #129)
- **File:** `frontend/src/pages/account/OrderDetailPage.jsx:177-178,190-193`
- Header respects `order.currency`, but item rows and totals hardcode `₹`
- **Fix:** Use `order.currency === 'INR' ? '₹' : '$'` consistently

### ~~74. PaymentSuccess — not auth-protected~~ — FIXED (PR #127)
- **File:** `frontend/src/App.jsx:115`
- Route not wrapped in `RequireAuth`
- Unauthenticated users see "Payment Successful!" with no order details
- **Fix:** Wrap in `RequireAuth` or show "log in to see details" prompt

### ~~75. PaymentSuccess — legacy order fallback math is wrong~~ — FIXED (PR #129)
- **File:** `frontend/src/pages/PaymentSuccess.jsx:28-29`
- Uses `order.amount` as `unitPrice` — but `amount` is the TOTAL order amount
- Line item total becomes `quantity * totalAmount` — wildly incorrect
- **Fix:** Remove legacy fallback or use `order.subtotal / order.quantity`

### ~~76. `fetchCart()` failure after verify shows false payment error~~ — FIXED (PR #129)
- **File:** `frontend/src/pages/Checkout.jsx:112-117`
- If `verifyPayment` succeeds but `fetchCart()` throws, catch block shows "Payment verification failed"
- Payment was actually successful
- **Fix:** Separate the try/catch — don't let cart refresh failure mask payment success

### ~~77. VerifyEmail — StrictMode double-fire consumes token~~ — FIXED (PR #107)
- **File:** `frontend/src/pages/VerifyEmail.jsx:15-27`
- In development StrictMode, effect fires twice — first call verifies, second fails (token consumed)
- User sees "Verification Failed" even though it succeeded
- **Fix:** Add AbortController cleanup or a `verified` ref guard

### ~~78. ThemeContext — `hexToRgb` crashes on invalid hex~~ — FIXED (PR #105)
- **File:** `frontend/src/context/ThemeContext.jsx:9-13,43`
- `null`/`undefined`/empty string inputs crash — `replace` on non-string, `parseInt` returns NaN
- localStorage cache path has no validation
- **Fix:** Add input validation in `hexToRgb` and validate before `applyThemeVars`

### ~~79. `useTracking` — unprotected `sessionStorage` access~~ — FIXED (PR #107)
- **File:** `frontend/src/hooks/useTracking.js:8,11,17,57`
- `sessionStorage.getItem`/`setItem` and `JSON.parse` without try/catch
- Crashes in environments where sessionStorage is unavailable
- **Fix:** Wrap in try/catch like `storage.js` does for localStorage

### ~~80. Seed data diverged from mockData~~ — FIXED (PR #142)
- **File:** `backend/scripts/seed.js:44-65` vs `frontend/src/data/mockData.js`
- MockData was 551 lines of unused dead code (not imported anywhere)
- **Fix:** Deleted `mockData.js` entirely. `seed.js` is the single source of truth.

### ~~81. Backup script — unsafe SQLite copy~~ — FIXED (PR #142)
- **File:** `backend/scripts/backup.js:35`
- `fs.copyFileSync` on active database can produce corrupt backups
- WAL sidecar files not included
- **Fix:** Uses `VACUUM INTO` via Prisma `$executeRawUnsafe` — produces consistent standalone backup even with WAL active.

### ~~82. npm audit vulnerabilities~~ — FIXED (PR #141)
- Backend: `axios` (Critical SSRF — phantom dep), `path-to-regexp` (High ReDoS via express), `nodemailer` (Moderate SMTP injection)
- Frontend: `axios` (Critical SSRF), `vite` (High path traversal x3), `picomatch` (High ReDoS)
- **Fix:** `npm audit fix --force` in both dirs — 0 vulnerabilities. Frontend bundle dropped 249→212KB.

### ~~83. Nginx — `index.html` not set to no-cache~~ — FIXED (PR #127)
- **File:** `frontend/nginx.conf:8-10`
- After deployment, stale `index.html` references old hashed assets — broken loads
- **Fix:** Add `location = /index.html { add_header Cache-Control "no-cache, no-store"; }`

### ~~84. Schema — Product missing `createdAt`/`updatedAt`~~ — FIXED (PR #133 + #141)
- **File:** `backend/prisma/schema.prisma`
- `DashboardHome.jsx:34` does `orderBy: { createdAt: 'desc' }` on Products — will fail at runtime
- Also missing timestamps on: Category, Subcategory, Feature, Unit, User, ProductImage, FeatureOption, ProductFeature
- **Fix:** `createdAt` added to Product (PR #133), then Category, Subcategory, Feature, Unit, User (PR #141). `updatedAt` deferred.

### 85. Schema — `Float` for currency values
- **File:** `backend/prisma/schema.prisma` — Product, CartItem, OrderItem, Order, Offer, etc.
- IEEE-754 floating-point causes precision issues in price calculations
- **Fix:** Use `Decimal` type or store as integer paise (long-term migration)

### ~~86. Schema — denormalized `subcategoryCount`/`subcategories` JSON fragile~~ — FIXED (PR #142)
- **Files:** `backend/prisma/schema.prisma:18`, `categories.js:71`, `subcategories.js:63-68`
- Manually maintained; drift if any code path misses the update
- **Fix:** GET /categories uses `_count.subs` from relation. Removed manual bookkeeping from subcategory create/delete. Schema fields kept for backward compat but no longer written to.

### ~~87. Schema — missing indexes~~ — FIXED (PR #141)
- `Offer:active,startDate,endDate` — queried on every product list
- `Product:status`, `Product:featured`
- `User:resetToken`, `User:emailVerificationToken` — used in `findFirst` lookups
- `ProductImage:productId`, `FeatureOption:featureId`
- **Fix:** All 8 indexes added in one migration.

### ~~88. 11 catch blocks return 400 for server errors~~ — FIXED (PR #129)
- **Files:** `categories.js:76,91`, `subcategories.js:75,90`, `products.js:298,379`, `features.js:62,81`, `units.js:28,42,53`
- Unknown errors (DB connection, timeouts) return 400 instead of 500
- **Fix:** Only return 400 for known validation errors (P2002, P2003); use 500 for unknown

### ~~89. Frontend — 2 console.* calls remaining~~ — FIXED (PR #105)
- `frontend/src/context/AuthContext.jsx:13` — `console.warn` for cart merge failure
- `frontend/src/components/layout/Navbar.jsx:18` — `console.error` for subcategory fetch
- **Fix:** Remove or gate behind `import.meta.env.DEV`

### ~~90. Missing `engines` field in package.json~~ — FIXED (PR #104)
- **Files:** `backend/package.json`, `frontend/package.json`
- `sharp` requires Node >=18.17.0; React 19 requires Node 18+
- Developer on Node 16 gets cryptic errors
- **Fix:** Add `"engines": { "node": ">=18.17.0" }`

### ~~91. Missing `postinstall` script for Prisma~~ — FIXED (PR #104)
- **File:** `backend/package.json`
- After `npm install`, `@prisma/client` has no generated runtime until manual `npx prisma generate`
- **Fix:** Add `"postinstall": "prisma generate"`

### ~~92. Unused `@types/react` and `@types/react-dom` in frontend~~ — FIXED (PR #104)
- **File:** `frontend/package.json:21-22`
- TypeScript type packages but project has zero `.ts`/`.tsx` files
- **Fix:** Remove from devDependencies

### ~~93. Contact.jsx error not logged~~ — FIXED (PR #104)
- **File:** `backend/src/routes/contact.js:30-32`
- Catch block returns 500 but never calls `logger.error(err)`
- Email failures silently lost from logs
- **Fix:** Add `logger.error(err)` before the response

### ~~94. Webhook returns 200 on all errors~~ — FIXED (PR #141)
- **File:** `backend/src/routes/payments.js:236-238`
- Razorpay won't retry on genuine infrastructure failures
- **Fix:** Returns 500 on Prisma/connection errors (Razorpay retries), 200 on business-logic cases.

### ~~95. `Checkout.jsx` — hardcoded "IGST (18%)" label~~ — FIXED (PR #127)
- **File:** `frontend/src/pages/Checkout.jsx:395`
- Tax rate comes from `TaxConfig` but label is hardcoded
- **Fix:** Use `quote.gstRate` or derive from quote data

### ~~96. Duplicate `BASE_URL` in `auth.js`~~ — FIXED (PR #104)
- **File:** `frontend/src/api/auth.js:4`
- Redefines `'http://localhost:3001/api'` — same as `client.js:9`
- **Fix:** Export `BASE_URL` from `client.js` and import in `auth.js`

### ~~97. Hardcoded "PackCatalog" in 20+ email templates~~ — FIXED (PR #142)
- **File:** `backend/src/lib/emailService.js` — 24 occurrences
- **Fix:** All 24 replaced with dynamic `storeName` from `StoreSettings.companyName` (cached 5 min). FROM address also dynamic. Frontend `usePageTitle.js` and footer still use hardcoded name (minor, separate fix).

### ~~98. Currency `₹` hardcoded in ~20 frontend files~~ — FIXED (PR #142)
- No shared `formatPrice()` utility
- Price filter thresholds in SubcategoryPage also hardcoded
- **Fix:** Shared `formatPrice()` in `currency.js` using `Intl.NumberFormat`. Replaced ~20 instances across 5 customer pages. Filter labels and discount labels kept as-is (UI strings, not data formatting). Dashboard pages excluded.

### ~~99. Pagination defaults repeated in 6+ route files~~ — FIXED (PR #141)
- `limit = 20`, `Math.min(100, ...)` duplicated across products, orders, users, offers, reviews, analytics
- **Fix:** Shared `parsePagination()` in `backend/src/lib/pagination.js`, replaces duplication in 6 route files.

### ~~100. No payment.failed webhook handler~~ — FIXED (PR #142)
- **File:** `backend/src/routes/payments.js:187`
- Only handles `payment.captured` — failed payments leave `created` orders indefinitely
- **Fix:** Added `payment.failed` handler that cancels `created` orders with error description in status history. Combined with #8 stale order expiry, failed orders no longer block checkouts.

---

## Unimplemented Features (from FEATURES.md)

### 101. Product SEO rendering — meta tags, Open Graph, JSON-LD
- **Source:** FEATURES.md Section 9
- Product pages have no `<meta name="description">`, no Open Graph tags, no JSON-LD Product schema
- SEO fields (`seoTitle`, `metaDescription`, `slug`, `keywords`) exist in DB and admin form but are not rendered on the frontend
- **Fix:** Install `react-helmet-async`, add `<Helmet>` with SEO meta + Open Graph + JSON-LD to `ProductDetail.jsx`
- Also add Google Search Preview widget to the admin SEO step in `AddEditProduct.jsx`

### 102. Sitemap.xml and robots.txt
- **Source:** FEATURES.md Section 9
- No `GET /sitemap.xml` endpoint (should list all active product/category/subcategory URLs)
- No `GET /robots.txt` endpoint (should disallow `/dashboard`, `/api`)
- **Fix:** Add backend routes for both; include all product slugs in sitemap

### 103. Public order tracking page
- **Source:** FEATURES.md Section 14
- No `/track-order` page exists
- Should allow customers to enter order number + email to view status without logging in
- **Fix:** Add `GET /api/orders/track?number=...&email=...` backend route + `TrackOrder.jsx` frontend page

### ~~104. Slug-based product URLs~~ — FIXED (PR #133 + #143)
- **Source:** FEATURES.md Section 9
- Products currently use `/product/:id` (e.g., `/product/prod-1`)
- Should use `/product/:slug` (e.g., `/product/heavy-duty-corrugated-box`) for SEO
- **Fix:** Categories/subcategories done in PR #133. Products done in PR #143: new `GET /products/slug/:slug` endpoint (falls back to ID), route changed to `/product/:slug`, all product links use `slug || id` fallback.

---

## Deferred

### D1. PostgreSQL migration from SQLite
- **Source:** NEXT-STEPS-OPEN-ITEMS.md #30, FEATURES.md Section 15
- Requires migrating 14 JSON string fields to proper relations or JSONB columns
- Significant effort — deferred until needed for production scale

### D2. Sentry error monitoring
- **Source:** NEXT-STEPS-OPEN-ITEMS.md #32, FEATURES.md Section 15
- Requires Sentry account + DSN
- Deferred until production deployment

---

## Informational / Won't Fix

- **No XSS vulnerabilities found** — React auto-escaping + `esc()` in email templates work correctly
- **No TODO/FIXME/HACK comments** found anywhere in source code
- **`.gitignore` is thorough** — no sensitive files tracked
- **Backend pino migration complete** — 114 console.* calls migrated; 4 pre-boot console.* in server.js are acceptable
- **Seed/backup scripts using console.* is acceptable** — CLI tools, not server runtime
- `findFirst` vs `findUnique` for email lookups (informational — code quality)
- Access token includes unnecessary `name` field (informational — JWT size)
- No cleanup of expired refresh tokens (operational — not security)
- BroadcastChannel never closed (negligible — SPA lifetime)
- `SocialAccount` model is dead code (architectural debt)
- `VisitorEvent:productId` has no FK to Product (acceptable for analytics snapshots)

---

## Superseded Files

- **`FEATURES.md`** — Describes wrong tech stack (Fastify/TypeScript/Stripe). All 15 features are implemented on the actual stack (Express/JS/Razorpay). Remaining unimplemented items extracted above (#101-104).
- **`NEXT-STEPS-OPEN-ITEMS.md`** — 33/35 items fixed via PRs #95-102. 2 items deferred (D1, D2 above). This file is now historical.
