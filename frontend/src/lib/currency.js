/**
 * Format a numeric amount as a currency string.
 * Default: INR with ₹ symbol and Indian locale grouping (1,23,456.00).
 */
export function formatPrice(amount, currency = 'INR') {
  const num = Number(amount);
  if (isNaN(num)) return '₹0.00';
  try {
    return num.toLocaleString('en-IN', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 });
  } catch {
    // Fallback for environments without full Intl support
    const symbol = currency === 'INR' ? '₹' : '$';
    return `${symbol}${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}
