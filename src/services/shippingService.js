const SHIPPING_GST_RATE = 18; // Courier services — SAC 996812
const SAC_CODE = '996812';

/**
 * Calculate shipping cost + GST for an order.
 *
 * @param {object} params
 * @param {number} params.subtotal - order subtotal (before tax/shipping)
 * @param {number} params.totalWeightGrams - total weight of all items
 * @param {boolean} params.isInterState
 * @param {import('@prisma/client').PrismaClient} params.prisma
 *
 * @returns {Promise<{shippingAmount: number, shippingGstRate: number, cgstOnShipping: number, sgstOnShipping: number, igstOnShipping: number, shippingTax: number, sacCode: string, isFreeShipping: boolean}>}
 */
export async function calculateShipping({ subtotal, totalWeightGrams, isInterState, prisma }) {
  const config = await prisma.shippingConfig.findFirst({ where: { isActive: true } });

  let shippingAmount = 0;
  let isFreeShipping = false;

  if (!config) {
    // No config set yet — free shipping
    isFreeShipping = true;
  } else if (config.freeThreshold > 0 && subtotal >= config.freeThreshold) {
    isFreeShipping = true;
    shippingAmount = 0;
  } else if (config.type === 'flat') {
    shippingAmount = config.flatRate;
  } else if (config.type === 'weight') {
    const slabs = totalWeightGrams > 0 ? Math.ceil(totalWeightGrams / 500) : 0;
    shippingAmount = round2(slabs * config.perSlabRate);
  } else {
    shippingAmount = config.flatRate || 0;
  }

  let cgstOnShipping = 0;
  let sgstOnShipping = 0;
  let igstOnShipping = 0;

  if (shippingAmount > 0) {
    if (isInterState) {
      igstOnShipping = round2(shippingAmount * (SHIPPING_GST_RATE / 100));
    } else {
      cgstOnShipping = round2(shippingAmount * (SHIPPING_GST_RATE / 2 / 100));
      sgstOnShipping = cgstOnShipping;
    }
  }

  const shippingTax = round2(cgstOnShipping + sgstOnShipping + igstOnShipping);

  return {
    shippingAmount,
    shippingGstRate: SHIPPING_GST_RATE,
    cgstOnShipping,
    sgstOnShipping,
    igstOnShipping,
    shippingTax,
    sacCode: SAC_CODE,
    isFreeShipping,
  };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}
