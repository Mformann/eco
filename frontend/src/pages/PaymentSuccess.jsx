import { useState, useEffect, useRef } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { CheckCircle, Package, MapPin, Copy, Check } from "lucide-react";
import { getOrder, getGuestOrder } from "../api/orders.js";
import usePageTitle from "../hooks/usePageTitle";
import Badge from "../components/ui/Badge";
import { useAuth } from "../context/AuthContext";
import { useStoreSettings } from "../context/StoreSettingsContext";
import { trackPurchase } from "../lib/pixels";
import { getItem, removeItem } from "../lib/storage";

export default function PaymentSuccess() {
  usePageTitle("Order Confirmed");
  const [params] = useSearchParams();
  const urlOrderId = params.get("orderId");
  const urlToken = params.get("token") || "";
  const { user } = useAuth();

  // Fall back to localStorage in case Razorpay's redirect dropped the params.
  const storedToken = getItem("lastGuestOrderToken") || "";
  const storedOrderId = getItem("lastGuestOrderId") || "";
  const guestToken = urlToken || (!user ? storedToken : "");
  const orderId = urlOrderId || (!user ? storedOrderId : "");

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(!!orderId);
  const [copied, setCopied] = useState(false);
  const { settings } = useStoreSettings();
  const tracked = useRef(false);

  useEffect(() => {
    if (!orderId) return;
    const fetcher =
      !user && guestToken
        ? getGuestOrder(orderId, guestToken)
        : getOrder(orderId);
    fetcher
      .then((data) => {
        setOrder(data);
        // Fire Purchase event exactly once per order confirmation view
        if (!tracked.current) {
          tracked.current = true;
          trackPurchase(data, settings);
        }
      })
      .catch(() => {}) // silently fail — still show basic success
      .finally(() => setLoading(false));
  }, [orderId, settings, user, guestToken]);

  const trackingUrl = guestToken
    ? `${window.location.origin}/order/track?token=${encodeURIComponent(guestToken)}`
    : "";

  async function copyTrackingUrl() {
    if (!trackingUrl) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(trackingUrl);
      } else {
        // Legacy fallback for non-HTTPS contexts
        const ta = document.createElement("textarea");
        ta.value = trackingUrl;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked — user can still copy manually */
    }
  }

  function clearGuestTokens() {
    removeItem("lastGuestOrderToken");
    removeItem("lastGuestOrderId");
  }

  const showGuestCard = !user && !!guestToken;
  const guestEmail = order?.guestEmail || order?.customerEmail || "";

  function safeParse(val) {
    if (!val) return null;
    if (typeof val !== "string") return val;
    try {
      return JSON.parse(val);
    } catch {
      return null;
    }
  }
  const shippingAddr = safeParse(order?.shippingAddress);
  const billingAddr = safeParse(order?.billingAddress);
  const hasBilling = billingAddr && billingAddr.line1;
  const hasShipping = shippingAddr && shippingAddr.line1;
  const billingSameAsShipping =
    hasBilling &&
    hasShipping &&
    billingAddr.line1 === shippingAddr.line1 &&
    billingAddr.pincode === shippingAddr.pincode &&
    billingAddr.state === shippingAddr.state;

  const items = order?.items?.length > 0 ? order.items : [];

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      {/* Success header */}
      <div className="text-center mb-8">
        <CheckCircle className="h-16 w-16 text-green-500 mx-auto mb-4" />
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Payment Successful!
        </h1>
        <p className="text-gray-500">
          Your order has been confirmed and is being processed.
        </p>
        {orderId && (
          <p className="text-sm text-gray-400 mt-1">Order ID: {orderId}</p>
        )}
      </div>

      {/* Guest tracking link card */}
      {showGuestCard && (
        <div
          data-testid="guest-tracking-card"
          className="my-6 p-4 border-2 border-brand-blue/30 bg-brand-blue/5 rounded-xl"
        >
          <h3 className="font-semibold text-gray-900 mb-2">
            Save your tracking link
          </h3>
          <p className="text-sm text-gray-700 mb-3">
            You&apos;re checking out as a guest, so we won&apos;t keep this in
            an account for you. Bookmark or copy this link — you can check
            status and download your invoice anytime.
          </p>
          <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-lg p-2 text-sm">
            <code
              data-testid="guest-tracking-url"
              className="flex-1 break-all text-xs text-gray-700 font-mono"
            >
              {trackingUrl}
            </code>
            <button
              type="button"
              onClick={copyTrackingUrl}
              data-testid="guest-tracking-copy"
              className="inline-flex items-center gap-1 px-3 py-1 rounded bg-brand-blue text-white text-xs font-semibold hover:bg-blue-800"
            >
              {copied ? (
                <Check className="h-3 w-3" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              {copied ? "Copied!" : "Copy"}
            </button>
          </div>
          <Link
            to={`/order/track?token=${encodeURIComponent(guestToken)}`}
            className="inline-block mt-3 text-brand-blue text-sm underline"
          >
            Open tracking page →
          </Link>
          <p className="text-xs text-gray-500 mt-3">
            We&apos;ve also emailed this link to {guestEmail || "you"}.
          </p>
        </div>
      )}

      {/* Order details */}
      {loading ? (
        <div className="flex justify-center py-8">
          <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
        </div>
      ) : order ? (
        <div className="space-y-4 mb-8">
          {/* Items */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="px-5 py-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
              <h3 className="font-semibold text-gray-900 text-sm flex items-center gap-2">
                <Package className="h-4 w-4" /> Order Items
              </h3>
              <Badge variant="success" className="capitalize">
                {order.status}
              </Badge>
            </div>
            <div className="divide-y divide-gray-50">
              {items.map((item) => (
                <div key={item.id} className="flex justify-between px-5 py-3">
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {item.productName}
                    </p>
                    <p className="text-xs text-gray-500">
                      {item.quantity} x {"\u20B9"}
                      {Number(item.unitPrice).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-gray-900">
                    {"\u20B9"}
                    {(item.quantity * item.unitPrice).toLocaleString("en-IN")}
                  </p>
                </div>
              ))}
            </div>
            <div className="border-t border-gray-100 px-5 py-3 flex justify-between items-center bg-gray-50">
              <span className="font-medium text-gray-700">Total</span>
              <span className="text-lg font-bold text-gray-900">
                {order.currency === "INR" ? "\u20B9" : "$"}
                {order.amount.toLocaleString("en-IN")}
              </span>
            </div>
          </div>

          {/* Addresses */}
          <div className="grid gap-4 sm:grid-cols-2">
            {hasShipping && (
              <div
                data-testid="success-delivery-address"
                className="bg-white rounded-xl border border-gray-200 p-5"
              >
                <h3 className="font-semibold text-gray-900 text-sm mb-2 flex items-center gap-2">
                  <MapPin className="h-4 w-4" /> Delivery Address
                </h3>
                {shippingAddr.companyName && (
                  <p className="text-xs text-gray-500 italic mb-0.5">
                    {shippingAddr.companyName}
                  </p>
                )}
                <p className="text-sm text-gray-600">{shippingAddr.line1}</p>
                {shippingAddr.line2 && (
                  <p className="text-sm text-gray-600">{shippingAddr.line2}</p>
                )}
                <p className="text-sm text-gray-600">
                  {shippingAddr.city}, {shippingAddr.state}{" "}
                  {shippingAddr.pincode}
                </p>
              </div>
            )}
            {hasBilling && (
              <div
                data-testid="success-billing-address"
                className="bg-white rounded-xl border border-gray-200 p-5"
              >
                <h3 className="font-semibold text-gray-900 text-sm mb-2 flex items-center gap-2">
                  <MapPin className="h-4 w-4" /> Billing Address
                  {billingSameAsShipping && (
                    <span className="text-xs font-normal text-gray-500">
                      (same as delivery)
                    </span>
                  )}
                </h3>
                {billingAddr.companyName && (
                  <p className="text-xs text-gray-500 italic mb-0.5">
                    {billingAddr.companyName}
                  </p>
                )}
                <p className="text-sm text-gray-600">{billingAddr.line1}</p>
                {billingAddr.line2 && (
                  <p className="text-sm text-gray-600">{billingAddr.line2}</p>
                )}
                <p className="text-sm text-gray-600">
                  {billingAddr.city}, {billingAddr.state} {billingAddr.pincode}
                </p>
                {billingAddr.gstin && (
                  <p className="text-xs text-gray-500 mt-1">
                    GSTIN: {billingAddr.gstin}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Actions */}
      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        {user && orderId && (
          <Link
            to={`/account/orders/${orderId}`}
            className="px-6 py-3 text-sm font-semibold text-brand-blue border border-brand-blue rounded-xl hover:bg-blue-50 transition-colors text-center"
          >
            View Order Details
          </Link>
        )}
        <Link
          to="/"
          onClick={clearGuestTokens}
          className="px-6 py-3 text-sm font-semibold text-white bg-brand-blue rounded-xl hover:bg-blue-800 transition-colors text-center"
        >
          Continue Shopping
        </Link>
      </div>
    </div>
  );
}
