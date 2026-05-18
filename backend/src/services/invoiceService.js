import PDFDocument from 'pdfkit';
import { getStateCode } from './taxService.js';

// ─── Invoice number helpers ────────────────────────────────────────────────

function getCurrentFinancialYear() {
  const now = new Date();
  const month = now.getMonth(); // 0-indexed; April = 3
  const year = now.getFullYear();
  if (month >= 3) {
    return `${year}-${String(year + 1).slice(2)}`;
  }
  return `${year - 1}-${String(year).slice(2)}`;
}

/**
 * Generate a sequential invoice number within a transaction.
 * Format: INV/YYYY-YY/XXXXX (max 16 chars)
 *
 * If a concurrent transaction grabbed the same sequence number, the caller's
 * `invoice.create` will fail with P2002 (unique constraint on invoiceNumber).
 * `createInvoiceRecord` retries on P2002 so the next attempt picks up the
 * incremented sequence.
 */
async function generateInvoiceNumber(tx) {
  const fy = getCurrentFinancialYear();

  // Find the highest sequence number for this financial year
  const last = await tx.invoice.findFirst({
    where: { financialYear: fy },
    orderBy: { sequenceNumber: 'desc' },
  });

  const seq = (last?.sequenceNumber ?? 0) + 1;
  const invoiceNumber = `INV/${fy}/${String(seq).padStart(5, '0')}`;

  return { invoiceNumber, financialYear: fy, sequenceNumber: seq };
}

// ─── Amount in words ───────────────────────────────────────────────────────

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen',
  'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function numToWords(n) {
  if (n === 0) return 'Zero';
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
  if (n < 1000) return ONES[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + numToWords(n % 100) : '');
  if (n < 100000) return numToWords(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 ? ' ' + numToWords(n % 1000) : '');
  if (n < 10000000) return numToWords(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 ? ' ' + numToWords(n % 100000) : '');
  return numToWords(Math.floor(n / 10000000)) + ' Crore' + (n % 10000000 ? ' ' + numToWords(n % 10000000) : '');
}

export function amountToWords(amount) {
  const total = Math.round(amount * 100);
  const rupees = Math.floor(total / 100);
  const paise = total % 100;
  let result = numToWords(rupees) + ' Rupees';
  if (paise > 0) result += ' and ' + numToWords(paise) + ' Paise';
  return result + ' Only';
}

// ─── Invoice record creation ───────────────────────────────────────────────

/**
 * Creates an Invoice DB record for a paid order.
 * Safe to call multiple times — skips if invoice already exists.
 */
export async function createInvoiceRecord({ orderId, prisma }) {
  // Idempotent — return existing invoice if already created
  const existing = await prisma.invoice.findUnique({ where: { orderId } });
  if (existing) return existing;

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      user: true,
    },
  });

  if (!order) throw new Error(`Order ${orderId} not found`);

  const settings = await prisma.storeSettings.findUnique({ where: { id: 'default' } });
  const shippingAddress = safeParseJson(order.shippingAddress, {});
  // Billing address drives Place of Supply + intra/inter-state split (non-standard).
  // Fall back to shipping address for legacy orders where billingAddress is '{}'
  const rawBilling = safeParseJson(order.billingAddress, {});
  const billingAddress = rawBilling && rawBilling.line1 ? rawBilling : shippingAddress;

  // Determine place of supply from BILLING state
  const buyerState = billingAddress.state || '';
  const stateCode = getStateCode(buyerState);
  const placeOfSupply = buyerState && stateCode ? `${buyerState} - ${stateCode}` : buyerState;

  const isInterState =
    !settings?.sellerState ||
    !buyerState ||
    settings.sellerState.trim().toLowerCase() !== buyerState.trim().toLowerCase();

  // Sum up tax from order items
  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;
  let totalTaxableValue = 0;

  for (const item of order.items) {
    totalCgst += item.cgstAmount || 0;
    totalSgst += item.sgstAmount || 0;
    totalIgst += item.igstAmount || 0;
    totalTaxableValue += item.taxableValue || item.quantity * item.unitPrice;
  }

  totalCgst = round2(totalCgst);
  totalSgst = round2(totalSgst);
  totalIgst = round2(totalIgst);
  totalTaxableValue = round2(totalTaxableValue);

  const shippingAmount = order.shippingAmount || 0;
  const shippingTax = round2(order.taxAmount - totalCgst - totalSgst - totalIgst > 0
    ? order.taxAmount - totalCgst - totalSgst - totalIgst
    : 0);

  const totalTax = round2(totalCgst + totalSgst + totalIgst + shippingTax);
  const grandTotal = order.totalAmount || order.amount;
  const grandTotalWords = amountToWords(grandTotal);

  const sellerAddress = [
    settings?.addressLine1,
    settings?.addressLine2,
    settings?.city,
    settings?.state,
    settings?.pincode,
  ]
    .filter(Boolean)
    .join(', ');

  const buyerFullAddress = [
    billingAddress.line1,
    billingAddress.line2,
    billingAddress.city,
    billingAddress.state,
    billingAddress.pincode,
  ]
    .filter(Boolean)
    .join(', ');
  // Note: SHIP TO is rendered in generateInvoicePDF by reading order.shippingAddress directly.

  // Retry loop: if two concurrent transactions read the same sequence number,
  // the second one will fail with P2002 (unique constraint on invoiceNumber).
  // Retry up to 3 times to pick up the next available sequence.
  const MAX_RETRIES = 3;
  let invoice;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      invoice = await prisma.$transaction(async (tx) => {
        const { invoiceNumber, financialYear, sequenceNumber } = await generateInvoiceNumber(tx);

        return tx.invoice.create({
      data: {
        orderId,
        invoiceNumber,
        financialYear,
        sequenceNumber,
        sellerGstin: settings?.gstin || '',
        sellerName: settings?.companyName || '',
        sellerAddress,
        buyerName: billingAddress.companyName || order.customerName,
        buyerAddress: buyerFullAddress,
        buyerGstin: order.buyerGstin || billingAddress.gstin || '',
        placeOfSupply,
        isInterState,
        subtotal: order.subtotal || order.amount,
        taxableValue: totalTaxableValue,
        cgstAmount: totalCgst,
        sgstAmount: totalSgst,
        igstAmount: totalIgst,
        shippingAmount,
        shippingTax,
        totalTax,
        grandTotal,
        grandTotalWords,
        reverseCharge: false,
      },
    });
  });
      break; // success — exit retry loop
    } catch (err) {
      if (err.code === 'P2002' && attempt < MAX_RETRIES) {
        // Unique constraint violation — another invoice grabbed the same sequence number.
        // Retry to pick up the next available sequence.
        continue;
      }
      throw err; // non-retryable error or max retries exhausted
    }
  }

  return invoice;
}

// ─── PDF generation ────────────────────────────────────────────────────────

/**
 * Generate a GST-compliant invoice PDF and pipe it to res.
 */
export async function generateInvoicePDF({ invoice, order, res, prisma }) {
  const storeSettings = prisma ? await prisma.storeSettings.findFirst() : null;

  const doc = new PDFDocument({ margin: 40, size: 'A4' });

  doc.pipe(res);

  const pageW = doc.page.width - 80; // usable width
  const left = 40;

  // ── Header ──
  doc.fontSize(18).font('Helvetica-Bold').text(invoice.sellerName || 'Your Company', left, 40);
  doc.fontSize(9).font('Helvetica').fillColor('#555555').text(invoice.sellerAddress, left, 62, { width: 200 });
  if (invoice.sellerGstin) {
    doc.text(`GSTIN: ${invoice.sellerGstin}`, left, 62 + doc.heightOfString(invoice.sellerAddress, { width: 200 }));
  }

  // Title (right side)
  doc.fontSize(20).font('Helvetica-Bold').fillColor('#1a1a1a').text('TAX INVOICE', 350, 40, { align: 'right', width: pageW - 310 });
  doc.fontSize(9).font('Helvetica').fillColor('#555555')
    .text(`Invoice No: ${invoice.invoiceNumber}`, 350, 68, { align: 'right', width: pageW - 310 })
    .text(`Date: ${formatDate(invoice.invoiceDate)}`, 350, 80, { align: 'right', width: pageW - 310 });

  // Horizontal rule
  doc.moveDown(2);
  const y1 = 110;
  doc.moveTo(left, y1).lineTo(left + pageW, y1).strokeColor('#cccccc').stroke();

  // ── Seller / Buyer / Shipping boxes ──
  // Layout: three columns — BILL FROM (seller) | BILL TO (buyer) | SHIP TO (delivery)
  const boxTop = y1 + 8;
  const colW = (pageW - 20) / 3;

  // Parse shipping address from the order (for SHIP TO block)
  const shippingAddr = typeof order.shippingAddress === 'string'
    ? safeParseJson(order.shippingAddress, {})
    : (order.shippingAddress || {});
  const shipToAddress = [
    shippingAddr.line1,
    shippingAddr.line2,
    shippingAddr.city,
    shippingAddr.state,
    shippingAddr.pincode,
  ].filter(Boolean).join(', ');
  const shipToName = shippingAddr.companyName || invoice.buyerName || '';

  // Seller box
  drawInfoBox(doc, left, boxTop, colW, 'BILL FROM', invoice.sellerName, invoice.sellerAddress, invoice.sellerGstin ? `GSTIN: ${invoice.sellerGstin}` : '');

  // Buyer (billing) box
  drawInfoBox(doc, left + colW + 10, boxTop, colW, 'BILL TO', invoice.buyerName, invoice.buyerAddress, invoice.buyerGstin ? `GSTIN: ${invoice.buyerGstin}` : '');

  // Ship-to box
  drawInfoBox(doc, left + 2 * (colW + 10), boxTop, colW, 'SHIP TO', shipToName, shipToAddress || 'Same as billing', '');

  // Place of supply / reverse charge
  const metaY = boxTop + 90;
  doc.fontSize(8).font('Helvetica').fillColor('#555555')
    .text(`Place of Supply: ${invoice.placeOfSupply}`, left, metaY)
    .text(`Reverse Charge: ${invoice.reverseCharge ? 'Yes' : 'No'}`, left, metaY + 12);

  doc.moveTo(left, metaY + 26).lineTo(left + pageW, metaY + 26).strokeColor('#cccccc').stroke();

  // ── Items table ──
  const tableTop = metaY + 34;
  const isInterState = invoice.isInterState;
  const cols = isInterState
    ? [{ label: '#', w: 22 }, { label: 'Description', w: 140 }, { label: 'HSN', w: 55 }, { label: 'Qty', w: 35 }, { label: 'Rate (₹)', w: 65 }, { label: 'Taxable (₹)', w: 70 }, { label: 'IGST %', w: 45 }, { label: 'IGST (₹)', w: 65 }]
    : [{ label: '#', w: 20 }, { label: 'Description', w: 120 }, { label: 'HSN', w: 50 }, { label: 'Qty', w: 30 }, { label: 'Rate (₹)', w: 60 }, { label: 'Taxable (₹)', w: 65 }, { label: 'CGST %', w: 42 }, { label: 'CGST (₹)', w: 55 }, { label: 'SGST %', w: 42 }, { label: 'SGST (₹)', w: 55 }];

  // Table header bg
  doc.rect(left, tableTop, pageW, 16).fill('#f0f4f8');
  let cx = left + 4;
  doc.fontSize(7.5).font('Helvetica-Bold').fillColor('#1a1a1a');
  cols.forEach((c) => {
    doc.text(c.label, cx, tableTop + 4, { width: c.w - 4 });
    cx += c.w;
  });

  // Table rows
  const orderItems = order.items || [];
  let rowY = tableTop + 16;
  orderItems.forEach((item, idx) => {
    if (rowY > 680) {
      doc.addPage();
      rowY = 40;
    }
    const bg = idx % 2 === 0 ? '#ffffff' : '#f9fafb';
    doc.rect(left, rowY, pageW, 18).fill(bg);
    cx = left + 4;
    doc.fontSize(7.5).font('Helvetica').fillColor('#1a1a1a');

    const gstRate = item.taxRate || 0;
    const rowData = isInterState
      ? [
          String(idx + 1),
          item.productName,
          item.hsnCode || '-',
          String(item.quantity),
          fmt(item.unitPrice),
          fmt(item.taxableValue || item.quantity * item.unitPrice),
          `${gstRate}%`,
          fmt(item.igstAmount || 0),
        ]
      : [
          String(idx + 1),
          item.productName,
          item.hsnCode || '-',
          String(item.quantity),
          fmt(item.unitPrice),
          fmt(item.taxableValue || item.quantity * item.unitPrice),
          `${gstRate / 2}%`,
          fmt(item.cgstAmount || 0),
          `${gstRate / 2}%`,
          fmt(item.sgstAmount || 0),
        ];

    rowData.forEach((v, i) => {
      doc.text(v, cx, rowY + 5, { width: cols[i].w - 4 });
      cx += cols[i].w;
    });
    rowY += 18;
  });

  // Shipping row (if any)
  if (invoice.shippingAmount > 0) {
    if (rowY > 680) { doc.addPage(); rowY = 40; }
    doc.rect(left, rowY, pageW, 18).fill('#f9fafb');
    cx = left + 4;
    doc.fontSize(7.5).font('Helvetica').fillColor('#555555');
    const shippingData = isInterState
      ? ['-', 'Shipping Charges', '996812', '1', fmt(invoice.shippingAmount), fmt(invoice.shippingAmount), '18%', fmt(invoice.shippingTax)]
      : ['-', 'Shipping Charges', '996812', '1', fmt(invoice.shippingAmount), fmt(invoice.shippingAmount), '9%', fmt(invoice.shippingTax / 2), '9%', fmt(invoice.shippingTax / 2)];
    shippingData.forEach((v, i) => {
      doc.text(v, cx, rowY + 5, { width: cols[i].w - 4 });
      cx += cols[i].w;
    });
    rowY += 18;
  }

  // Table bottom border
  doc.moveTo(left, rowY).lineTo(left + pageW, rowY).strokeColor('#cccccc').stroke();
  rowY += 8;

  // ── Totals section ──
  const totalsX = left + pageW - 200;
  const totalsW = 200;

  const totals = [
    ['Subtotal', fmt(invoice.subtotal)],
    ...(invoice.shippingAmount > 0 ? [['Shipping', fmt(invoice.shippingAmount)]] : []),
    ...(isInterState
      ? [['IGST', fmt(invoice.igstAmount)],
         ...(invoice.shippingTax > 0 ? [['IGST on Shipping', fmt(invoice.shippingTax)]] : [])]
      : [['CGST', fmt(invoice.cgstAmount)],
         ['SGST', fmt(invoice.sgstAmount)],
         ...(invoice.shippingTax > 0 ? [['CGST+SGST on Ship.', fmt(invoice.shippingTax)]] : [])]),
    ['Total Tax', fmt(invoice.totalTax)],
  ];

  totals.forEach(([label, value]) => {
    doc.fontSize(8).font('Helvetica').fillColor('#555555')
      .text(label, totalsX, rowY, { width: 120 })
      .text(value, totalsX + 120, rowY, { width: 80, align: 'right' });
    rowY += 14;
  });

  // Grand total
  doc.rect(totalsX - 4, rowY, totalsW + 4, 20).fill('#1a1a1a');
  doc.fontSize(9).font('Helvetica-Bold').fillColor('#ffffff')
    .text('Grand Total', totalsX, rowY + 5, { width: 120 })
    .text(`₹${fmt(invoice.grandTotal)}`, totalsX + 120, rowY + 5, { width: 80, align: 'right' });
  rowY += 28;

  // Amount in words
  doc.fontSize(8).font('Helvetica-Oblique').fillColor('#555555')
    .text(`Amount in Words: ${invoice.grandTotalWords}`, left, rowY, { width: pageW });
  rowY += 20;

  doc.moveTo(left, rowY).lineTo(left + pageW, rowY).strokeColor('#cccccc').stroke();
  rowY += 10;

  // ── Bank details + Signature ──
  if (storeSettings?.bankName) {
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#1a1a1a').text('Bank Details', left, rowY);
    rowY += 12;
    doc.fontSize(8).font('Helvetica').fillColor('#555555')
      .text(`Bank: ${storeSettings.bankName}`, left, rowY)
      .text(`A/C: ${storeSettings.bankAccount}`, left, rowY + 11)
      .text(`IFSC: ${storeSettings.bankIfsc}`, left, rowY + 22);
  }

  // Signature block (right)
  const sigX = left + pageW - 160;
  doc.fontSize(8).font('Helvetica').fillColor('#555555').text('For ' + (invoice.sellerName || ''), sigX, rowY, { width: 160, align: 'center' });
  doc.moveTo(sigX + 20, rowY + 45).lineTo(sigX + 140, rowY + 45).strokeColor('#999999').stroke();
  doc.fontSize(7.5).text('Authorised Signatory', sigX, rowY + 48, { width: 160, align: 'center' });

  // Footer
  doc.fontSize(7).fillColor('#aaaaaa').text(
    'This is a computer-generated invoice.',
    left, doc.page.height - 30, { width: pageW, align: 'center' }
  );

  doc.end();
}

// ─── Helpers ──────────────────────────────────────────────────────────────

function drawInfoBox(doc, x, y, w, title, name, address, extra) {
  doc.fontSize(7).font('Helvetica-Bold').fillColor('#888888').text(title, x, y);
  doc.fontSize(9).font('Helvetica-Bold').fillColor('#1a1a1a').text(name || '-', x, y + 10, { width: w });
  doc.fontSize(8).font('Helvetica').fillColor('#555555').text(address || '', x, y + 22, { width: w });
  if (extra) doc.fontSize(7.5).text(extra, x, y + 22 + doc.heightOfString(address || '', { width: w }), { width: w });
}

function formatDate(d) {
  if (!d) return '';
  const dt = new Date(d);
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function fmt(n) {
  return Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function safeParseJson(s, fallback) {
  try { return JSON.parse(s); } catch { return fallback; }
}

function round2(n) {
  return Math.round(n * 100) / 100;
}
