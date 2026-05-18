/**
 * Business-hours evaluator.
 *
 * Schedule shape (JSON persisted in StoreSettings.businessHoursSchedule):
 *   [
 *     { day: 'mon', open: '09:00', close: '18:00', closed: false },
 *     { day: 'sat', closed: true },
 *     ...
 *   ]
 *
 * `isOpen(schedule, timezone, now)` returns true if `now` (default: `new Date()`)
 * falls inside an open window for its weekday in the given `timezone`
 * (default: "Asia/Kolkata"). Parsing is defensive — a malformed schedule is
 * treated as "always open" (preserves existing always-available behavior).
 */

const DAY_ORDER = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function safeParseSchedule(raw) {
  if (!raw) return [];
  if (typeof raw !== 'string') return Array.isArray(raw) ? raw : [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function parseHHMM(str) {
  if (!str || typeof str !== 'string') return null;
  const m = str.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (h < 0 || h > 23 || mm < 0 || mm > 59) return null;
  return h * 60 + mm;
}

function dayAndMinutesInTz(date, timezone) {
  // Use Intl.DateTimeFormat to convert to parts in the target timezone.
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone || 'UTC',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = fmt.formatToParts(date).reduce((acc, p) => ((acc[p.type] = p.value), acc), {});
    const dayKey = String(parts.weekday || '').slice(0, 3).toLowerCase();
    const h = Number(parts.hour);
    const m = Number(parts.minute);
    if (!DAY_ORDER.includes(dayKey) || Number.isNaN(h) || Number.isNaN(m)) return null;
    return { day: dayKey, minutes: (h === 24 ? 0 : h) * 60 + m };
  } catch {
    return null;
  }
}

export function isOpen(schedule, timezone = 'Asia/Kolkata', now = new Date()) {
  const rows = safeParseSchedule(schedule);
  if (rows.length === 0) return true; // no schedule configured → always open

  const cur = dayAndMinutesInTz(now, timezone);
  if (!cur) return true;

  const row = rows.find(r => String(r?.day || '').toLowerCase() === cur.day);
  if (!row) return true;          // day not configured → treat as open
  if (row.closed) return false;

  const open = parseHHMM(row.open);
  const close = parseHHMM(row.close);
  if (open == null || close == null) return true;

  // Same-day window (close > open)
  if (close >= open) return cur.minutes >= open && cur.minutes < close;
  // Overnight window (e.g. 22:00 → 02:00)
  return cur.minutes >= open || cur.minutes < close;
}

/** Public-facing status snapshot — useful for the bot widget. */
export function businessHoursStatus(schedule, timezone = 'Asia/Kolkata', now = new Date()) {
  return {
    open: isOpen(schedule, timezone, now),
    timezone,
    now: now.toISOString(),
  };
}
