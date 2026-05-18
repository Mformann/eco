# Guest Checkout — Spec

## Goal
Allow customers to purchase products without creating an account or logging in. Login/signup remains optional and recommended, but the entire purchase flow (cart → address → payment → confirmation → order tracking) must work for an anonymous visitor.

## User stories
1. As a visitor, I can add items to my cart without an account (already supported via guest cart token).
2. As a visitor on `/checkout`, I see two paths side-by-side: "Continue as guest" and "Login / Sign up".
3. As a guest, I enter email + phone + name + shipping address (and optional billing address + GSTIN) inline on the checkout page, no signup required.
4. As a guest, I pay via Razorpay exactly like an authenticated customer.
5. After payment, I receive an order confirmation email with:
   - Invoice PDF link (signed/tokenised).
   - A "Track your order" link with an opaque guest token.
6. As a guest, I can visit `/order/track?token=<guestToken>` and see order status, items, and download the invoice — without logging in.
7. If I later create an account with the same email, my past guest orders should be linkable (nice-to-have — backfill endpoint, not auto-merge).

## Non-goals
- Auto-creating user accounts behind the scenes for guests.
- Wallet credit / loyalty points for guest orders (requires user account; gracefully disabled).
- Saved addresses / wishlist / reorder for guests.
- Merging guest order history into account on later signup (manual admin link only in v1).

## Constraints
- Must not regress authenticated checkout. All current order tests must still pass.
- Reuse existing `CartSession.guestToken` mechanism for cart.
- Reuse existing Razorpay payment flow (no new gateway integration).
- Keep `Order.userId` nullable (already is). Add guest contact fields onto `Order`.
- Email confirmation MUST work for guests (no auth context).
- Tax/shipping calc unchanged — still uses billing/shipping address payload.

## Schema changes (additive only)
On `Order`:
- `guestEmail String @default("")`
- `guestPhone String @default("")`
- `guestName  String @default("")` (`customerName`/`customerEmail` already exist; we use them but ALSO populate guest fields explicitly when `userId` is null, so admin queries can filter `guest vs user`)
- `guestToken String? @unique` — opaque tracking token, ~32 hex chars
- `isGuest    Boolean @default(false)` — convenience flag for admin filtering

No changes to `User`, `Address`, `CartSession`, or `Invoice`.

## API changes

### `POST /api/orders/quote`  (auth → mixed)
- If `Authorization: Bearer …` valid → existing behaviour (use saved address IDs).
- Else → require `x-cart-session` header + `shippingAddress` and optionally `billingAddress` inline objects.
- Response shape unchanged.

### `POST /api/orders` (auth → mixed)
- New guest payload shape:
  ```json
  {
    "guest": {
      "name": "...",
      "email": "...",
      "phone": "..."
    },
    "shippingAddress": { line1, line2, city, state, pincode, country, name, phone },
    "billingAddress": null | {...},   // null ⇒ same as shipping
    "buyerGstin": "",
    "notes": ""
  }
  ```
- Cart loaded via `x-cart-session` guest token.
- Creates `Order` with `userId=null`, `isGuest=true`, populated guest fields, `guestToken=<crypto.randomBytes(16).hex>`.
- Returns `{ order, razorpayOrderId, guestToken }` so the client can store the tracking link.

### `GET /api/orders/:id` (auth → mixed)
- If logged in: existing ownership check.
- Else: must pass `?token=<guestToken>` matching `Order.guestToken`. 404 otherwise (no enumeration).

### `GET /api/orders/track?token=<>` (new, public)
- Returns minimal public order data: id, status, items, totals, createdAt, statusHistory.
- No PII beyond what the user already provided.

### `GET /api/invoices/:orderId` and `/download` (auth → mixed)
- Same dual-mode auth: either authed owner OR `?token=<guestToken>`.

### Payment routes
- `POST /api/payments/verify` already public; add support for guest orders (no userId required for stock decrement / email send).
- Email sender uses `order.guestEmail || order.user?.email`.

## Frontend changes

### `Checkout.jsx`
- Top of page: tabs / cards "Continue as guest" vs "Login or Sign up" (default = guest if no user).
- Guest mode renders:
  - Contact section: name, email, phone (validated).
  - Shipping address form (existing AddressForm, but uncontrolled — no save to address book).
  - Billing same/different toggle.
  - GSTIN optional.
  - Submit calls `POST /api/orders` with guest payload.
- Auth mode unchanged.

### `App.jsx`
- Remove `RequireAuth` wrapper on `/checkout` and `/payment/success`.
- Add `/order/track` public route → new `OrderTrack.jsx` page (input box for tracking URL/token, or auto-loads from `?token=`).

### `PaymentSuccess.jsx`
- Show tracking link prominently for guest orders: `Save this link: {origin}/order/track?token=<guestToken>`.
- Copy-to-clipboard button.

### `OrderTrack.jsx` (new)
- Reads `?token=` from query string.
- Fetches `/orders/track?token=…`.
- Renders status timeline + items + invoice download.

## Email changes
- `sendOrderConfirmationEmail`: include tracking URL when `order.isGuest`.
- All transactional emails resolve recipient via `order.guestEmail || order.user?.email`.

## Admin changes
- Admin orders list: add "Guest" badge when `isGuest=true`.
- Filter dropdown: All / Customer / Guest.

## Security
- `guestToken` is cryptographically random, 32 hex chars, unique-indexed.
- Tracking endpoint is rate-limited (10 req/min per IP).
- `guestEmail` validated; reject obvious garbage.
- No password reset / account features exposed to guest order flow.

## Acceptance criteria
1. New visitor with empty session can: add to cart → checkout → pay (Razorpay test mode) → land on success page → click tracking link → see order.
2. Guest receives confirmation email with PDF link and tracking link.
3. Authenticated checkout still works identically (no regressions).
4. `GET /api/orders/:id` without auth and without token returns 404.
5. Admin can see and filter guest orders.
6. All existing backend tests pass; new tests cover: guest order create, tracking-token lookup, missing-token rejection, guest invoice download.
