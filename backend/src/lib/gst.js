// Shared GST / HSN / state helpers.
// Centralizes whitelist + regex rules so route handlers stay in sync.

// Valid GST rates for goods in India. 3% and 0.25% rates exist for specific
// commodities (gold, rough diamonds) but are not relevant to a packaging catalog.
export const VALID_GST_RATES = [0, 5, 12, 18, 28];

// HSN codes for goods are 4, 6, or 8 digits. 8-digit is required for taxpayers
// with turnover > ₹5 cr; 6-digit for > ₹5 lakh; 4-digit for smaller. We accept
// any of the three lengths and reject anything else.
export const HSN_REGEX = /^(\d{4}|\d{6}|\d{8})$/;

/**
 * Validate an HSN code. Throws a 400-tagged Error on invalid non-empty input.
 * Empty string / null / undefined is allowed by default (product inherits from
 * TaxConfig default at tax-calculation time).
 *
 * @param {unknown} value
 * @param {{ allowEmpty?: boolean }} [opts]
 * @returns {string} the trimmed HSN (or '' when empty + allowed)
 */
export function validateHsn(value, { allowEmpty = true } = {}) {
  if (value == null || value === '') {
    if (allowEmpty) return '';
    const err = new Error('HSN code is required');
    err.statusCode = 400;
    throw err;
  }
  const v = String(value).trim();
  if (v === '') {
    if (allowEmpty) return '';
    const err = new Error('HSN code is required');
    err.statusCode = 400;
    throw err;
  }
  if (!HSN_REGEX.test(v)) {
    const err = new Error('HSN code must be 4, 6, or 8 digits');
    err.statusCode = 400;
    throw err;
  }
  return v;
}

/**
 * Validate a GST rate. Accepts numeric input and requires it to match one of
 * the allowed slabs. Passing `undefined` is treated as "not provided" by
 * callers — this helper throws only on explicitly invalid values.
 *
 * @param {unknown} value
 * @returns {number} the normalized rate
 */
export function validateGstRate(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || !VALID_GST_RATES.includes(num)) {
    const err = new Error(`gstRate must be one of: ${VALID_GST_RATES.join(', ')}`);
    err.statusCode = 400;
    throw err;
  }
  return num;
}

// India state name → GST state code (2-digit). Shared by taxService and the
// admin Settings UI (mirrored there so the dropdown can auto-fill the code).
export const INDIA_STATE_CODES = {
  'andhra pradesh': '37',
  'arunachal pradesh': '12',
  assam: '18',
  bihar: '10',
  chhattisgarh: '22',
  goa: '30',
  gujarat: '24',
  haryana: '06',
  'himachal pradesh': '02',
  jharkhand: '20',
  karnataka: '29',
  kerala: '32',
  'madhya pradesh': '23',
  maharashtra: '27',
  manipur: '14',
  meghalaya: '17',
  mizoram: '15',
  nagaland: '13',
  odisha: '21',
  punjab: '03',
  rajasthan: '08',
  sikkim: '11',
  'tamil nadu': '33',
  telangana: '36',
  tripura: '16',
  'uttar pradesh': '09',
  uttarakhand: '05',
  'west bengal': '19',
  // Union territories
  'andaman and nicobar islands': '35',
  chandigarh: '04',
  'dadra and nagar haveli and daman and diu': '26',
  'jammu and kashmir': '01',
  ladakh: '38',
  lakshadweep: '31',
  delhi: '07',
  puducherry: '34',
};
