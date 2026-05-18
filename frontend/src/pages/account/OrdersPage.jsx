import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Package, ChevronRight, ChevronLeft, ShoppingBag } from 'lucide-react';
import { getOrders } from '../../api/orders.js';
import usePageTitle from '../../hooks/usePageTitle';
import Badge from '../../components/ui/Badge';

function statusVariant(status) {
  switch (status) {
    case 'paid':
    case 'captured': return 'success';
    case 'created': return 'warning';
    case 'failed': return 'danger';
    default: return 'default';
  }
}

function formatDate(dateStr) {
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

export default function OrdersPage() {
  usePageTitle('My Orders');
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 20;

  const fetchOrders = useCallback(async (pageVal) => {
    setLoading(true);
    try {
      const data = await getOrders({ page: pageVal, limit });
      setOrders(Array.isArray(data?.orders) ? data.orders : []);
      setTotal(data?.total || 0);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load orders');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchOrders(1); }, [fetchOrders]);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Orders</h1>
      <p className="text-gray-500 text-sm mb-6">View your order history</p>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {orders.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
          <ShoppingBag className="h-10 w-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 mb-2">No orders yet</p>
          <Link to="/" className="text-sm text-brand-blue font-medium hover:underline">
            Browse products
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {(Array.isArray(orders) ? orders : []).map(order => (
            <Link
              key={order.id}
              to={`/account/orders/${order.id}`}
              className="block bg-white rounded-xl border border-gray-200 p-5 hover:border-brand-blue hover:shadow-sm transition-all"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
                    <Package className="h-5 w-5 text-brand-blue" />
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900 text-sm">{order.id}</p>
                    <p className="text-xs text-gray-500">{formatDate(order.createdAt)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="font-semibold text-gray-900 text-sm">
                      {order.currency === 'INR' ? '\u20B9' : '$'}{order.amount.toLocaleString('en-IN')}
                    </p>
                    <p className="text-xs text-gray-500">
                      {order.items?.length || order.quantity || 0} item{(order.items?.length || order.quantity || 0) !== 1 ? 's' : ''}
                    </p>
                  </div>
                  <Badge variant={statusVariant(order.status)} className="capitalize">{order.status}</Badge>
                  <ChevronRight className="h-4 w-4 text-gray-400" />
                </div>
              </div>
            </Link>
          ))}

          {/* Pagination */}
          {total > limit && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-sm text-gray-500">
                Showing {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => { const p = page - 1; setPage(p); fetchOrders(p); }}
                  disabled={page <= 1}
                  className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="text-sm text-gray-700 font-medium px-2">
                  Page {page} of {Math.ceil(total / limit)}
                </span>
                <button
                  onClick={() => { const p = page + 1; setPage(p); fetchOrders(p); }}
                  disabled={page >= Math.ceil(total / limit)}
                  className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
