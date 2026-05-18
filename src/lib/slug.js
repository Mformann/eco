import crypto from 'node:crypto';

/**
 * Generate a URL-safe slug from a name string.
 *
 * 1. Normalize Unicode (NFD) and strip combining marks (accents) so that
 *    "cafe\u0301" becomes "cafe", "Munchen" stays "Munchen", etc.
 * 2. Lowercase and replace non-alphanumeric runs with hyphens.
 * 3. If the result is empty (e.g. the name was entirely non-Latin like Hindi
 *    or Chinese), fall back to a short random slug so that the unique
 *    constraint is never violated by an empty string.
 */
export function generateSlug(name) {
  const slug = name
    .normalize('NFD')                      // decompose accented chars
    .replace(/[\u0300-\u036f]/g, '')       // strip combining marks
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')          // non-alphanum → hyphen
    .replace(/(^-|-$)/g, '');             // trim leading/trailing hyphens

  if (slug.length > 0) return slug;

  // Fallback for fully non-Latin names: use a short UUID fragment
  return `item-${crypto.randomUUID().slice(0, 8)}`;
}
