/**
 * Loyalty service — points earn/redeem/convert with idempotent ledger writes.
 *
 * All mutations run inside `prisma.$transaction()`. The denormalized
 * `LoyaltyAccount.balance` / `.lifetime` fields are kept in sync with the
 * ledger. Conversion to wallet goes through `walletService.creditWallet` so
 * the same idempotency pattern applies end-to-end.
 */

import crypto from 'crypto';
import { creditWallet } from './walletService.js';

export async function ensureAccount(tx, userId) {
  let acct = await tx.loyaltyAccount.findUnique({ where: { userId } });
  if (!acct) {
    acct = await tx.loyaltyAccount.create({
      data: { userId, balance: 0, lifetime: 0 },
    });
  }
  return acct;
}

function normalizePoints(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) {
    throw Object.assign(new Error('points must be a non-negative integer'), { statusCode: 400 });
  }
  return Math.floor(n);
}

async function existingEntry(tx, accountId, reason, referenceId) {
  if (!referenceId) return null;
  return tx.loyaltyLedger.findFirst({
    where: { accountId, reason, referenceId: String(referenceId) },
  });
}

async function getSettings(tx) {
  const s = await tx.storeSettings.findUnique({ where: { id: 'default' } });
  return {
    enabled:        s?.loyaltyEnabled ?? false,
    pointsPerRupee: s?.loyaltyPointsPerRupee ?? 1,
    redeemRate:     s?.loyaltyRedeemRate ?? 10,
    minRedeem:      s?.loyaltyMinRedeem ?? 100,
  };
}

/** Earn points when an order moves to paid. Idempotent per orderId. */
export async function earnPointsForOrder(tx, userId, orderId, subtotal) {
  if (!userId || !orderId) return null;
  const settings = await getSettings(tx);
  if (!settings.enabled) return null;

  const subtotalNum = Number(subtotal) || 0;
  const points = Math.floor(subtotalNum * settings.pointsPerRupee);
  if (points <= 0) return null;

  const account = await ensureAccount(tx, userId);
  const existing = await existingEntry(tx, account.id, 'order_paid', orderId);
  if (existing) return existing;

  const [entry] = await Promise.all([
    tx.loyaltyLedger.create({
      data: {
        accountId:   account.id,
        type:        'earn',
        points,
        reason:      'order_paid',
        orderId,
        referenceId: orderId,
        note:        `Earned from order ${orderId} (${settings.pointsPerRupee} pts/₹ × ₹${subtotalNum.toFixed(2)})`,
      },
    }),
    tx.loyaltyAccount.update({
      where: { id: account.id },
      data:  { balance: { increment: points }, lifetime: { increment: points } },
    }),
  ]);
  return entry;
}

/** Convert points to wallet credit. Returns { pointsRedeemed, rupeesCredited }. */
export async function convertPointsToWallet(tx, userId, pointsToConvert) {
  const pts = normalizePoints(pointsToConvert);
  if (pts === 0) {
    throw Object.assign(new Error('points must be greater than zero'), { statusCode: 400 });
  }

  const settings = await getSettings(tx);
  if (!settings.enabled) {
    throw Object.assign(new Error('Loyalty program is disabled'), { statusCode: 400 });
  }
  if (pts < settings.minRedeem) {
    throw Object.assign(new Error(`Minimum ${settings.minRedeem} points required to redeem`), { statusCode: 400 });
  }

  // Whole-unit redemptions only — enforce divisibility by redeem rate
  const rate = Math.max(1, Math.floor(settings.redeemRate));
  if (pts % rate !== 0) {
    throw Object.assign(new Error(`Convert in multiples of ${rate} points`), { statusCode: 400 });
  }

  const rupees = Math.floor(pts / rate);

  const account = await ensureAccount(tx, userId);
  if (account.balance < pts) {
    throw Object.assign(new Error('Insufficient points balance'), { statusCode: 400 });
  }

  const referenceId = `convert-${crypto.randomUUID()}`;

  // Debit points
  const ledger = await tx.loyaltyLedger.create({
    data: {
      accountId:   account.id,
      type:        'redeem',
      points:      pts,
      reason:      'convert_to_wallet',
      referenceId,
      note:        `Converted ${pts} points → ₹${rupees}`,
    },
  });
  await tx.loyaltyAccount.update({
    where: { id: account.id },
    data:  { balance: { decrement: pts } },
  });

  // Credit wallet (same tx, idempotent)
  await creditWallet(tx, userId, rupees, 'points_conversion', {
    referenceId: ledger.id,
    note: `From loyalty: ${pts} points`,
  });

  return { pointsRedeemed: pts, rupeesCredited: rupees };
}

/** Admin manual grant/revoke — signed amount; not idempotent. */
export async function adjustPoints(tx, userId, signedPoints, note, createdBy) {
  const n = Number(signedPoints);
  if (!Number.isFinite(n) || n === 0 || !Number.isInteger(n)) {
    throw Object.assign(new Error('points must be a non-zero integer'), { statusCode: 400 });
  }
  const account = await ensureAccount(tx, userId);

  if (n > 0) {
    const [entry] = await Promise.all([
      tx.loyaltyLedger.create({
        data: {
          accountId: account.id,
          type:      'adjust',
          points:    n,
          reason:    'admin_adjust',
          note:      note || '',
          createdBy: createdBy || null,
        },
      }),
      tx.loyaltyAccount.update({
        where: { id: account.id },
        data:  { balance: { increment: n }, lifetime: { increment: n } },
      }),
    ]);
    return entry;
  }

  // Debit — refuse to drive balance negative
  const abs = Math.abs(n);
  if (account.balance < abs) {
    throw Object.assign(new Error('Insufficient points balance'), { statusCode: 400 });
  }
  const [entry] = await Promise.all([
    tx.loyaltyLedger.create({
      data: {
        accountId: account.id,
        type:      'adjust',
        points:    abs,
        reason:    'admin_adjust',
        note:      note || '',
        createdBy: createdBy || null,
      },
    }),
    tx.loyaltyAccount.update({
      where: { id: account.id },
      data:  { balance: { decrement: abs } },
    }),
  ]);
  return entry;
}
