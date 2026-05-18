// Shared GSTIN (Goods and Services Tax Identification Number) helper.
//
// GSTIN structure (15 chars):
//   chars 1-2  : 2-digit state code (01-38)
//   chars 3-7  : 5-letter PAN prefix (entity name)
//   chars 8-11 : 4 digits of PAN
//   char  12   : 1 letter (PAN entity type)
//   char  13   : 1-9 or A-Z  (registration number within state; '0' is invalid)
//   char  14   : always 'Z'  (default, may differ for specific cases but we stay strict)
//   char  15   : 1 digit / letter (checksum)
//
// One canonical regex and validator used by:
//   - POST /api/settings/store       (seller GSTIN)
//   - POST /api/addresses            (buyer billing GSTIN)
//   - PATCH /api/addresses/:id

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/**
 * Validate and normalize a GSTIN. Returns the uppercased + trimmed value on
 * success, or an empty string when `allowEmpty` is true and the input is blank.
 * Throws an Error with `statusCode=400` on invalid non-empty input so callers
 * can return a clean 400 response.
 *
 * @param {unknown} value
 * @param {{ allowEmpty?: boolean }} [opts]
 * @returns {string}
 */
export function validateGstin(value, { allowEmpty = true } = {}) {
  if (value == null || value === '') {
    if (allowEmpty) return '';
    const err = new Error('GSTIN is required');
    err.statusCode = 400;
    throw err;
  }
  const v = String(value).trim().toUpperCase();
  if (v === '') {
    if (allowEmpty) return '';
    const err = new Error('GSTIN is required');
    err.statusCode = 400;
    throw err;
  }
  if (!GSTIN_REGEX.test(v)) {
    const err = new Error('GSTIN must be a 15-character GST registration number');
    err.statusCode = 400;
    throw err;
  }
  return v;
}
