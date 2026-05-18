import cron from 'node-cron';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import { sendNewProductsDigestEmail } from '../lib/emailService.js';
import { isMailerConfigured } from '../lib/mailer.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let scheduledTask = null;

/**
 * Compute the digest window and send one email per eligible B2B user.
 * Uses a per-user high-water mark (`lastDigestSentAt`) so that:
 *   - A user who was offline when the cron fired still catches up next run.
 *   - Users who have opted out are skipped but their watermark is NOT advanced
 *     (so they catch up correctly when they re-enable).
 */
export async function runDigestOnce({ force = false } = {}) {
  if (!isMailerConfigured) {
    logger.warn('[B2BDigest] SMTP not configured — skipping run');
    return { sent: 0, skipped: 0, reason: 'smtp_unconfigured' };
  }

  let settings;
  try {
    settings = await prisma.storeSettings.findUnique({ where: { id: 'default' } });
  } catch (err) {
    logger.error({ err }, '[B2BDigest] Failed to load store settings');
    return { sent: 0, skipped: 0, reason: 'settings_load_failed' };
  }

  if (!force && settings && settings.digestEnabled === false) {
    logger.info('[B2BDigest] Disabled via store settings — skipping run');
    return { sent: 0, skipped: 0, reason: 'disabled' };
  }

  const users = await prisma.user.findMany({
    where: {
      isB2B: true,
      status: 'active',
      emailVerified: true,
      b2bEmailsEnabled: true,
    },
    select: {
      id: true, name: true, email: true,
      lastDigestSentAt: true, createdAt: true,
    },
  });

  if (users.length === 0) {
    logger.info('[B2BDigest] No eligible B2B users — nothing to do');
    return { sent: 0, skipped: 0, reason: 'no_users' };
  }

  let sent = 0;
  let skipped = 0;

  for (const user of users) {
    const watermark = user.lastDigestSentAt || user.createdAt;
    try {
      const products = await prisma.product.findMany({
        where: { status: 'active', createdAt: { gt: watermark } },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true, name: true, slug: true, images: true,
          basePrice: true, unit: true, createdAt: true,
        },
      });

      if (products.length === 0) {
        skipped += 1;
        continue;
      }

      await sendNewProductsDigestEmail({
        to: user.email,
        name: user.name,
        products,
      });

      await prisma.user.update({
        where: { id: user.id },
        data: { lastDigestSentAt: new Date() },
      });
      sent += 1;
      await sleep(1000); // respect mailer rate limits
    } catch (err) {
      logger.error({ err, userId: user.id }, '[B2BDigest] Per-user send failed');
    }
  }

  logger.info({ sent, skipped, total: users.length }, '[B2BDigest] Run complete');
  return { sent, skipped, total: users.length };
}

/**
 * Register (or re-register) the daily cron based on current StoreSettings.
 * Safe to call multiple times: the previous task is stopped before registering
 * a fresh one. Reads `digestHourLocal` + `digestTimezone` from settings.
 */
export async function registerDigestCron() {
  try {
    if (scheduledTask) {
      scheduledTask.stop();
      scheduledTask = null;
    }

    const settings = await prisma.storeSettings.findUnique({ where: { id: 'default' } });
    const hour = Math.max(0, Math.min(23, Number(settings?.digestHourLocal ?? 9)));
    const timezone = settings?.digestTimezone || 'Asia/Kolkata';
    const enabled = settings?.digestEnabled !== false;

    if (!enabled) {
      logger.info('[B2BDigest] Cron not registered (disabled in settings)');
      return;
    }

    const expr = `0 ${hour} * * *`; // top of the hour, every day
    if (!cron.validate(expr)) {
      logger.error({ expr }, '[B2BDigest] Invalid cron expression');
      return;
    }

    scheduledTask = cron.schedule(expr, () => {
      runDigestOnce().catch((err) => {
        logger.error({ err }, '[B2BDigest] Cron run failed');
      });
    }, { timezone });

    logger.info({ expr, timezone }, '[B2BDigest] Cron registered');
  } catch (err) {
    logger.error({ err }, '[B2BDigest] Failed to register cron');
  }
}

/**
 * Stop the current task (used on graceful shutdown and when settings change).
 */
export function stopDigestCron() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}

/**
 * Called from the settings route after a successful save of digest fields.
 */
export async function reloadDigestCron() {
  await registerDigestCron();
}
