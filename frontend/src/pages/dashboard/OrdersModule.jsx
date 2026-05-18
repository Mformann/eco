import { useState, useEffect, useCallback, Fragment } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  ChevronDown,
  ChevronUp,
  Clock,
  Package,
  ExternalLink,
} from "lucide-react";
import { getAdminOrders, updateOrderStatus } from "../../api/orders.js";
import usePageTitle from "../../hooks/usePageTitle";
import Badge from "../../components/ui/Badge";

const STATUSES = [
  "created",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "captured",
  "refunded",
];

// Manual status transitions — 'refunded' is only reachable via the Cancel flow
const ALLOWED_TRANSITIONS = {
  created: ["paid", "cancelled"],
  paid: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
  refunded: [],
};

function statusVariant(status) {
  switch (status) {
    case "paid":
    case "captured":
      return "success";
    case "processing":
      return "info";
    case "shipped":
      return "orange";
    case "delivered":
      return "success";
    case "created":
      return "warning";
    case "cancelled":
    case "failed":
      return "danger";
    case "refunded":
      return "info";
    default:
      return "default";
  }
}

function formatDate(dateStr) {
  return new Date(dateStr).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatShort(dateStr) {
  return new Date(dateStr).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function OrdersModule() {
  usePageTitle("Orders");
  const [orders, setOrders] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [customerType, setCustomerType] = useState("all");
  const [page, setPage] = useState(1);
  const limit = 15;

  const [expandedId, setExpandedId] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const [newStatus, setNewStatus] = useState("");
  const [statusNote, setStatusNote] = useState("");

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchOrders = useCallback(async () => {
    try {
      const params = { page, limit };
      if (debouncedSearch) params.search = debouncedSearch;
      if (statusFilter) params.status = statusFilter;
      if (customerType && customerType !== "all")
        params.customerType = customerType;
      const data = await getAdminOrders(params);
      setOrders(data.orders);
      setTotal(data.total);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to load orders");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, customerType, page]);

  // Single fetch effect
  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  function toggleExpand(id) {
    setExpandedId(expandedId === id ? null : id);
    setNewStatus("");
    setStatusNote("");
  }

  async function handleStatusUpdate(orderId) {
    if (!newStatus) return;
    setUpdatingId(orderId);
    setError("");
    try {
      await updateOrderStatus(orderId, { status: newStatus, note: statusNote });
      setNewStatus("");
      setStatusNote("");
      await fetchOrders();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to update status");
    } finally {
      setUpdatingId(null);
    }
  }

  const totalPages = Math.ceil(total / limit);

  if (loading) {
    return (
      <div className="flex justify-center py-32">
        <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Orders</h1>
          <p className="text-gray-500 text-sm mt-1">{total} orders total</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by order ID, name, or email..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
        >
          <option value="">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s} className="capitalize">
              {s}
            </option>
          ))}
        </select>
        <select
          value={customerType}
          onChange={(e) => {
            setCustomerType(e.target.value);
            setPage(1);
          }}
          className="px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
        >
          <option value="all">All customers</option>
          <option value="user">Registered users</option>
          <option value="guest">Guests</option>
        </select>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {/* Orders table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="text-left px-5 py-3 font-medium text-gray-500">
                  Order
                </th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">
                  Customer
                </th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">
                  Date
                </th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">
                  Amount
                </th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">
                  Items
                </th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">
                  Status
                </th>
                <th className="w-10"></th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => {
                const isExpanded = expandedId === order.id;
                const addr = order.shippingAddress
                  ? typeof order.shippingAddress === "string"
                    ? JSON.parse(order.shippingAddress)
                    : order.shippingAddress
                  : {};
                const hasAddress = addr.line1;

                return (
                  <Fragment key={order.id}>
                    <tr
                      className="border-b border-gray-50 hover:bg-gray-50 cursor-pointer transition-colors"
                      onClick={() => toggleExpand(order.id)}
                    >
                      <td className="px-5 py-3 font-medium">
                        <Link
                          to={`/dashboard/orders/${order.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="text-brand-blue hover:underline flex items-center gap-1"
                        >
                          {order.id} <ExternalLink className="h-3 w-3" />
                        </Link>
                      </td>
                      <td className="px-5 py-3">
                        <p className="text-gray-900">
                          {order.customerName || "-"}
                          {order.isGuest && (
                            <span className="ml-2 px-1.5 py-0.5 text-[10px] font-medium rounded bg-amber-100 text-amber-800 align-middle">
                              GUEST
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-gray-500">
                          {order.customerEmail || order.guestEmail || "-"}
                        </p>
                      </td>
                      <td className="px-5 py-3 text-gray-500">
                        {formatShort(order.createdAt)}
                      </td>
                      <td className="px-5 py-3 font-medium text-gray-900">
                        {order.currency === "INR" ? "\u20B9" : "$"}
                        {(order.totalAmount || order.amount).toLocaleString(
                          "en-IN",
                        )}
                      </td>
                      <td className="px-5 py-3 text-gray-500">
                        {order.items?.length || order.quantity || 0}
                      </td>
                      <td className="px-5 py-3">
                        <Badge
                          variant={statusVariant(order.status)}
                          className="capitalize"
                        >
                          {order.status}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 text-gray-400">
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </td>
                    </tr>

                    {/* Expanded detail row */}
                    {isExpanded && (
                      <tr className="bg-gray-50">
                        <td colSpan={7} className="px-5 py-4">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            {/* Items */}
                            <div>
                              <h4 className="font-semibold text-gray-900 text-xs uppercase mb-2">
                                Items
                              </h4>
                              <div className="space-y-2">
                                {(order.items?.length > 0
                                  ? order.items
                                  : [
                                      {
                                        productName: order.productName,
                                        quantity: order.quantity,
                                        unitPrice: order.amount,
                                      },
                                    ]
                                ).map((item, i) => (
                                  <div
                                    key={item.id || i}
                                    className="flex justify-between text-sm"
                                  >
                                    <span className="text-gray-700">
                                      {item.productName} x{item.quantity}
                                    </span>
                                    <span className="text-gray-900 font-medium">
                                      {"\u20B9"}
                                      {(
                                        item.unitPrice * item.quantity
                                      ).toLocaleString("en-IN")}
                                    </span>
                                  </div>
                                ))}
                              </div>
                              {hasAddress && (
                                <div className="mt-4">
                                  <h4 className="font-semibold text-gray-900 text-xs uppercase mb-1">
                                    Shipping
                                  </h4>
                                  <p className="text-sm text-gray-600">
                                    {addr.line1}
                                  </p>
                                  {addr.line2 && (
                                    <p className="text-sm text-gray-600">
                                      {addr.line2}
                                    </p>
                                  )}
                                  <p className="text-sm text-gray-600">
                                    {addr.city}, {addr.state} {addr.pincode}
                                  </p>
                                </div>
                              )}
                              {order.notes && (
                                <div className="mt-3">
                                  <h4 className="font-semibold text-gray-900 text-xs uppercase mb-1">
                                    Notes
                                  </h4>
                                  <p className="text-sm text-gray-600">
                                    {order.notes}
                                  </p>
                                </div>
                              )}
                            </div>

                            {/* Status history */}
                            <div>
                              <h4 className="font-semibold text-gray-900 text-xs uppercase mb-2">
                                Status History
                              </h4>
                              {order.statusHistory?.length > 0 ? (
                                <div className="space-y-3">
                                  {order.statusHistory.map((entry, i) => (
                                    <div
                                      key={entry.id}
                                      className="flex items-start gap-2"
                                    >
                                      <div className="flex flex-col items-center">
                                        <div className="w-2.5 h-2.5 rounded-full bg-brand-blue flex-shrink-0 mt-1" />
                                        {i < order.statusHistory.length - 1 && (
                                          <div className="w-0.5 h-4 bg-gray-200 mt-0.5" />
                                        )}
                                      </div>
                                      <div>
                                        <p className="text-sm font-medium text-gray-900 capitalize">
                                          {entry.status}
                                        </p>
                                        <p className="text-xs text-gray-500 flex items-center gap-1">
                                          <Clock className="h-3 w-3" />{" "}
                                          {formatDate(entry.createdAt)}
                                        </p>
                                        {entry.note && (
                                          <p className="text-xs text-gray-600">
                                            {entry.note}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-sm text-gray-400">
                                  No history
                                </p>
                              )}
                            </div>

                            {/* Update status */}
                            <div>
                              <h4 className="font-semibold text-gray-900 text-xs uppercase mb-2">
                                Update Status
                              </h4>
                              <select
                                value={newStatus}
                                onChange={(e) => setNewStatus(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue mb-2"
                              >
                                <option value="">Select status...</option>
                                {(ALLOWED_TRANSITIONS[order.status] || []).map(
                                  (s) => (
                                    <option
                                      key={s}
                                      value={s}
                                      className="capitalize"
                                    >
                                      {s}
                                    </option>
                                  ),
                                )}
                              </select>
                              <input
                                type="text"
                                value={statusNote}
                                onChange={(e) => setStatusNote(e.target.value)}
                                placeholder="Optional note..."
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue mb-2"
                              />
                              <button
                                onClick={() => handleStatusUpdate(order.id)}
                                disabled={!newStatus || updatingId === order.id}
                                className="w-full px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800 transition-colors disabled:opacity-50"
                              >
                                {updatingId === order.id
                                  ? "Updating..."
                                  : "Update Status"}
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}

              {orders.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-gray-400"
                  >
                    <Package className="h-8 w-8 mx-auto mb-2 text-gray-300" />
                    {search || statusFilter || customerType !== "all"
                      ? "No orders match your filters."
                      : "No orders yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-gray-500">
            Page {page} of {totalPages} ({total} orders)
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              Previous
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
