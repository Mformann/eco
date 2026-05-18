// State code mapping moved to backend/src/lib/gst.js so both taxService and the
// admin Settings UI can share a single source of truth.
import { INDIA_STATE_CODES } from '../lib/gst.js';

export function getStateCode(stateName) {
  if (!stateName) return '';
  return INDIA_STATE_CODES[stateName.trim().toLowerCase()] || '';
}

/**
 * Calculate GST for all cart items based on the BILLING address state.
 *
 * NOTE: This project uses the BILLING state (not delivery state) to determine
 * intra-state (CGST+SGST) vs inter-state (IGST). Under standard Indian GST law,
 * Place of Supply for goods is the DELIVERY location, so this is a non-standard
 * choice made deliberately per product requirement. If you need strict GST-law
 * compliance later, switch the caller to pass delivery state as `billingState`.
 *
 * Backward-compatible: `shippingState` is still accepted as an alias for
 * `billingState` so older call sites keep working.
 *
 * @param {object} params
 * @param {Array<{productId, quantity, unitPrice}>} params.cartItems
 * @param {string} [params.billingState] - buyer's billing state (drives intra/inter-state)
 * @param {string} [params.shippingState] - legacy alias for billingState
 * @param {import('@prisma/client').PrismaClient} params.prisma
 *
 * @returns {Promise<{
 *   isInterState: boolean,
 *   sellerState: string,
 *   billingState: string,
 *   items: Array<{productId, productName, quantity, unitPrice, taxableValue, gstRate, hsnCode, cgstAmount, sgstAmount, igstAmount, totalTax, lineTotal}>,
 *   subtotal: number,
 *   totalTaxableValue: number,
 *   totalCgst: number,
 *   totalSgst: number,
 *   totalIgst: number,
 *   totalTax: number,
 * }>}
 */
export async function calculateOrderTaxes({ cartItems, billingState, shippingState, prisma }) {
  const settings = await prisma.storeSettings.findUnique({ where: { id: 'default' } });
  const sellerState = settings?.sellerState || '';

  // billingState is the primary input; fall back to shippingState for legacy callers.
  const placeOfSupplyState = (billingState ?? shippingState ?? '').toString();

  const isInterState =
    sellerState.trim().toLowerCase() !== placeOfSupplyState.trim().toLowerCase() ||
    !sellerState ||
    !placeOfSupplyState;

  // Fetch default tax config as fallback. Both gstRate AND hsnCode fall back
  // to this config when the product itself doesn't set them. This makes the
  // admin "Default" flag on TaxConfig actually do something for both fields.
  const defaultTaxConfig = await prisma.taxConfig.findFirst({ where: { isDefault: true } });
  const defaultGstRate = defaultTaxConfig?.gstRate ?? 18;
  const defaultHsnCode = defaultTaxConfig?.hsnCode || '';

  // Fetch all products in the cart in one query
  const productIds = cartItems.map((i) => i.productId);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, name: true, gstRate: true, hsnCode: true },
  });
  const productMap = Object.fromEntries(products.map((p) => [p.id, p]));

  let subtotal = 0;
  let totalTaxableValue = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;

  const items = cartItems.map((item) => {
    const product = productMap[item.productId] || {};
    const gstRate = product.gstRate != null ? product.gstRate : defaultGstRate;
    // HSN fallback chain: product.hsnCode → defaultTaxConfig.hsnCode → ''
    const hsnCode = product.hsnCode || defaultHsnCode || '';
    const taxableValue = round2(item.quantity * item.unitPrice);

    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;

    if (gstRate > 0) {
      if (isInterState) {
        igstAmount = round2(taxableValue * (gstRate / 100));
      } else {
        cgstAmount = round2(taxableValue * (gstRate / 2 / 100));
        sgstAmount = cgstAmount;
      }
    }

    const totalTax = round2(cgstAmount + sgstAmount + igstAmount);
    const lineTotal = round2(taxableValue + totalTax);

    subtotal = round2(subtotal + taxableValue);
    totalTaxableValue = round2(totalTaxableValue + taxableValue);
    totalCgst = round2(totalCgst + cgstAmount);
    totalSgst = round2(totalSgst + sgstAmount);
    totalIgst = round2(totalIgst + igstAmount);

    return {
      productId: item.productId,
      productName: product.name || item.productName || '',
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      taxableValue,
      gstRate,
      hsnCode,
      cgstAmount,
      sgstAmount,
      igstAmount,
      totalTax,
      lineTotal,
    };
  });

  const totalTax = round2(totalCgst + totalSgst + totalIgst);

  return {
    isInterState,
    sellerState,
    billingState: placeOfSupplyState,
    items,
    subtotal,
    totalTaxableValue,
    totalCgst,
    totalSgst,
    totalIgst,
    totalTax,
  };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}
