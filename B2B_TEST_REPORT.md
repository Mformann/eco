# B2B Customer Tier — End-to-End Test Report

**Branch:** `feat/b2b-customer-tier`
**Base:** `main` @ `c455641` (1 commit ahead: `009631c added b2b`)
**Tested:** 2026-04-24
**Environment:** local dev, SQLite, SMTP disabled
**Runner:** `.b2b-test/run_tests.sh` (curl + jq)

## Verdict

> ✅ **30 / 30 API checks green** after one schema hotfix.
> 🚧 Two latent infra bugs surfaced (not introduced by this branch) — see "Discovered issues".
> **PR-readiness:** Ready to merge *once the migration hotfix included below is committed* and the two latent bugs are tracked as follow-up issues.

---

## Hotfix applied during test

### 🔴 Schema drift: `StoreSettings.digest*` columns missing

On boot, every request touching `StoreSettings` returned **500**:

```
PrismaClientKnownRequestError (P2022):
  The column `main.StoreSettings.digestEnabled` does not exist.
```

**Cause.** Migration order on this branch:

1. `20260424091608_b2b_features` — adds `digestEnabled`, `digestHourLocal`, `digestTimezone` to `StoreSettings` (used by `jobs/digestJob.js`).
2. `20260424200000_e2e_all_features` (from `main`, landed 7 hours later) — drops & recreates `StoreSettings` via `CREATE TABLE new_StoreSettings … INSERT … DROP … RENAME`, **omitting the three digest columns** from both the new schema and the `INSERT` column list.

**Fix.** New follow-up migration `backend/prisma/migrations/20260424210000_restore_b2b_digest_columns/migration.sql`:

```sql
ALTER TABLE "StoreSettings" ADD COLUMN "digestEnabled"    BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "StoreSettings" ADD COLUMN "digestHourLocal"  INTEGER NOT NULL DEFAULT 9;
ALTER TABLE "StoreSettings" ADD COLUMN "digestTimezone"   TEXT    NOT NULL DEFAULT 'Asia/Kolkata';
```

After `prisma migrate deploy` the backend boots clean (`[B2BDigest] Cron registered`) and `/api/settings/public` returns 200.

**Alternative** (cleaner long-term): edit `20260424200000_e2e_all_features/migration.sql` to include the digest columns in the `new_StoreSettings` CREATE + INSERT. Not done here because that migration is already applied in other environments on `main`; a forward-only ALTER is safer.

---

## Test results — endpoint matrix

| # | Method | Path | Expected | Actual | Notes |
|---|---|---|---|---|---|
| 1 | POST | `/auth/login` | 200 | 200 | admin login |
| 2 | POST | `/auth/register` | 201 | 201 | fresh customer |
| 3 | POST | `/auth/login` | 200 | 200 | customer login (pre-B2B) |
| 4a-e | GET | `/b2b/announcements`, `/enquiries`, `/account-manager`, `/new-products`, `/badges` | 403 | 403 | `requireB2B` guard works |
| 5 | PATCH | `/users/:id` | 200 | 200 | `isB2B:true` + `b2bEmailsEnabled:true` |
| 5b | PATCH | `/users/:id` | 200 | 200 | `accountManagerId = usr-0` |
| 6 | POST | `/auth/login` | 200 | 200 | re-login, JWT now has `isB2B:true` |
| 7 | GET | `/b2b/announcements` | 200 | 200 | `{announcements:[], total:0}` |
| 7 | GET | `/b2b/announcements/unread-count` | 200 | 200 | `{count:0}` |
| 7 | GET | `/b2b/enquiries` | 200 | 200 | paginated list |
| 7 | GET | `/b2b/new-products` | 200 | 200 | returns seeded products |
| 7 | GET | `/b2b/new-products/unread-count` | 200 | 200 | `{count:0}` |
| 7 | GET | `/b2b/account-manager` | 200 | 200 | returns admin user |
| 7 | GET | `/b2b/badges` | 200 | 200 | `{newProducts:0, announcements:0}` |
| 8 | POST | `/b2b/enquiries` | 201 | 201 | quote enquiry with 1 item |
| 9 | GET | `/b2b/enquiries/:id` | 200 | 200 | fetch own enquiry |
| 10 | POST | `/admin/b2b/announcements` | 201 | 201 | audience=b2b, sendEmail=false |
| 11 | POST | `/b2b/announcements/:id/read` | 200 | 200 | mark read |
| 12a | GET | `/admin/b2b/enquiries` | 200 | 200 | list |
| 12b | GET | `/admin/b2b/enquiries/:id` | 200 | 200 | detail |
| 12c | PATCH | `/admin/b2b/enquiries/:id` | 200 | 200 | status=responded, adminResponse set |
| 13a | GET | `/admin/b2b/announcements` | 200 | 200 | list |
| 13b | PUT | `/admin/b2b/announcements/:id` | 200 | 200 | update title/body |
| 13c | DELETE | `/admin/b2b/announcements/:id` | 200 | 200 | delete |
| 14a | PATCH | `/users/:id` | 200 | 200 | revoke `isB2B:false` |
| 14b | GET | `/b2b/announcements` | 403 | 403 | guard re-engaged after revocation |

**Total: 30 / 30 ✅**

## Frontend

- `npm install` clean
- `npm run build` ✅ — all B2B chunks compile (`AccountManagerPage`, `AnnouncementsPage`, `EnquiriesListPage`, `EnquiryDetailPage`, `NewEnquiryPage`, `NewProductsPage`, dashboard `AnnouncementsModule`, `EnquiriesModule`, etc.) with no warnings.
- `EnquiriesModule-BZWDYAKe.js` 9.90 kB / 2.71 kB gzip
- `UsersModule-C9frMZon.js` 12.26 kB / 3.15 kB gzip (includes new B2B toggles)
- Total index bundle unchanged magnitude (233 kB / 70.5 kB gzip).

## Discovered issues (pre-existing, not blockers for this PR)

### ⚠️ Refresh-token collision under rapid sequential logins

`signRefreshToken(userId)` only signs `{ sub: userId }` with a 7-day expiry — **no `iat` override, no jti, no random component**. Two logins for the same user within the same epoch second produce an identical JWT, so the second `prisma.refreshToken.create()` trips `P2002` on the unique `token` column and the login 500s.

Encountered during the test (re-login after B2B promotion). Worked around by inserting `sleep 1.2` between back-to-back logins, but this is a real bug that will bite any e2e test suite, any Playwright login → action → re-login flow, and any user that double-clicks "sign in".

**Fix (one-liner):** add a random `jti` to the refresh payload:

```js
// backend/src/services/authService.js
import crypto from 'node:crypto';
export function signRefreshToken(userId) {
  return jwt.sign(
    { sub: userId, jti: crypto.randomUUID() },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: '7d' }
  );
}
```

### ⚠️ Register handler crashes hard when SMTP is down

`POST /auth/register` `await sendVerificationEmail(...)` — if SMTP is configured but unreachable (e.g. MailHog isn't running on dev machines), the unhandled connection error bubbles to the catch → 500 → the user account **is created but the response is an error**, leaving an orphaned account.

Every other send site in `emailService.js` guards on `isMailerConfigured` and no-ops. The `sendVerificationEmail` path does the same guard *in the function*, but in dev SMTP *is* configured (`.env` points at `localhost:1025`) — configuration presence ≠ reachability.

**Fix:** wrap `sendVerificationEmail(...)` in try/catch inside the register handler; log + continue rather than failing the whole registration. Same for invite / password-reset handlers.

Worked around here by unsetting SMTP env vars when launching backend for the test.

### ℹ️ Login rate limiter is aggressive for test runs

`loginLimiter`: 10 attempts / 15 min / IP. A full e2e suite that re-logs in across role/tier transitions will hit this. Consider either exempting `localhost` in dev or bumping to 30/min when `NODE_ENV !== 'production'`.

---

## Files changed for this session

- `backend/prisma/migrations/20260424210000_restore_b2b_digest_columns/migration.sql` — new hotfix migration (should be committed to this branch)
- `.b2b-test/` — scratch dir (log, cookie jar, runner, results); not for commit, can be gitignored

## Recommended next steps

1. **Commit the hotfix migration** on `feat/b2b-customer-tier` and push.
2. File two follow-up issues for the refresh-token collision and the register-handler SMTP crash (both exist on `main` already).
3. Merge `feat/b2b-customer-tier` → `main` via PR.

## Reproducing

```bash
cd packeging-ecom
git checkout feat/b2b-customer-tier
(cd backend && npx prisma migrate deploy)
(cd backend && SMTP_HOST= SMTP_USER= SMTP_PASS= node server.js) &
sleep 4
bash .b2b-test/run_tests.sh
```
