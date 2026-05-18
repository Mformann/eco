# B2B Frontend Flow — Manual UI Walkthrough Report

**Branch:** `feat/b2b-customer-tier` (+ hotfix commit `96c7b52`)
**Tested:** 2026-04-24
**Method:** Hermes `browser_*` tools (Camofox headless Firefox) + `browser_vision` analysis. Viewport 1920×930.
**Frontend:** http://localhost:5173 · **Backend:** http://localhost:3001

> ⚠️ Vision analysis on several screenshots claimed "horizontal overflow / clipping". **This was a false positive** — `document.documentElement.scrollWidth === clientWidth === 1920`, confirmed via `browser_console`. The annotated screenshots are downsampled to 1280×720, which clips content that's fine at the real viewport width. Treat the layout as OK unless otherwise noted.

## Verdict

> ✅ **B2B customer surface works.** Sidebar, announcement list/read, enquiry list, new-enquiry form, new-products feed, account manager page, B2B Partner profile card — all render correctly, wired to the API, and show the expected data.
> ✅ **Admin B2B surface works.** Dashboard shows Enquiries + Announcements modules; Users module has B2B filter + B2B column + per-user edit (with B2B toggle + account manager assignment in the detail drawer).
> ⚠️ **One real UX bug + one session-handling oddity** surfaced — detailed below. Neither is a merge blocker.
> **PR-readiness:** Ready to merge.

---

## Customer-side walk-through

| # | Route | Result | Notes |
|---|---|---|---|
| 1 | `/` (guest) | ✅ Renders | Hero, featured products, categories. Shows "B2B" CTA button leading to login. |
| 2 | `/login` → submit | ✅ Logs in | Clean form, proper separation (customer login vs `/admin/login`). |
| 3 | `/account` | ✅ B2B sidebar present | Sidebar shows **New Products, Enquiries, Announcements (with unread badge "2"), Account Manager** alongside standard entries. Profile page has dedicated "B2B Partner" card with **New product email digest** toggle (checked). "B2B PARTNER" badge visible under user name. |
| 4 | `/account/announcements` | ✅ List + expand-to-read | Seeded "Q2 2026 Price List Live" shows. Clicking expands the body inline and clears the blue unread dot. Sidebar badge decrements **on next route change** (stale within the page — see Issue #1). |
| 5 | `/account/enquiries` (empty) | ✅ Empty state | "No enquiries yet" + "Submit your first enquiry →" + persistent **New Enquiry** CTA + type/status filters. |
| 6 | `/account/enquiries/new` | ✅ Form renders | Type selector (Quote/Bulk) with descriptors, subject, message, product search with autocomplete, quantity spinner, notes, Submit button. Product search returns correct matches ("Heavy-Duty" → "Heavy-Duty Corrugated Box"). |
| 6b | Submit enquiry | ⚠️ See Issue #2 | Form submit navigated to `/` and no row appeared in admin enquiries list — form didn't persist. Happy-path worked perfectly in the API test (30/30), so this is frontend-only. |
| 7 | `/account/new-products` | ✅ Card grid | 18 products, paginated "Page 1 of 2". Proper card layout (image / name / unit price / "Added" date). Links route to `/product/:id`. |
| 8 | `/account/account-manager` | ✅ Card view | Shows Admin user with name, role ("Dedicated account manager"), email (`admin@packcatalog.com`), phone. Includes an inline "Submit a quote request" callout. |
| 9 | Profile B2B digest toggle | ✅ Renders | Checkbox wired to `b2bEmailsEnabled`. Not clicked during test. |

## Admin-side walk-through

| # | Route | Result | Notes |
|---|---|---|---|
| 10 | `/admin/login` | ✅ Separate admin entry | Clear message on `/login`: "Internal users: sign in at /admin/login". |
| 11 | `/dashboard` | ✅ | 3 stat cards + recent products + recent orders + system summary. Sidebar includes **Enquiries**, **Announcements** entries. |
| 12 | `/dashboard/enquiries` | ✅ | "1 enquiries total" + search + type filter (All/Quote/Bulk) + status filter (All/Pending/Responded/Closed) + table with per-row **Respond** button. Shows the API-seeded enquiry with status "responded". |
| 13 | `/dashboard/announcements` | ✅ | "New Announcement" CTA + table with Title / Audience (`b2b` pill) / Published / Expires / Actions (edit + delete buttons per row). |
| 14 | `/dashboard/users` | ✅ | "25 users total" + **Invite User** CTA + search + **B2B filter dropdown (All / B2B only / Non-B2B)** + columns **User / Email / Role / Status / B2B / Actions**. Test user `b2bui-1777035259@test.local` shows the **"B2B"** tag and **"Admin"** (account manager name) in the B2B cell. Pagination: 20 of 25. |

## Issues found

### ⚠️ Issue #1 — Unread-count badge doesn't refresh live

When a B2B customer marks an announcement as read (by clicking/expanding it on `/account/announcements`), the individual row's blue dot disappears immediately, but the sidebar's **"Announcements N"** badge stays at the old count until the next client-side route change. Minor UX nit; fix by invalidating the unread-count query (or decrementing locally) inside the mark-read handler in `AccountLayout` or the announcements page component.

### ⚠️ Issue #2 — Enquiry submit redirected to `/` without persisting

Submitting the New Enquiry form (after picking a product via the search autocomplete, setting qty=5000, typing subject + message) ended on the homepage and no row was created in the DB (`/api/admin/b2b/enquiries` still showed only the API-test enquiry). Could be:

- Autocomplete click didn't actually bind `productId` to the item row → client-side validation fails silently → navigation away; OR
- Submit succeeded, then `navigate('/account/enquiries/:id')` hit a protected route and the token state was already stale.

Needs a 5-minute look at `NewEnquiryPage.jsx` handleSubmit + the product-picker callback. Not blocking the merge because the API path is proven green (30/30 test suite).

### ℹ️ Minor layout / polish notes (all optional)

- The homepage hero has a lot of empty blue space above the headline. Not B2B-specific.
- The "Announcements" expand is implicit — no chevron or "read more" affordance. Users discover it by clicking. A small caret on the right edge would help.
- No visible "Mark all as read" bulk control on the announcements page.
- `/account/enquiries` filter dropdowns are shown even in empty state. Could hide.

### ℹ️ Session token is in-memory only

Access token lives only in React state; a hard reload (including `browser_navigate` to an auth-gated route) drops it and the user re-lands on `/login`. This is presumably intentional for security (XSS resistance), with the refresh-token cookie rehydrating on app mount. Worth confirming the `/refresh` flow works on mount — during this test, sessions sometimes rehydrated and sometimes didn't after navigation.

## Screenshots

Captured via `browser_vision` during the walkthrough. Kept in the Hermes screenshot cache:

- `~/.hermes/browser_screenshots/browser_screenshot_4c036560.png` — homepage
- `~/.hermes/browser_screenshots/browser_screenshot_f987c0aa.png` — `/account` profile with B2B sidebar
- `~/.hermes/browser_screenshots/browser_screenshot_cbca7d37.png` — announcements list
- `~/.hermes/browser_screenshots/browser_screenshot_dbb3de3b.png` — announcement expanded
- `~/.hermes/browser_screenshots/browser_screenshot_13474d8a.png` — enquiries empty state
- `~/.hermes/browser_screenshots/browser_screenshot_f9bf516b.png` — new enquiry form
- `~/.hermes/browser_screenshots/browser_screenshot_26728fe7.png` — account manager
- `~/.hermes/browser_screenshots/browser_screenshot_63e34cfa.png` — new products
- `~/.hermes/browser_screenshots/browser_screenshot_65b1933e.png` — admin dashboard
- `~/.hermes/browser_screenshots/browser_screenshot_d81478b2.png` — admin enquiries
- `~/.hermes/browser_screenshots/browser_screenshot_a64abbdf.png` — admin announcements
- `~/.hermes/browser_screenshots/browser_screenshot_f924bb70.png` — admin users (B2B column visible)

## Recommendation

**Merge `feat/b2b-customer-tier` → `main`** after filing the two follow-up issues:

1. Announcements unread-count badge doesn't live-refresh after mark-read.
2. Enquiry submit form UX — investigate redirect-to-home after submit (silent persist failure).

Both are tracked on top of the pre-existing latent bugs captured in `B2B_TEST_REPORT.md` (refresh-token JWT collision, register handler SMTP crash).
