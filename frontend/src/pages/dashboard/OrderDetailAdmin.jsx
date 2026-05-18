import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft, Package, MapPin, Clock, User, CreditCard,
  CheckCircle, Truck, PackageCheck, XCircle, Loader, Download,
} from 'lucide-react';
import { getOrder, updateOrderStatus, cancelOrder } from '../../api/orders.js';
import { downloadInvoicePDF } from '../../api/invoices.js';
import { useAuth } from '../../context/AuthContext';
import usePageTitle from '../../hooks/usePageTitle';
import Badge from '../../components/ui/Badge';

const STATUS_FLOW = [
  { value: 'created', label: 'Created', icon: Package, color: 'text-gray-500' },
  { value: 'paid', label: 'Paid', icon: CreditCard, color: 'text-green-500' },
  { value: 'processing', label: 'Processing', icon: Loader, color: 'text-blue-500' },
  { value: 'shipped', label: 'Shipped', icon: Truck, color: 'text-orange-500' },
  { value: 'delivered', label: 'Delivered', icon: PackageCheck, color: 'text-green-600' },
];

const ALL_STATUSES = ['created', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'captured', 'refunded'];

// Manual status transitions — 'refunded' is only reachable via the Cancel flow
const ALLOWED_TRANSITIONS = {
  created: ['paid', 'cancelled'],
  paid: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
  refunded: [],
};

function statusVariant(status) {
  switch (status) {
    case 'paid':
    case 'captured': return 'success';
    case 'processing': return 'info';
    case 'shipped': return 'orange';
    case 'delivered': return 'success';
    case 'created': return 'warning';
    case 'cancelled': return 'danger';
    case 'refunded': return 'info';
    default: return 'default';
  }
}

function formatDate(dateStr) {
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export default function OrderDetailAdmin() {
  const { id } = useParams();
  usePageTitle(`Order ${id}`);
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Status update
  const [newStatus, setNewStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [updating, setUpdating] = useState(false);
  const [success, setSuccess] = useState('');
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);

  useEffect(() => {
    setLoading(true);
    getOrder(id)
      .then(setOrder)
      .catch(err => setError(err.response?.data?.error || 'Failed to load order'))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleStatusUpdate() {
    if (!newStatus) return;
    setUpdating(true);
    setError('');
    setSuccess('');
    try {
      const updated = await updateOrderStatus(id, { status: newStatus, note: statusNote });
      setOrder(updated);
      setNewStatus('');
      setStatusNote('');
      setSuccess(`Status updated to "${newStatus}"`);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update status');
    } finally {
      setUpdating(false);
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

  // Quick action buttons for common transitions
  function getQuickActions() {
    if (!order) return [];
    const actions = [];
    switch (order.status) {
      case 'created':
        actions.push({ status: 'paid', label: 'Mark as Paid', icon: CreditCard, color: 'bg-green-500 hover:bg-green-600' });
        actions.push({ action: 'cancel', label: 'Cancel Order', icon: XCircle, color: 'bg-red-500 hover:bg-red-600' });
        break;
      case 'paid':
      case 'captured':
        actions.push({ status: 'processing', label: 'Start Processing', icon: Loader, color: 'bg-blue-500 hover:bg-blue-600' });
        actions.push({ action: 'cancel', label: 'Cancel & Refund', icon: XCircle, color: 'bg-red-500 hover:bg-red-600' });
        break;
      case 'processing':
        actions.push({ status: 'shipped', label: 'Mark as Shipped', icon: Truck, color: 'bg-orange-500 hover:bg-orange-600' });
        actions.push({ action: 'cancel', label: 'Cancel & Refund', icon: XCircle, color: 'bg-red-500 hover:bg-red-600' });
        break;
      case 'shipped':
        actions.push({ status: 'delivered', label: 'Mark as Delivered', icon: PackageCheck, color: 'bg-green-600 hover:bg-green-700' });
        break;
    }
    return actions;
  }

  async function handleCancelOrder() {
    if (!confirm('Cancel this order? If payment was received, a refund will be initiated.')) return;
    setUpdating(true);
    setError('');
    setSuccess('');
    try {
      const updated = await cancelOrder(id);
      setOrder(updated);
      const msg = updated.status === 'refunded'
        ? 'Order cancelled and refund initiated'
        : 'Order cancelled';
      setSuccess(msg);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to cancel order');
    } finally {
      setUpdating(false);
    }
  }

  async function handleQuickAction(status) {
    setUpdating(true);
    setError('');
    setSuccess('');
    try {
      const updated = await updateOrderStatus(id, { status, note: '' });
      setOrder(updated);
      setSuccess(`Status updated to "${status}"`);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update status');
    } finally {
      setUpdating(false);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-32">
        <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  if (error && !order) {
    return (
      <div>
        <Link to="/dashboard/orders" className="inline-flex items-center gap-1 text-sm text-brand-blue hover:underline mb-4">
          <ArrowLeft className="h-4 w-4" /> Back to Orders
        </Link>
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      </div>
    );
  }

  if (!order) return null;

  function safeParse(val) {
    if (!val) return {};
    if (typeof val !== 'string') return val || {};
    try { return JSON.parse(val); } catch { return {}; }
  }
  const addr = safeParse(order.shippingAddress);
  const billingAddr = safeParse(order.billingAddress);
  const hasAddress = addr.line1;
  const hasBilling = billingAddr.line1;
  const billingSameAsShipping = hasBilling && hasAddress
    && billingAddr.line1 === addr.line1
    && billingAddr.pincode === addr.pincode
    && billingAddr.state === addr.state;

  const items = order.items?.length > 0
    ? order.items
    : [{ id: 'legacy', productName: order.productName, quantity: order.quantity, unitPrice: order.amount, selectedOptions: order.selectedOptions }];

  const quickActions = getQuickActions();
  const currentStepIdx = STATUS_FLOW.findIndex(s => s.value === order.status);

  return (
    <div>
      <Link to="/dashboard/orders" className="inline-flex items-center gap-1 text-sm text-brand-blue hover:underline mb-4">
        <ArrowLeft className="h-4 w-4" /> Back to Orders
      </Link>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{order.id}</h1>
          <p className="text-sm text-gray-500">{formatDate(order.createdAt)}</p>
        </div>
        <Badge variant={statusVariant(order.status)} className="capitalize text-sm px-3 py-1">{order.status}</Badge>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}
      {success && (
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 mb-4 flex items-center gap-2">
          <CheckCircle className="h-4 w-4 text-green-500" />
          <p className="text-sm text-green-700">{success}</p>
        </div>
      )}

      {/* Status progress bar */}
      {order.status !== 'cancelled' && order.status !== 'refunded' && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
          <h3 className="font-semibold text-gray-900 text-sm mb-4">Order Progress</h3>
          <div className="flex items-center justify-between">
            {STATUS_FLOW.map((s, i) => {
              const isCompleted = i <= currentStepIdx;
              const isCurrent = s.value === order.status;
              return (
                <div key={s.value} className="flex items-center flex-1 last:flex-none">
                  <div className="flex flex-col items-center">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                      isCompleted ? 'bg-green-500 text-white' : isCurrent ? 'bg-brand-blue text-white ring-4 ring-blue-200' : 'bg-gray-200 text-gray-400'
                    }`}>
                      <s.icon className="h-5 w-5" />
                    </div>
                    <span className={`mt-1.5 text-xs font-medium ${
                      isCurrent ? 'text-brand-blue' : isCompleted ? 'text-green-600' : 'text-gray-400'
                    }`}>{s.label}</span>
                  </div>
                  {i < STATUS_FLOW.length - 1 && (
                    <div className={`flex-1 h-0.5 mx-2 mb-5 ${isCompleted && i < currentStepIdx ? 'bg-green-400' : 'bg-gray-200'}`} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Quick action buttons */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
        <h3 className="font-semibold text-gray-900 text-sm mb-3">Actions</h3>
        <div className="flex flex-wrap gap-3">
          {isAdmin && quickActions.length > 0 && quickActions.map((action, i) => (
            <button
              key={action.status || action.action || i}
              onClick={() => action.action === 'cancel' ? handleCancelOrder() : handleQuickAction(action.status)}
              disabled={updating}
              className={`flex items-center gap-2 px-4 py-2.5 text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-50 ${action.color}`}
            >
              <action.icon className="h-4 w-4" />
              {action.label}
            </button>
          ))}
          <button
            onClick={handleDownloadInvoice}
            disabled={downloadingInvoice}
            className="flex items-center gap-2 px-4 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-blue-800 transition-colors disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {downloadingInvoice ? 'Downloading...' : 'Download Invoice'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
        {/* Customer info */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-900 text-sm mb-3 flex items-center gap-2">
            <User className="h-4 w-4" /> Customer
          </h3>
          <p className="text-sm font-medium text-gray-900">{order.customerName || '-'}</p>
          <p className="text-sm text-gray-500">{order.customerEmail || '-'}</p>
        </div>

        {/* Payment info */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-900 text-sm mb-3 flex items-center gap-2">
            <CreditCard className="h-4 w-4" /> Payment
          </h3>
          <p className="text-sm text-gray-600">Amount: <span className="font-semibold text-gray-900">{'\u20B9'}{order.amount.toLocaleString('en-IN')}</span></p>
          <p className="text-sm text-gray-600 truncate">Razorpay: {order.razorpayPaymentId || 'Pending'}</p>
        </div>

        {/* Delivery address */}
        <div data-testid="admin-delivery-address" className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-900 text-sm mb-3 flex items-center gap-2">
            <MapPin className="h-4 w-4" /> Delivery
          </h3>
          {hasAddress ? (
            <div className="text-sm text-gray-600">
              {addr.companyName && <p className="text-xs text-gray-500 italic">{addr.companyName}</p>}
              <p>{addr.line1}</p>
              {addr.line2 && <p>{addr.line2}</p>}
              <p>{addr.city}, {addr.state} {addr.pincode}</p>
            </div>
          ) : (
            <p className="text-sm text-gray-400">No address provided</p>
          )}
        </div>
      </div>

      {/* Billing address */}
      {hasBilling && (
        <div data-testid="admin-billing-address" className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
          <h3 className="font-semibold text-gray-900 text-sm mb-3 flex items-center gap-2">
            <MapPin className="h-4 w-4" /> Billing Address
            {billingSameAsShipping && <span className="text-xs font-normal text-gray-500">(same as delivery)</span>}
          </h3>
          <div className="text-sm text-gray-600">
            {billingAddr.companyName && <p className="text-xs text-gray-500 italic">{billingAddr.companyName}</p>}
            <p>{billingAddr.line1}</p>
            {billingAddr.line2 && <p>{billingAddr.line2}</p>}
            <p>{billingAddr.city}, {billingAddr.state} {billingAddr.pincode}</p>
            {(order.buyerGstin || billingAddr.gstin) && (
              <p className="text-xs text-gray-500 mt-1">GSTIN: {order.buyerGstin || billingAddr.gstin}</p>
            )}
          </div>
        </div>
      )}

      {/* Notes */}
      {order.notes && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
          <h3 className="font-semibold text-gray-900 text-sm mb-2">Order Notes</h3>
          <p className="text-sm text-gray-600">{order.notes}</p>
        </div>
      )}

      {/* Items */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-4">
        <div className="px-5 py-3 border-b border-gray-100 bg-gray-50">
          <h3 className="font-semibold text-gray-900 text-sm">Items ({items.length})</h3>
        </div>
        <div className="divide-y divide-gray-50">
          {items.map(item => {
            const opts = typeof item.selectedOptions === 'string' ? JSON.parse(item.selectedOptions) : (item.selectedOptions || {});
            return (
              <div key={item.id} className="flex items-center justify-between px-5 py-4">
                <div>
                  <p className="font-medium text-gray-900 text-sm">{item.productName}</p>
                  {Object.keys(opts).length > 0 && (
                    <p className="text-xs text-gray-500 mt-0.5">
                      {Object.entries(opts).map(([k, v]) => `${k}: ${v}`).join(', ')}
                    </p>
                  )}
                </div>
                <div className="text-right text-sm">
                  <p className="text-gray-500">{item.quantity} x {'\u20B9'}{Number(item.unitPrice).toLocaleString('en-IN')}</p>
                  <p className="font-semibold text-gray-900">{'\u20B9'}{(item.quantity * item.unitPrice).toLocaleString('en-IN')}</p>
                </div>
              </div>
            );
          })}
        </div>
        <div className="border-t border-gray-100 px-5 py-3 flex justify-between bg-gray-50">
          <span className="font-medium text-gray-700">Total</span>
          <span className="text-lg font-bold text-gray-900">{'\u20B9'}{order.amount.toLocaleString('en-IN')}</span>
        </div>
      </div>

      {/* Totals breakdown */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
        <h3 className="font-semibold text-gray-900 text-sm mb-3">Order Totals</h3>
        <div className="space-y-2 text-sm">
          {order.subtotal > 0 && <div className="flex justify-between"><span className="text-gray-600">Subtotal</span><span className="font-medium">₹{order.subtotal.toLocaleString('en-IN')}</span></div>}
          {order.shippingAmount > 0 && <div className="flex justify-between"><span className="text-gray-600">Shipping</span><span className="font-medium">₹{order.shippingAmount.toLocaleString('en-IN')}</span></div>}
          {order.taxAmount > 0 && <div className="flex justify-between"><span className="text-gray-600">Tax</span><span className="font-medium">₹{order.taxAmount.toLocaleString('en-IN')}</span></div>}
          <div className="border-t pt-2 flex justify-between font-bold"><span>Total</span><span className="text-lg">₹{(order.totalAmount || order.amount).toLocaleString('en-IN')}</span></div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Status history */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-900 text-sm mb-4 flex items-center gap-2">
            <Clock className="h-4 w-4" /> Status History
          </h3>
          {order.statusHistory?.length > 0 ? (
            <div className="space-y-4">
              {order.statusHistory.map((entry, i) => (
                <div key={entry.id} className="flex items-start gap-3">
                  <div className="flex flex-col items-center">
                    <div className="w-3 h-3 rounded-full bg-brand-blue flex-shrink-0 mt-0.5" />
                    {i < order.statusHistory.length - 1 && <div className="w-0.5 h-8 bg-gray-200 mt-1" />}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-900 capitalize">{entry.status}</p>
                    <p className="text-xs text-gray-500">{formatDate(entry.createdAt)}</p>
                    {entry.note && <p className="text-xs text-gray-600 mt-0.5 bg-gray-50 px-2 py-1 rounded">{entry.note}</p>}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-400">No status history</p>
          )}
        </div>

        {/* Manual status update — admin only */}
        {isAdmin ? (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-900 text-sm mb-4">Manual Status Update</h3>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">New Status</label>
              <select
                value={newStatus}
                onChange={e => setNewStatus(e.target.value)}
                className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
              >
                <option value="">Select status...</option>
                {(ALLOWED_TRANSITIONS[order.status] || []).map(s => (
                  <option key={s} value={s} className="capitalize">{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Note (optional)</label>
              <textarea
                value={statusNote}
                onChange={e => setStatusNote(e.target.value)}
                rows={3}
                placeholder="Add a note for this status change..."
                className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue resize-none"
              />
            </div>
            <button
              onClick={handleStatusUpdate}
              disabled={!newStatus || updating}
              className="w-full px-4 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-blue-800 transition-colors disabled:opacity-50"
            >
              {updating ? 'Updating...' : 'Update Status'}
            </button>
          </div>
        </div>
        ) : (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-900 text-sm mb-2">Status Updates</h3>
          <p className="text-sm text-gray-500">Only admins can update order status.</p>
        </div>
        )}
      </div>
    </div>
  );
}
