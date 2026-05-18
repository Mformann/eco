// Admin store-configuration helpers for E2E tests.
// Each helper logs in as admin, PUTs to /settings/store with the given
// overrides merged on top of the current settings, and returns the updated
// store object. The helpers are idempotent and fast (one round trip each).

import { apiAsAdmin } from './api.js';

async function fetchStore(api) {
  const res = await api.get('/api/settings/store');
  if (!res.ok()) throw new Error(`GET /settings/store: ${res.status()}`);
  return res.json();
}

async function updateStore(api, patch) {
  const current = await fetchStore(api);
  const res = await api.put('/api/settings/store', {
    data: { ...current, ...patch },
  });
  if (!res.ok()) throw new Error(`PUT /settings/store: ${res.status()} ${await res.text()}`);
  return res.json();
}

/** Set Loyalty program config. */
export async function configureLoyalty({
  enabled,
  pointsPerRupee = 1,
  redeemRate = 10,
  minRedeem = 100,
} = {}) {
  const { ctx } = await apiAsAdmin();
  try {
    return await updateStore(ctx, {
      loyaltyEnabled: enabled,
      loyaltyPointsPerRupee: pointsPerRupee,
      loyaltyRedeemRate: redeemRate,
      loyaltyMinRedeem: minRedeem,
    });
  } finally {
    await ctx.dispose();
  }
}

/** Set marketing / pixel IDs (all site-wide). */
export async function configureMarketing({
  analyticsEnabled,
  metaPixelId = '1234567890123456',
  gaMeasurementId = 'G-TESTE2E1',
  googleTagManagerId = '',
  tiktokPixelId = '',
} = {}) {
  const { ctx } = await apiAsAdmin();
  try {
    return await updateStore(ctx, {
      analyticsEnabled,
      metaPixelId,
      gaMeasurementId,
      googleTagManagerId,
      tiktokPixelId,
    });
  } finally {
    await ctx.dispose();
  }
}

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** Make a JSON schedule where every day is either fully open or fully closed. */
export function buildSchedule({ alwaysOpen = true } = {}) {
  return DAYS.map((day) => ({
    day,
    open: alwaysOpen ? '00:00' : '00:00',
    close: alwaysOpen ? '23:59' : '00:01',
    closed: !alwaysOpen,
  }));
}

/** Configure the support bot. Pass schedule 'always-open' / 'always-closed' / raw array. */
export async function configureBot({
  enabled = true,
  greeting = 'Hi! How can we help today?',
  schedule = 'always-open',
  timezone = 'Asia/Kolkata',
} = {}) {
  let scheduleArray;
  if (schedule === 'always-open')       scheduleArray = buildSchedule({ alwaysOpen: true });
  else if (schedule === 'always-closed') scheduleArray = buildSchedule({ alwaysOpen: false });
  else                                    scheduleArray = schedule;

  const { ctx } = await apiAsAdmin();
  try {
    return await updateStore(ctx, {
      botEnabled: enabled,
      botGreeting: greeting,
      businessHoursSchedule: JSON.stringify(scheduleArray),
      businessTimezone: timezone,
    });
  } finally {
    await ctx.dispose();
  }
}

/** Seed a wallet credit for a user via admin adjust endpoint. */
export async function seedWalletCredit(userId, amount, note = 'E2E seed') {
  const { ctx } = await apiAsAdmin();
  try {
    const res = await ctx.post(`/api/wallet/admin/${userId}/adjust`, {
      data: { amount, note },
    });
    if (!res.ok()) throw new Error(`seedWalletCredit: ${res.status()} ${await res.text()}`);
    return res.json();
  } finally {
    await ctx.dispose();
  }
}

/** Seed loyalty points for a user via admin adjust endpoint. */
export async function seedLoyaltyPoints(userId, points, note = 'E2E seed') {
  const { ctx } = await apiAsAdmin();
  try {
    const res = await ctx.post(`/api/loyalty/admin/${userId}/adjust`, {
      data: { points, note },
    });
    if (!res.ok()) throw new Error(`seedLoyaltyPoints: ${res.status()} ${await res.text()}`);
    return res.json();
  } finally {
    await ctx.dispose();
  }
}

/** Reset StoreSettings to E2E defaults so a later test isn't affected. */
export async function resetStoreSettings() {
  const { ctx } = await apiAsAdmin();
  try {
    return await updateStore(ctx, {
      analyticsEnabled: false,
      metaPixelId: '',
      gaMeasurementId: '',
      googleTagManagerId: '',
      tiktokPixelId: '',
      loyaltyEnabled: false,
      botEnabled: true,
      businessHoursSchedule: JSON.stringify(buildSchedule({ alwaysOpen: true })),
    });
  } finally {
    await ctx.dispose();
  }
}
