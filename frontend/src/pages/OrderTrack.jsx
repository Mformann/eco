import { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Package, Clock, Search, Download, AlertCircle } from "lucide-react";
import { trackOrder } from "../api/orders.js";
import { BASE_URL } from "../api/client.js";
import usePageTitle from "../hooks/usePageTitle";
import Badge from "../components/ui/Badge";

function statusVariant(status) {
  switch (status) {
    case "paid":
    case "captured":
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
  if (!dateStr) return "";
  return new Date(dateStr).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function OrderTrack() {
  usePageTitle("Track Order");
  const [params, setParams] = useSearchParams();
  const initialToken = params.get("token") || "";
  const [token, setToken] = useState(initialToken);
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function lookup(t) {
    setLoading(true);
    setError("");
    setOrder(null);
    try {
      const data = await trackOrder(t);
      setOrder(data);
    } catch (err) {
      const status = err?.response?.status;
      setError(
        status === 404
          ? "We couldn't find an order with that tracking token. Please double-check the link."
          : "Could not load order. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialToken) lookup(initialToken);
  }, [initialToken]);

  function onSubmit(e) {
    e.preventDefault();
    const t = token.trim();
    if (!t) return;
    setParams({ token: t });
    if (t === initialToken) lookup(t); // re-fetch if same token already in URL
  }

  const currSymbol = order?.currency === "INR" ? "\u20B9" : "$";
  const items = order?.items || [];
  const invoiceUrl =
    order?.hasInvoice && initialToken
      ? `${BASE_URL}/invoices/${order.id}/download?token=${encodeURIComponent(initialToken)}`
      : null;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-1">
          Track your order
        </h1>
        <p className="text-sm text-gray-500">
          Enter the tracking token from your order confirmation email to view
          status and download your invoice.
        </p>
      </div>

      {/* Lookup form */}
      <form
        onSubmit={onSubmit}
        className="bg-white rounded-xl border border-gray-200 p-4 mb-6"
      >
        <label
          htmlFor="track-token"
          className="block text-sm font-medium text-gray-700 mb-1"
        >
          Tracking token
        </label>
        <div className="flex gap-2">
          <input
            id="track-token"
            type="text"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste your tracking token here"
            className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/40"
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="submit"
            disabled={loading || !token.trim()}
            className="inline-flex items-center gap-1 px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50"
          >
            <Search className="h-4 w-4" />
            {loading ? "Looking up…" : "Track"}
          </button>
        </div>
      </form>

      {/* Loading */}
      {loading && (
        <div className="flex justify-center py-8">
          <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
        </div>
      )}

      {/* Error */}
      {error && !loading && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4 flex items-start gap-2">
          <AlertCircle className="h-5 w-5 text-red-500 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Order summary */}
      {order && !loading && (
        <div className="space-y-4">
          {/* Header */}
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Package className="h-5 w-5 text-brand-blue" />
                <h2 className="text-lg font-bold text-gray-900">{order.id}</h2>
              </div>
              <Badge
                variant={statusVariant(order.status)}
                className="capitalize text-sm"
              >
                {order.status}
              </Badge>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-gray-500">Placed on</p>
                <p className="font-medium text-gray-900">
                  {formatDate(order.createdAt)}
                </p>
              </div>
              <div>
                <p className="text-gray-500">Total</p>
                <p className="font-medium text-gray-900">
                  {currSymbol}
                  {(order.totalAmount || 0).toLocaleString("en-IN")}
                </p>
              </div>
              {order.customerName && (
                <div>
                  <p className="text-gray-500">Customer</p>
                  <p className="font-medium text-gray-900 truncate">
                    {order.customerName}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Invoice download */}
          {invoiceUrl && (
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <a
                href={invoiceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-blue-800 transition-colors"
              >
                <Download className="h-4 w-4" />
                Download Invoice (PDF)
              </a>
            </div>
          )}

          {/* Items */}
          {items.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="px-5 py-3 border-b border-gray-100 bg-gray-50">
                <h3 className="font-semibold text-gray-900 text-sm">Items</h3>
              </div>
              <div className="divide-y divide-gray-50">
                {items.map((item, i) => (
                  <div
                    key={i}
                    className="px-5 py-3 flex items-center justify-between"
                  >
                    <div className="min-w-0 flex-1 pr-3">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {item.productName}
                      </p>
                      <p className="text-xs text-gray-500">
                        {item.quantity} x {currSymbol}
                        {Number(item.unitPrice).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <p className="text-sm font-semibold text-gray-900 whitespace-nowrap">
                      {currSymbol}
                      {(item.quantity * item.unitPrice).toLocaleString("en-IN")}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Totals */}
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <h3 className="font-semibold text-gray-900 text-sm mb-3">
              Order totals
            </h3>
            <div className="space-y-2 text-sm">
              {order.subtotal > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-600">Subtotal</span>
                  <span className="font-medium">
                    {currSymbol}
                    {order.subtotal.toLocaleString("en-IN")}
                  </span>
                </div>
              )}
              {order.shippingAmount > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-600">Shipping</span>
                  <span className="font-medium">
                    {currSymbol}
                    {order.shippingAmount.toLocaleString("en-IN")}
                  </span>
                </div>
              )}
              {order.taxAmount > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-600">Tax</span>
                  <span className="font-medium">
                    {currSymbol}
                    {order.taxAmount.toLocaleString("en-IN")}
                  </span>
                </div>
              )}
              <div className="border-t pt-2 flex justify-between font-bold">
                <span>Total</span>
                <span className="text-lg">
                  {currSymbol}
                  {(order.totalAmount || 0).toLocaleString("en-IN")}
                </span>
              </div>
            </div>
          </div>

          {/* Status timeline */}
          {order.statusHistory?.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="px-5 py-3 border-b border-gray-100 bg-gray-50">
                <h3 className="font-semibold text-gray-900 text-sm">
                  Status history
                </h3>
              </div>
              <div className="p-5">
                <div className="space-y-4">
                  {order.statusHistory.map((entry, i) => (
                    <div key={i} className="flex items-start gap-3">
                      <div className="flex flex-col items-center">
                        <div className="w-3 h-3 rounded-full bg-brand-blue flex-shrink-0 mt-0.5" />
                        {i < order.statusHistory.length - 1 && (
                          <div className="w-0.5 h-6 bg-gray-200 mt-1" />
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
                          <p className="text-xs text-gray-600 mt-0.5">
                            {entry.note}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="text-center pt-2">
            <Link to="/" className="text-sm text-brand-blue hover:underline">
              Continue shopping →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
