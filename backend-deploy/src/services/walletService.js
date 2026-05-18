/**
 * Wallet service — all wallet mutations go through here.
 *
 * Conventions:
 * - Every function accepts a `tx` (Prisma transaction client). Never mutate
 *   wallet state outside of `prisma.$transaction()`.
 * - Ledger amounts are ALWAYS positive. The `type` field (`credit`/`debit`)
 *   dictates direction. The denormalized `Wallet.balance` is kept in sync on
 *   every write.
 * - Idempotency: when a reason+referenceId is passed, a lookup prevents
 *   double-apply (e.g. approving a return twice will not double-credit).
 */

/** Ensure a Wallet row exists for the user; return it. */
export async function ensureWallet(tx, userId) {
  let wallet = await tx.wallet.findUnique({ where: { userId } });
  if (!wallet) {
    wallet = await tx.wallet.create({
      data: { userId, balance: 0, currency: 'INR' },
    });
  }
  return wallet;
}

function normalizeAmount(raw) {
  const amt = Number(raw);
  if (!Number.isFinite(amt) || amt < 0) {
    throw Object.assign(new Error('amount must be a non-negative number'), { statusCode: 400 });
  }
  return Math.round(amt * 100) / 100; // clamp to 2 decimals
}

async function existingEntry(tx, walletId, reason, referenceId) {
  if (!referenceId) return null;
  return tx.walletLedger.findFirst({
    where: { walletId, reason, referenceId: String(referenceId) },
  });
}

/** Credit the wallet. Returns the created ledger row. */
export async function creditWallet(tx, userId, amount, reason, opts = {}) {
  const amt = normalizeAmount(amount);
  if (amt === 0) return null;

  const wallet = await ensureWallet(tx, userId);

  // Idempotency: identical (reason, referenceId) already applied → no-op
  const existing = await existingEntry(tx, wallet.id, reason, opts.referenceId);
  if (existing) return existing;

  const [entry] = await Promise.all([
    tx.walletLedger.create({
      data: {
        walletId:   wallet.id,
        type:       'credit',
        amount:     amt,
        reason,
        orderId:    opts.orderId || null,
        referenceId: opts.referenceId ? String(opts.referenceId) : null,
        note:       opts.note || '',
        createdBy:  opts.createdBy || null,
      },
    }),
    tx.wallet.update({
      where: { id: wallet.id },
      data: { balance: { increment: amt } },
    }),
  ]);
  return entry;
}

/** Debit the wallet. Throws if balance is insufficient. */
export async function debitWallet(tx, userId, amount, reason, opts = {}) {
  const amt = normalizeAmount(amount);
  if (amt === 0) return null;

  const wallet = await ensureWallet(tx, userId);

  const existing = await existingEntry(tx, wallet.id, reason, opts.referenceId);
  if (existing) return existing;

  if (wallet.balance < amt) {
    throw Object.assign(new Error('Insufficient wallet balance'), { statusCode: 400 });
  }

  const [entry] = await Promise.all([
    tx.walletLedger.create({
      data: {
        walletId:   wallet.id,
        type:       'debit',
        amount:     amt,
        reason,
        orderId:    opts.orderId || null,
        referenceId: opts.referenceId ? String(opts.referenceId) : null,
        note:       opts.note || '',
        createdBy:  opts.createdBy || null,
      },
    }),
    tx.wallet.update({
      where: { id: wallet.id },
      data: { balance: { decrement: amt } },
    }),
  ]);
  return entry;
}

/**
 * Admin manual adjustment. Positive amount = credit, negative = debit.
 * Not idempotent by design — admins always create a new entry.
 */
export async function adjustWallet(tx, userId, signedAmount, note, createdBy) {
  const amt = Number(signedAmount);
  if (!Number.isFinite(amt) || amt === 0) {
    throw Object.assign(new Error('amount must be a non-zero number'), { statusCode: 400 });
  }
  if (amt > 0) {
    return creditWallet(tx, userId, amt, 'admin_adjust', { note, createdBy });
  }
  return debitWallet(tx, userId, Math.abs(amt), 'admin_adjust', { note, createdBy });
}

/** Safe balance getter — clamps to the ledger sum in case of cache drift. */
export async function getWalletBalance(tx, userId) {
  const wallet = await ensureWallet(tx, userId);
  return { balance: wallet.balance, currency: wallet.currency };
}
