import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Package, Clock, XCircle, Download, Undo2 } from 'lucide-react';
import { getOrder, cancelOrder } from '../../api/orders.js';
import { downloadInvoicePDF } from '../../api/invoices.js';
import { createReturnRequest } from '../../api/returns.js';
import usePageTitle from '../../hooks/usePageTitle';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';

const RETURN_REASONS = [
  { value: 'wrong_item',       label: 'Wrong item received' },
  { value: 'damaged',          label: 'Damaged in transit' },
  { value: 'not_as_described', label: 'Not as described' },
  { value: 'other',            label: 'Other' },
];

function statusVariant(status) {
  switch (status) {
    case 'paid':
    case 'captured':
    case 'delivered': return 'success';
    case 'created': return 'warning';
    case 'cancelled':
    case 'failed': return 'danger';
    case 'refunded': return 'info';
    default: return 'default';
  }
}

function formatDate(dateStr) {
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export default function OrderDetailPage() {
  const { id } = useParams();
  usePageTitle(`Order ${id}`);
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);
  const [returnModal, setReturnModal] = useState(false);
  const [returnReason, setReturnReason] = useState('damaged');
  const [returnDescription, setReturnDescription] = useState('');
  const [returnItemQty, setReturnItemQty] = useState({});
  const [returnSubmitting, setReturnSubmitting] = useState(false);

  useEffect(() => {
    getOrder(id)
      .then(setOrder)
      .catch(err => setError(err.response?.data?.error || 'Failed to load order'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  if (error && !order) {
    return (
      <div>
        <Link to="/account/orders" className="inline-flex items-center gap-1 text-sm text-brand-blue hover:underline mb-4">
          <ArrowLeft className="h-4 w-4" /> Back to Orders
        </Link>
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      </div>
    );
  }

  async function handleCancel() {
    if (!confirm('Are you sure you want to cancel this order?')) return;
    setCancelling(true);
    try {
      const updated = await cancelOrder(id);
      setOrder(updated);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to cancel order');
    } finally {
      setCancelling(false);
    }
  }

  async function handleDownloadInvoice() {
    setDownloadingInvoice(true);
    try {
      await downloadInvoicePDF(order.id);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to download invoice');
    } finally {
      setDownloadingInvoice(false);
    }
  }

  function openReturnModal() {
    const defaults = {};
    (order.items || []).forEach(it => { defaults[it.id] = it.quantity; });
    setReturnItemQty(defaults);
    setReturnReason('damaged');
    setReturnDescription('');
    setReturnModal(true);
  }

  async function handleSubmitReturn() {
    const items = Object.entries(returnItemQty)
      .filter(([, q]) => Number(q) > 0)
      .map(([orderItemId, q]) => ({ orderItemId, quantity: Number(q) }));
    if (items.length === 0) { setError('Select at least one item to return'); return; }
    setReturnSubmitting(true);
    try {
      await createReturnRequest({
        orderId: order.id,
        reason: returnReason,
        description: returnDescription,
        items,
      });
      const updated = await getOrder(id);
      setOrder(updated);
      setReturnModal(false);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to request return');
    } finally {
      setReturnSubmitting(false);
    }
  }

  if (!order) return null;

  const currSymbol = order.currency === 'INR' ? '\u20B9' : '$';
  const items = order.items?.length > 0 ? order.items : [
    { id: 'legacy', productName: order.productName, quantity: order.quantity, unitPrice: order.amount, selectedOptions: order.selectedOptions },
  ];

  function safeParse(val) {
    if (!val) return null;
    if (typeof val !== 'string') return val;
    try { return JSON.parse(val); } catch { return null; }
  }
  const shippingAddr = safeParse(order.shippingAddress);
  const billingAddr = safeParse(order.billingAddress);
  const hasShipping = shippingAddr && shippingAddr.line1;
  const hasBilling = billingAddr && billingAddr.line1;
  const billingSameAsShipping = hasBilling && hasShipping
    && billingAddr.line1 === shippingAddr.line1
    && billingAddr.pincode === shippingAddr.pincode
    && billingAddr.state === shippingAddr.state;

  return (
    <div>
      <Link to="/account/orders" className="inline-flex items-center gap-1 text-sm text-brand-blue hover:underline mb-4">
        <ArrowLeft className="h-4 w-4" /> Back to Orders
      </Link>

      {/* Order header */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <Package className="h-5 w-5 text-brand-blue" />
            <h1 className="text-xl font-bold text-gray-900">{order.id}</h1>
          </div>
          <Badge variant={statusVariant(order.status)} className="capitalize text-sm">{order.status}</Badge>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div>
            <p className="text-gray-500">Date</p>
            <p className="font-medium text-gray-900">{formatDate(order.createdAt)}</p>
          </div>
          <div>
            <p className="text-gray-500">Total</p>
            <p className="font-medium text-gray-900">{order.currency === 'INR' ? '\u20B9' : '$'}{order.amount.toLocaleString('en-IN')}</p>
          </div>
          <div>
            <p className="text-gray-500">Payment ID</p>
            <p className="font-medium text-gray-900 truncate">{order.razorpayPaymentId || '-'}</p>
          </div>
          <div>
            <p className="text-gray-500">Items</p>
            <p className="font-medium text-gray-900">{items.length}</p>
          </div>
        </div>
      </div>

      {/* Inline error banner for action failures */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {/* Cancel button for unpaid orders */}
      {order.status === 'created' && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
          <button
            onClick={handleCancel}
            disabled={cancelling}
            className="flex items-center gap-2 px-4 py-2.5 bg-red-500 text-white text-sm font-semibold rounded-xl hover:bg-red-600 transition-colors disabled:opacity-50"
          >
            <XCircle className="h-4 w-4" />
            {cancelling ? 'Cancelling...' : 'Cancel Order'}
          </button>
        </div>
      )}

      {/* Request Return button on delivered orders */}
      {order.status === 'delivered' && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
          <button
            onClick={openReturnModal}
            data-testid="order-request-return"
            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-orange-200 text-orange-700 text-sm font-semibold rounded-xl hover:bg-orange-50 transition-colors"
          >
            <Undo2 className="h-4 w-4" />
            Request Return
          </button>
          <p className="text-xs text-gray-500 mt-2">
            Request a return within the return window. Approved refunds are credited to your wallet.
          </p>
        </div>
      )}

      {/* Invoice download for paid orders */}
      {['paid', 'captured', 'processing', 'shipped', 'delivered', 'return_requested', 'return_approved', 'returned', 'refunded'].includes(order.status) && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
          <button
            onClick={handleDownloadInvoice}
            disabled={downloadingInvoice}
            className="flex items-center gap-2 px-4 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-brand-blue/90 transition-colors disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {downloadingInvoice ? 'Downloading...' : 'Download Invoice (PDF)'}
          </button>
        </div>
      )}

      {/* Addresses */}
      {(hasShipping || hasBilling) && (
        <div className="grid gap-4 sm:grid-cols-2 mb-4">
          {hasShipping && (
            <div data-testid="order-delivery-address" className="bg-white rounded-xl border border-gray-200 p-5">
              <h3 className="font-semibold text-gray-900 text-sm mb-2">Delivery Address</h3>
              {shippingAddr.companyName && <p className="text-xs text-gray-500 italic mb-0.5">{shippingAddr.companyName}</p>}
              <p className="text-sm text-gray-600">{shippingAddr.line1}</p>
              {shippingAddr.line2 && <p className="text-sm text-gray-600">{shippingAddr.line2}</p>}
              <p className="text-sm text-gray-600">{shippingAddr.city}, {shippingAddr.state} {shippingAddr.pincode}</p>
            </div>
          )}
          {hasBilling && (
            <div data-testid="order-billing-address" className="bg-white rounded-xl border border-gray-200 p-5">
              <h3 className="font-semibold text-gray-900 text-sm mb-2">
                Billing Address {billingSameAsShipping && <span className="text-xs font-normal text-gray-500">(same as delivery)</span>}
              </h3>
              {billingAddr.companyName && <p className="text-xs text-gray-500 italic mb-0.5">{billingAddr.companyName}</p>}
              <p className="text-sm text-gray-600">{billingAddr.line1}</p>
              {billingAddr.line2 && <p className="text-sm text-gray-600">{billingAddr.line2}</p>}
              <p className="text-sm text-gray-600">{billingAddr.city}, {billingAddr.state} {billingAddr.pincode}</p>
              {billingAddr.gstin && <p className="text-xs text-gray-500 mt-1">GSTIN: {billingAddr.gstin}</p>}
            </div>
          )}
        </div>
      )}

      {/* Order items */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-4">
        <div className="px-5 py-3 border-b border-gray-100 bg-gray-50">
          <h2 className="font-semibold text-gray-900 text-sm">Items</h2>
        </div>
        <div className="divide-y divide-gray-50">
          {items.map(item => {
            const opts = typeof item.selectedOptions === 'string' ? JSON.parse(item.selectedOptions) : (item.selectedOptions || {});
            return (
              <div key={item.id} className="px-5 py-4 flex items-center justify-between">
                <div>
                  <p className="font-medium text-gray-900 text-sm">{item.productName}</p>
                  {Object.keys(opts).length > 0 && (
                    <p className="text-xs text-gray-500 mt-0.5">
                      {Object.entries(opts).map(([k, v]) => `${k}: ${v}`).join(', ')}
                    </p>
                  )}
                </div>
                <div className="text-right text-sm">
                  <p className="text-gray-900">{item.quantity} x {currSymbol}{item.unitPrice.toLocaleString('en-IN')}</p>
                  <p className="font-semibold text-gray-900">{currSymbol}{(item.quantity * item.unitPrice).toLocaleString('en-IN')}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Order totals breakdown */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
        <h2 className="font-semibold text-gray-900 text-sm mb-3">Order Totals</h2>
        <div className="space-y-2 text-sm">
          {order.subtotal > 0 && <div className="flex justify-between"><span className="text-gray-600">Subtotal</span><span className="font-medium">{currSymbol}{order.subtotal.toLocaleString('en-IN')}</span></div>}
          {order.shippingAmount > 0 && <div className="flex justify-between"><span className="text-gray-600">Shipping</span><span className="font-medium">{currSymbol}{order.shippingAmount.toLocaleString('en-IN')}</span></div>}
          {order.taxAmount > 0 && <div className="flex justify-between"><span className="text-gray-600">Tax</span><span className="font-medium">{currSymbol}{order.taxAmount.toLocaleString('en-IN')}</span></div>}
          <div className="border-t pt-2 flex justify-between font-bold"><span>Total</span><span className="text-lg">{currSymbol}{(order.totalAmount || order.amount).toLocaleString('en-IN')}</span></div>
        </div>
      </div>

      {/* Return Request Modal */}
      {returnModal && (
        <Modal isOpen={true} title="Request Return" onClose={() => setReturnModal(false)}>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Reason *</label>
              <select
                value={returnReason}
                onChange={e => setReturnReason(e.target.value)}
                data-testid="return-modal-reason"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
              >
                {RETURN_REASONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Items to return</label>
              <div className="border border-gray-100 rounded-lg divide-y divide-gray-50">
                {order.items?.map(it => (
                  <div key={it.id} className="flex items-center justify-between px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-gray-900 truncate">{it.productName}</p>
                      <p className="text-xs text-gray-400">Ordered {it.quantity}</p>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={it.quantity}
                      value={returnItemQty[it.id] ?? 0}
                      onChange={e => setReturnItemQty(prev => ({ ...prev, [it.id]: Math.min(it.quantity, Math.max(0, parseInt(e.target.value, 10) || 0)) }))}
                      data-testid={`return-modal-item-qty-${it.id}`}
                      className="w-16 px-2 py-1 border border-gray-200 rounded text-sm text-right"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description (optional)</label>
              <textarea
                rows={3}
                value={returnDescription}
                onChange={e => setReturnDescription(e.target.value)}
                placeholder="Add any extra context for our team..."
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none"
              />
            </div>

            <p className="text-xs text-gray-500 bg-blue-50 border border-blue-100 rounded-lg p-3">
              Once approved, your refund will be credited to your wallet balance for use on future orders.
            </p>

            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setReturnModal(false)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancel</button>
              <button
                onClick={handleSubmitReturn}
                disabled={returnSubmitting}
                data-testid="return-modal-submit"
                className="px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50"
              >
                {returnSubmitting ? 'Submitting…' : 'Submit Request'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Status history */}
      {order.statusHistory?.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100 bg-gray-50">
            <h2 className="font-semibold text-gray-900 text-sm">Status History</h2>
          </div>
          <div className="p-5">
            <div className="space-y-4">
              {order.statusHistory.map((entry, i) => (
                <div key={entry.id} className="flex items-start gap-3">
                  <div className="flex flex-col items-center">
                    <div className="w-3 h-3 rounded-full bg-brand-blue flex-shrink-0 mt-0.5" />
                    {i < order.statusHistory.length - 1 && <div className="w-0.5 h-6 bg-gray-200 mt-1" />}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-900 capitalize">{entry.status}</p>
                    <p className="text-xs text-gray-500 flex items-center gap-1">
                      <Clock className="h-3 w-3" /> {formatDate(entry.createdAt)}
                    </p>
                    {entry.note && <p className="text-xs text-gray-600 mt-0.5">{entry.note}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
