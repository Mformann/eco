# Guest Checkout — Implementation Plan

> **For Hermes:** Execute via opencode chunked-build-loop. Each chunk = one section below = ~5min focused work. Run `qa-pi /qa-smoke` after backend chunks; full smoke before merge.

**Goal:** Let visitors complete a purchase without signup/login. Reuses existing guest cart + Razorpay flow; adds guest fields to `Order`, dual-mode auth on order/invoice routes, and a public order-tracking page.

**Branch:** `feat/guest-checkout` (already created)
**Spec:** `docs/plans/2026-05-02-guest-checkout-spec.md`

---

## Chunk 1 — Schema + migration

**Files:**
- Modify: `backend/prisma/schema.prisma` (Order model, lines ~230-267)

**Steps:**
1. Add to `Order` model:
   ```prisma
   guestEmail String  @default("")
   guestPhone String  @default("")
   guestName  String  @default("")
   guestToken String? @unique
   isGuest    Boolean @default(false)
   ```
   Add `@@index([guestToken])` and `@@index([isGuest])`.
2. Run: `cd backend && npx prisma migrate dev --name add_guest_order_fields`
3. Run: `npx prisma generate`
4. Verify: `npx prisma studio` opens, Order table shows new columns.
5. Commit: `feat(schema): add guest order fields to Order model`

---

## Chunk 2 — Backend: guest order creation

**Files:**
- Modify: `backend/src/routes/orders.js`

**Steps:**
1. Replace blanket `router.use(requireAuth)` with per-route auth. Create a `mixedAuth` middleware that sets `req.user` if a valid Bearer token is present, else leaves it null and continues.
2. Apply `mixedAuth` to `POST /quote`, `POST /` (create), `GET /:id`.
3. In `POST /` create handler:
   - If `req.user`: existing path.
   - Else: require `x-cart-session` header, validate `req.body.guest` (`name`, `email`, `phone` — email regex), validate `shippingAddress` inline object.
   - Load cart via guest token (mirror `cart.js` logic).
   - Generate `guestToken = crypto.randomBytes(16).toString('hex')`.
   - Create order with `userId: null, isGuest: true, guestEmail/Phone/Name, customerEmail=guestEmail, customerName=guestName, guestToken, shippingAddress: JSON.stringify(...), billingAddress: ...`.
   - Return `{ order, razorpayOrderId, guestToken }`.
4. In `POST /quote`: same dual-mode — if no `req.user`, accept inline `shippingAddress`/`billingAddress` objects in request body instead of address IDs.
5. In `GET /:id`: if `!req.user`, require `?token=` query string and match `order.guestToken` (constant-time compare). Return 404 if mismatch.
6. Commit: `feat(orders): support guest order creation and lookup`

---

## Chunk 3 — Backend: public tracking endpoint + invoice dual-auth

**Files:**
- Modify: `backend/src/routes/orders.js`
- Modify: `backend/src/routes/invoices.js`
- Modify: `backend/src/middleware/rateLimiter.js` (add `guestTrackingLimiter`: 10 req/min per IP)
- Modify: `backend/server.js` if route registration changes

**Steps:**
1. Add `GET /api/orders/track` route (NO auth, rate-limited). Query: `?token=<>`. Returns subset: `{ id, status, createdAt, items: [{name, quantity, unitPrice}], subtotal, taxAmount, shippingAmount, totalAmount, statusHistory: [{status, createdAt}] }`. Return 404 if not found (no enumeration).
2. In `invoices.js`: switch from `requireAuth` to `mixedAuth`. If no user, accept `?token=` matching the order's `guestToken`. Apply to both view and download routes.
3. Commit: `feat(orders): public guest tracking endpoint + dual-auth invoices`

---

## Chunk 4 — Backend: payment + email for guests

**Files:**
- Modify: `backend/src/routes/payments.js`
- Modify: `backend/src/lib/emailService.js`

**Steps:**
1. In `payments.js` `/verify` and webhook: when loading order, don't assume `order.userId`. Stock decrement and invoice creation already work. Wallet/loyalty hooks: skip if `!order.userId`.
2. In `sendOrderConfirmationEmail`:
   - Resolve recipient: `order.guestEmail || order.user?.email`. Bail with warning if neither.
   - If `order.isGuest`, append a "Track your order" section to the email template with URL `${PUBLIC_BASE_URL}/order/track?token=${order.guestToken}`.
3. Same for `sendOrderStatusEmail`.
4. Commit: `feat(payments,email): support guest orders end-to-end`

---

## Chunk 5 — Backend: tests

**Files:**
- Create: `backend/tests/guest-checkout.test.js` (or matching the project's existing test convention)

**Steps:**
1. Test: create guest cart → POST /orders with guest payload → assert `userId=null, isGuest=true, guestToken set`.
2. Test: GET /orders/:id without token → 404. With correct token → 200. Wrong token → 404.
3. Test: GET /orders/track?token=… returns minimal payload.
4. Test: GET /invoices/:orderId?token=… returns 200 for guest order.
5. Test: existing authed-checkout test still passes.
6. Commit: `test(guest-checkout): backend coverage for guest order flow`

---

## Chunk 6 — Frontend: API client + checkout split

**Files:**
- Modify: `frontend/src/api/orders.js` (or wherever order API is)
- Modify: `frontend/src/pages/Checkout.jsx`
- Modify: `frontend/src/App.jsx` (remove RequireAuth on `/checkout` and `/payment/success`)

**Steps:**
1. Add API helpers: `createGuestOrder(payload)`, `getGuestOrderQuote(payload)`, `trackOrder(token)`.
2. In `Checkout.jsx`:
   - At top of page, if `!user`, render two-card chooser: "Continue as Guest" (default) | "Sign in / Create account" (links to `/login?next=/checkout`).
   - Guest form: contact (name, email, phone), shipping address fields, billing-same-as-shipping toggle, optional GSTIN.
   - On submit: call guest quote → guest create order → Razorpay → success.
   - Persist `guestToken` to localStorage as `lastGuestOrderToken`.
3. Remove `<RequireAuth>` from `/checkout` and `/payment/success` routes.
4. Commit: `feat(checkout): guest checkout UI with inline address`

---

## Chunk 7 — Frontend: tracking page + success page

**Files:**
- Create: `frontend/src/pages/OrderTrack.jsx`
- Modify: `frontend/src/pages/PaymentSuccess.jsx`
- Modify: `frontend/src/App.jsx`

**Steps:**
1. Create `OrderTrack.jsx`: reads `?token=` from URL, calls `trackOrder()`, renders status timeline + items + total + invoice download link (uses same token). Empty-state input box if no token.
2. In `PaymentSuccess.jsx`: if guest (no `user` and `localStorage.lastGuestOrderToken`), render prominent "Save your tracking link" card with copy button.
3. Add public route in `App.jsx`: `<Route path="/order/track" element={<PublicLayout><OrderTrack /></PublicLayout>} />`.
4. Commit: `feat(frontend): public order tracking page`

---

## Chunk 8 — Admin: guest filter

**Files:**
- Modify: `frontend/src/pages/dashboard/OrdersModule.jsx` (or equivalent)
- Modify: `backend/src/routes/orders.js` (`GET /admin` filter)

**Steps:**
1. Backend: accept `?customerType=guest|user|all` query on `/orders/admin`.
2. Frontend: add filter dropdown + "Guest" badge on rows where `isGuest`.
3. Commit: `feat(admin): filter and badge guest orders`

---

## Chunk 9 — QA + merge

**Steps:**
1. `qa-pi /qa-full` against the branch.
2. Fix any regressions.
3. Open PR `feat/guest-checkout` → `main` with summary.
4. Merge.

---

## Pitfalls / notes for the implementer

- `Order.shippingAddress` and `billingAddress` are **JSON strings**, not objects. Always `JSON.stringify` before write.
- Email is sent from `payments.js /verify` AND webhook — guard against double-send (already idempotent via `razorpayPaymentId` check).
- Rate limit on `/orders/track` is essential — token is the only auth, so brute-force must be blocked. 16-byte token is fine but defence in depth.
- Don't auto-create User accounts for guests. User explicitly said no.
- `tokenVersion` / `requireAuth` middleware does NOT need changes — the new `mixedAuth` is a separate middleware that simply attempts auth without requiring it.
- Frontend `client.js` axios interceptor must NOT redirect to `/login` on 401 from guest endpoints — verify behaviour.
- `crypto.randomUUID()` is fine on backend but blocked on plain HTTP non-localhost frontend per memory note. Tracking token is generated server-side, so no issue.
