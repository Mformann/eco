import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  MapPin,
  Plus,
  Save,
  X,
  Star,
  CreditCard,
  ArrowLeft,
  Info,
  Wallet,
  UserPlus,
  LogIn,
} from "lucide-react";
import StepIndicator from "../components/ui/StepIndicator";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { useWallet } from "../context/WalletContext";
import { getAddresses, createAddress } from "../api/addresses.js";
import {
  createOrder,
  getOrderQuote,
  createGuestOrder,
  getGuestOrderQuote,
} from "../api/orders.js";
import { verifyPayment } from "../api/payments.js";
import { loadRazorpay } from "../lib/loadRazorpay";
import { setItem } from "../lib/storage.js";
import usePageTitle from "../hooks/usePageTitle";

const STEPS = ["Cart Review", "Addresses", "Payment"];

const BLANK_ADDR = {
  label: "Home",
  line1: "",
  line2: "",
  city: "",
  state: "",
  pincode: "",
  isDefault: false,
  companyName: "",
  gstin: "",
};

export default function Checkout() {
  usePageTitle("Checkout");
  const navigate = useNavigate();
  const { user } = useAuth();
  const { items, subtotal, itemCount, fetchCart, loading } = useCart();
  const { balance: walletBalance, refresh: refreshWallet } = useWallet();

  const [step, setStep] = useState(0);
  const [error, setError] = useState("");

  // Wallet redemption
  const [walletAmount, setWalletAmount] = useState(0);
  const [walletEnabled, setWalletEnabled] = useState(false);

  // Address state
  const [addresses, setAddresses] = useState([]);
  const [selectedShippingId, setSelectedShippingId] = useState(null);
  const [selectedBillingId, setSelectedBillingId] = useState(null);
  const [sameAsShipping, setSameAsShipping] = useState(false);
  const [loadingAddresses, setLoadingAddresses] = useState(false);

  // Add-new-address state (for delivery vs billing)
  const [addingNew, setAddingNew] = useState(null); // 'shipping' | 'billing' | null
  const [newAddr, setNewAddr] = useState({ ...BLANK_ADDR });
  const [savingAddr, setSavingAddr] = useState(false);

  // Payment state
  const [paying, setPaying] = useState(false);

  // Quote state
  const [quote, setQuote] = useState(null);
  const [loadingQuote, setLoadingQuote] = useState(false);

  // ── Guest checkout state ────────────────────────────────────────────────
  // Default ON for non-authed users so they see the form immediately.
  const [guestMode, setGuestMode] = useState(true);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [notes, setNotes] = useState("");
  const [guestSameAsShipping, setGuestSameAsShipping] = useState(true);
  const [guestShipping, setGuestShipping] = useState({
    line1: "",
    line2: "",
    city: "",
    state: "",
    pincode: "",
    country: "India",
    name: "",
    phone: "",
  });
  const [guestBilling, setGuestBilling] = useState({
    line1: "",
    line2: "",
    city: "",
    state: "",
    pincode: "",
    country: "India",
    name: "",
    phone: "",
    companyName: "",
    gstin: "",
  });

  const isGuest = !user && guestMode;
  const guestShippingValid = !!(
    guestShipping.line1 &&
    guestShipping.city &&
    guestShipping.state &&
    guestShipping.pincode
  );
  const guestBillingValid =
    guestSameAsShipping ||
    !!(
      guestBilling.line1 &&
      guestBilling.city &&
      guestBilling.state &&
      guestBilling.pincode
    );

  // Redirect if cart is empty (wait until cart has finished loading)
  useEffect(() => {
    if (!loading && items.length === 0) navigate("/cart", { replace: true });
  }, [loading, items.length, navigate]);

  // Fetch addresses when entering the address step
  useEffect(() => {
    if (step === 1) {
      setLoadingAddresses(true);
      getAddresses()
        .then((data) => {
          setAddresses(data);
          const def = data.find((a) => a.isDefault);
          const fallback = data[0]?.id || null;
          setSelectedShippingId((prev) => prev || (def ? def.id : fallback));
        })
        .catch(() => setError("Failed to load addresses"))
        .finally(() => setLoadingAddresses(false));
    }
  }, [step]);

  async function handleAddAddress(e) {
    e.preventDefault();
    if (!newAddr.line1 || !newAddr.city || !newAddr.state || !newAddr.pincode) {
      setError("Address line, city, state, and pincode are required");
      return;
    }
    setSavingAddr(true);
    setError("");
    try {
      const addr = await createAddress(newAddr);
      setAddresses((prev) => [...prev, addr]);
      if (addingNew === "shipping") {
        setSelectedShippingId(addr.id);
      } else if (addingNew === "billing") {
        setSelectedBillingId(addr.id);
      }
      setAddingNew(null);
      setNewAddr({ ...BLANK_ADDR });
    } catch (err) {
      setError(err.response?.data?.error || "Failed to add address");
    } finally {
      setSavingAddr(false);
    }
  }

  async function handleContinueFromAddresses() {
    setError("");
    if (!selectedShippingId) {
      setError("Please select a delivery address.");
      return;
    }
    if (!sameAsShipping && !selectedBillingId) {
      setError(
        'Please select a billing address, or tick "Billing same as delivery address".',
      );
      return;
    }
    setLoadingQuote(true);
    try {
      const q = await getOrderQuote({
        shippingAddressId: selectedShippingId,
        billingAddressId: sameAsShipping
          ? selectedShippingId
          : selectedBillingId,
        sameAsShipping: !!sameAsShipping,
      });
      setQuote(q);
      setStep(2);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to calculate taxes");
    } finally {
      setLoadingQuote(false);
    }
  }

  // Re-fetch quote when walletAmount changes (debounced via effect)
  useEffect(() => {
    if (step !== 2 || !selectedShippingId) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const q = await getOrderQuote({
          shippingAddressId: selectedShippingId,
          billingAddressId: sameAsShipping
            ? selectedShippingId
            : selectedBillingId,
          sameAsShipping: !!sameAsShipping,
          walletAmount: walletEnabled ? walletAmount : 0,
        });
        if (!cancelled) setQuote(q);
      } catch {
        /* silent — fall back to last quote */
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [
    walletAmount,
    walletEnabled,
    step,
    selectedShippingId,
    sameAsShipping,
    selectedBillingId,
  ]);

  // ── Guest quote — debounced refresh whenever the inline addresses change.
  // Renders the same totals UI as the authed flow.
  useEffect(() => {
    if (!isGuest) return;
    if (!guestShippingValid) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setLoadingQuote(true);
      try {
        const ship = {
          ...guestShipping,
          name: guestShipping.name || guestName,
          phone: guestShipping.phone || guestPhone,
        };
        const bill = guestSameAsShipping
          ? null
          : {
              ...guestBilling,
              name: guestBilling.name || guestName,
              phone: guestBilling.phone || guestPhone,
            };
        const q = await getGuestOrderQuote({
          shippingAddress: ship,
          billingAddress: bill,
          sameAsShipping: !!guestSameAsShipping,
        });
        if (!cancelled) setQuote(q);
      } catch {
        /* silent — totals fall back to subtotal */
      } finally {
        if (!cancelled) setLoadingQuote(false);
      }
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [
    isGuest,
    guestShippingValid,
    guestShipping,
    guestBilling,
    guestSameAsShipping,
    guestName,
    guestPhone,
  ]);

  async function handlePlaceOrder() {
    if (!selectedShippingId) {
      setError("Please select a delivery address before placing your order.");
      setStep(1);
      return;
    }
    if (!sameAsShipping && !selectedBillingId) {
      setError("Please select a billing address before placing your order.");
      setStep(1);
      return;
    }
    setPaying(true);
    setError("");
    try {
      // 1. Create order from cart (may apply wallet credit)
      const effectiveWallet = walletEnabled ? walletAmount : 0;
      const orderData = await createOrder({
        shippingAddressId: selectedShippingId,
        billingAddressId: sameAsShipping
          ? selectedShippingId
          : selectedBillingId,
        sameAsShipping: !!sameAsShipping,
        walletAmount: effectiveWallet,
      });

      // Fully paid by wallet → backend already marked the order paid. Skip Razorpay.
      if (orderData.paid) {
        try {
          await Promise.all([fetchCart(), refreshWallet()]);
        } catch {
          /* best-effort */
        }
        navigate(`/payment/success?orderId=${orderData.orderId}`);
        return;
      }

      // 2. Open Razorpay for the remaining balance
      const options = {
        key: import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "PackCatalog",
        description: `Order ${orderData.orderId}`,
        order_id: orderData.razorpayOrderId,
        prefill: {
          name: user?.name || "",
          email: user?.email || "",
        },
        handler: async function (response) {
          try {
            await verifyPayment({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
          } catch (_err) {
            setError(
              "Payment verification failed. Contact support if charged.",
            );
            setPaying(false);
            return;
          }
          try {
            await Promise.all([fetchCart(), refreshWallet()]);
          } catch (_e) {
            /* best-effort */
          }
          navigate(`/payment/success?orderId=${orderData.orderId}`);
        },
        modal: {
          ondismiss: () => {
            setError(
              "Payment was cancelled. Your order is pending — you can retry.",
            );
            setPaying(false);
          },
        },
      };

      try {
        const Razorpay = await loadRazorpay();
        const rzp = new Razorpay(options);
        rzp.open();
      } catch {
        setError(
          "Payment gateway failed to load. Please refresh and try again.",
        );
        setPaying(false);
      }
    } catch (err) {
      setError(
        err.response?.data?.error || err.message || "Failed to create order",
      );
      setPaying(false);
    }
  }

  // ── Guest pay handler — mirrors handlePlaceOrder but uses guest endpoints ──
  async function handleGuestPay() {
    setError("");
    if (!guestName || !guestEmail || !guestPhone) {
      setError("Name, email and phone are required");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) {
      setError("Please enter a valid email address");
      return;
    }
    if (!guestShippingValid) {
      setError("Complete shipping address is required");
      return;
    }
    if (!guestBillingValid) {
      setError("Complete billing address is required");
      return;
    }

    setPaying(true);
    try {
      const ship = {
        ...guestShipping,
        name: guestShipping.name || guestName,
        phone: guestShipping.phone || guestPhone,
      };
      const bill = guestSameAsShipping
        ? null
        : {
            ...guestBilling,
            name: guestBilling.name || guestName,
            phone: guestBilling.phone || guestPhone,
          };

      const orderData = await createGuestOrder({
        guest: { name: guestName, email: guestEmail, phone: guestPhone },
        shippingAddress: ship,
        billingAddress: bill,
        sameAsShipping: !!guestSameAsShipping,
        buyerGstin: gstin || "",
        notes: notes || "",
      });

      const orderId = orderData.order?.id || orderData.orderId;
      const guestToken = orderData.guestToken;
      // Persist tracking link so the success page (and any later visit) can read it.
      if (guestToken) setItem("lastGuestOrderToken", guestToken);
      if (orderId) setItem("lastGuestOrderId", orderId);

      const options = {
        key: orderData.key || import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount:
          orderData.amountPaise ||
          orderData.amount ||
          Math.round((orderData.order?.totalAmount || 0) * 100),
        currency: orderData.currency || "INR",
        name: "PackCatalog",
        description: `Order ${orderId}`,
        order_id: orderData.razorpayOrderId,
        prefill: {
          name: guestName,
          email: guestEmail,
          contact: guestPhone,
        },
        handler: async function (response) {
          try {
            await verifyPayment({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
          } catch (_err) {
            // Payment likely captured server-side via webhook — surface a warn flag
            // so the success page can show a soft notice. Don't block the user.
            navigate(
              `/payment/success?orderId=${orderId}&token=${guestToken || ""}&warn=verify`,
            );
            return;
          }
          try {
            await fetchCart();
          } catch {
            /* best-effort */
          }
          navigate(
            `/payment/success?orderId=${orderId}&token=${guestToken || ""}`,
          );
        },
        modal: {
          ondismiss: () => {
            setError(
              "Payment was cancelled. Your order is pending — you can retry.",
            );
            setPaying(false);
          },
        },
      };

      try {
        const Razorpay = await loadRazorpay();
        const rzp = new Razorpay(options);
        rzp.open();
      } catch {
        setError(
          "Payment gateway failed to load. Please refresh and try again.",
        );
        setPaying(false);
      }
    } catch (err) {
      setError(
        err.response?.data?.error || err.message || "Failed to create order",
      );
      setPaying(false);
    }
  }

  const selectedShipping = addresses.find((a) => a.id === selectedShippingId);
  const selectedBilling = sameAsShipping
    ? selectedShipping
    : addresses.find((a) => a.id === selectedBillingId);

  // ── Guest checkout view (only when not logged in) ─────────────────────────
  if (!user) {
    return (
      <GuestCheckoutView
        items={items}
        itemCount={itemCount}
        subtotal={subtotal}
        guestMode={guestMode}
        setGuestMode={setGuestMode}
        guestName={guestName}
        setGuestName={setGuestName}
        guestEmail={guestEmail}
        setGuestEmail={setGuestEmail}
        guestPhone={guestPhone}
        setGuestPhone={setGuestPhone}
        gstin={gstin}
        setGstin={setGstin}
        notes={notes}
        setNotes={setNotes}
        guestSameAsShipping={guestSameAsShipping}
        setGuestSameAsShipping={setGuestSameAsShipping}
        guestShipping={guestShipping}
        setGuestShipping={setGuestShipping}
        guestBilling={guestBilling}
        setGuestBilling={setGuestBilling}
        quote={quote}
        loadingQuote={loadingQuote}
        paying={paying}
        error={error}
        onSubmit={handleGuestPay}
      />
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Step indicator */}
      <div className="mb-8">
        <StepIndicator steps={STEPS} currentStep={step} onStepClick={setStep} />
      </div>

      {error && (
        <div
          data-testid="checkout-error"
          className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-6"
        >
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {/* Step 1: Cart Review */}
      {step === 0 && (
        <div>
          <h2 className="text-xl font-bold text-gray-900 mb-4">
            Review Your Cart
          </h2>
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-4">
            <div className="divide-y divide-gray-50">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between px-5 py-4"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-900">{item.name}</p>
                    <p className="text-sm text-gray-500">
                      {item.quantity} x {"\u20B9"}
                      {Number(item.unitPrice).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <p className="font-semibold text-gray-900">
                    {"\u20B9"}
                    {(item.quantity * item.unitPrice).toLocaleString("en-IN")}
                  </p>
                </div>
              ))}
            </div>
            <div className="border-t border-gray-100 px-5 py-4 flex justify-between items-center bg-gray-50">
              <span className="font-medium text-gray-700">
                Subtotal ({itemCount} items)
              </span>
              <span className="text-xl font-bold text-gray-900">
                {"\u20B9"}
                {subtotal.toLocaleString("en-IN")}
              </span>
            </div>
          </div>

          <div className="flex justify-between">
            <Link
              to="/cart"
              className="flex items-center gap-2 text-sm text-brand-blue hover:underline"
            >
              <ArrowLeft className="h-4 w-4" /> Back to Cart
            </Link>
            <button
              data-testid="continue-to-addresses"
              onClick={() => {
                setStep(1);
                setError("");
              }}
              className="px-6 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-blue-800 transition-colors"
            >
              Continue to Addresses
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Delivery + Billing addresses */}
      {step === 1 && (
        <div>
          {loadingAddresses ? (
            <div className="flex justify-center py-10">
              <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
            </div>
          ) : (
            <>
              {/* Delivery address */}
              <section data-testid="delivery-section" className="mb-8">
                <h2 className="text-xl font-bold text-gray-900 mb-1">
                  Delivery Address
                </h2>
                <p className="text-sm text-gray-500 mb-4">
                  Where do you want your order shipped?
                </p>

                <AddressList
                  addresses={addresses}
                  selectedId={selectedShippingId}
                  onSelect={(id) => {
                    setSelectedShippingId(id);
                    setError("");
                  }}
                  testPrefix="delivery"
                />

                {addingNew === "shipping" ? (
                  <NewAddressForm
                    data={newAddr}
                    onChange={setNewAddr}
                    onSubmit={handleAddAddress}
                    onCancel={() => {
                      setAddingNew(null);
                      setNewAddr({ ...BLANK_ADDR });
                    }}
                    saving={savingAddr}
                    testPrefix="delivery"
                  />
                ) : (
                  <button
                    data-testid="add-delivery-address"
                    onClick={() => {
                      setAddingNew("shipping");
                      setNewAddr({ ...BLANK_ADDR });
                    }}
                    className="flex items-center gap-2 text-sm text-brand-blue font-medium hover:underline mt-3"
                  >
                    <Plus className="h-4 w-4" /> Add New Delivery Address
                  </button>
                )}
              </section>

              {/* Same-as-delivery checkbox */}
              <label
                data-testid="same-as-delivery"
                className="inline-flex items-center gap-2 text-sm font-medium text-gray-700 mb-4 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={sameAsShipping}
                  onChange={(e) => {
                    setSameAsShipping(e.target.checked);
                    if (e.target.checked) {
                      setAddingNew((prev) =>
                        prev === "billing" ? null : prev,
                      );
                    }
                    setError("");
                  }}
                  className="rounded border-gray-300 h-4 w-4"
                />
                Billing address is the same as delivery address
              </label>

              {/* Billing address */}
              {!sameAsShipping && (
                <section data-testid="billing-section" className="mb-8">
                  <h2 className="text-xl font-bold text-gray-900 mb-1">
                    Billing Address
                  </h2>
                  <p className="text-sm text-gray-500 mb-4">
                    Used for GST and invoicing. In this store, the billing state
                    determines the GST type (CGST+SGST within seller state, IGST
                    otherwise).
                  </p>

                  <AddressList
                    addresses={addresses}
                    selectedId={selectedBillingId}
                    onSelect={(id) => {
                      setSelectedBillingId(id);
                      setError("");
                    }}
                    testPrefix="billing"
                  />

                  {addingNew === "billing" ? (
                    <NewAddressForm
                      data={newAddr}
                      onChange={setNewAddr}
                      onSubmit={handleAddAddress}
                      onCancel={() => {
                        setAddingNew(null);
                        setNewAddr({ ...BLANK_ADDR });
                      }}
                      saving={savingAddr}
                      testPrefix="billing"
                      showB2BFields
                    />
                  ) : (
                    <button
                      data-testid="add-billing-address"
                      onClick={() => {
                        setAddingNew("billing");
                        setNewAddr({ ...BLANK_ADDR });
                      }}
                      className="flex items-center gap-2 text-sm text-brand-blue font-medium hover:underline mt-3"
                    >
                      <Plus className="h-4 w-4" /> Add New Billing Address
                    </button>
                  )}
                </section>
              )}

              {addresses.length === 0 && !addingNew && (
                <div className="bg-gray-50 rounded-xl border border-gray-200 p-8 text-center mb-6">
                  <MapPin className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                  <p className="text-gray-500 mb-2">No saved addresses</p>
                  <button
                    onClick={() => {
                      setAddingNew("shipping");
                      setNewAddr({ ...BLANK_ADDR });
                    }}
                    className="text-sm text-brand-blue font-medium hover:underline"
                  >
                    Add your first address
                  </button>
                </div>
              )}
            </>
          )}

          <div className="flex justify-between mt-6">
            <button
              onClick={() => {
                setStep(0);
                setError("");
              }}
              className="flex items-center gap-2 text-sm text-brand-blue hover:underline"
            >
              <ArrowLeft className="h-4 w-4" /> Back to Cart Review
            </button>
            <button
              data-testid="continue-to-payment"
              onClick={handleContinueFromAddresses}
              disabled={loadingQuote}
              className="px-6 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-blue-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loadingQuote ? "Calculating..." : "Continue to Payment"}
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Review & Pay */}
      {step === 2 && (
        <div>
          <h2 className="text-xl font-bold text-gray-900 mb-4">
            Order Summary
          </h2>

          {/* Items */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-4">
            <div className="px-5 py-3 border-b border-gray-100 bg-gray-50">
              <h3 className="font-semibold text-gray-900 text-sm">
                Items ({itemCount})
              </h3>
            </div>
            <div className="divide-y divide-gray-50">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between px-5 py-3"
                >
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {item.name}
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
          </div>

          {/* Addresses */}
          <div className="grid gap-4 sm:grid-cols-2 mb-4">
            {selectedShipping && (
              <div
                data-testid="summary-delivery-address"
                className="bg-white rounded-xl border border-gray-200 p-5"
              >
                <h3 className="font-semibold text-gray-900 text-sm mb-2">
                  Delivery Address
                </h3>
                <AddressSummary addr={selectedShipping} />
              </div>
            )}
            {selectedBilling && (
              <div
                data-testid="summary-billing-address"
                className="bg-white rounded-xl border border-gray-200 p-5"
              >
                <h3 className="font-semibold text-gray-900 text-sm mb-2">
                  Billing Address{" "}
                  {sameAsShipping && (
                    <span className="text-xs font-normal text-gray-500">
                      (same as delivery)
                    </span>
                  )}
                </h3>
                <AddressSummary addr={selectedBilling} />
              </div>
            )}
          </div>

          {/* Place of Supply / GST badge */}
          {quote?.placeOfSupply && (
            <div
              data-testid="place-of-supply"
              className="flex items-start gap-2 bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 mb-4"
            >
              <Info className="h-4 w-4 text-brand-blue mt-0.5 flex-shrink-0" />
              <div className="text-sm text-gray-700">
                <p>
                  <span className="font-semibold">Place of Supply:</span>{" "}
                  {quote.placeOfSupply}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {quote.isInterState
                    ? "Different from seller state — IGST applied."
                    : "Matches seller state — CGST + SGST applied."}
                </p>
              </div>
            </div>
          )}

          {/* Wallet redemption */}
          {walletBalance > 0 && (
            <div
              data-testid="checkout-wallet-section"
              className="bg-white rounded-xl border border-gray-200 px-5 py-4 mb-4"
            >
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={walletEnabled}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    setWalletEnabled(enabled);
                    if (enabled) {
                      const t = quote?.totalAmount || 0;
                      setWalletAmount(Math.min(walletBalance, t));
                    } else {
                      setWalletAmount(0);
                    }
                  }}
                  data-testid="checkout-wallet-enable"
                  className="mt-1 h-4 w-4 rounded"
                />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                    <Wallet className="h-4 w-4 text-brand-blue" /> Use wallet
                    balance
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Available:{" "}
                    <span
                      data-testid="checkout-wallet-balance"
                      className="font-medium text-gray-700"
                    >
                      \u20B9
                      {Number(walletBalance).toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </p>
                </div>
              </label>
              {walletEnabled && (
                <div className="mt-3">
                  <label className="block text-xs text-gray-500 mb-1">
                    Amount to apply
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={Math.min(walletBalance, quote?.totalAmount || 0)}
                    step={0.01}
                    value={walletAmount}
                    onChange={(e) => {
                      const raw = parseFloat(e.target.value);
                      const cap = Math.min(
                        walletBalance,
                        quote?.totalAmount || 0,
                      );
                      setWalletAmount(
                        Math.max(0, Math.min(cap, isNaN(raw) ? 0 : raw)),
                      );
                    }}
                    data-testid="checkout-wallet-amount"
                    className="w-40 px-3 py-1.5 border border-gray-200 rounded-lg text-sm"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">
                    Capped at order total.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Totals breakdown */}
          <div
            data-testid="totals-breakdown"
            className="bg-white rounded-xl border border-gray-200 px-5 py-4 mb-6"
          >
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">Subtotal</span>
                <span className="font-medium">
                  {"\u20B9"}
                  {quote?.subtotal?.toLocaleString("en-IN") ||
                    subtotal.toLocaleString("en-IN")}
                </span>
              </div>
              {quote?.shippingAmount > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-600">Shipping</span>
                  <span className="font-medium">
                    {"\u20B9"}
                    {quote.shippingAmount.toLocaleString("en-IN")}
                  </span>
                </div>
              )}
              {quote?.totalIgst > 0 && (
                <div data-testid="igst-row" className="flex justify-between">
                  <span className="text-gray-600">
                    IGST
                    {quote.items?.[0]?.gstRate
                      ? ` (${quote.items[0].gstRate}%)`
                      : ""}
                  </span>
                  <span className="font-medium">
                    {"\u20B9"}
                    {quote.totalIgst.toLocaleString("en-IN")}
                  </span>
                </div>
              )}
              {(quote?.totalCgst > 0 || quote?.totalSgst > 0) && (
                <>
                  <div data-testid="cgst-row" className="flex justify-between">
                    <span className="text-gray-600">
                      CGST
                      {quote.items?.[0]?.gstRate
                        ? ` (${(quote.items[0].gstRate / 2).toFixed(1)}%)`
                        : ""}
                    </span>
                    <span className="font-medium">
                      {"\u20B9"}
                      {quote?.totalCgst?.toLocaleString("en-IN") || "0"}
                    </span>
                  </div>
                  <div data-testid="sgst-row" className="flex justify-between">
                    <span className="text-gray-600">
                      SGST
                      {quote.items?.[0]?.gstRate
                        ? ` (${(quote.items[0].gstRate / 2).toFixed(1)}%)`
                        : ""}
                    </span>
                    <span className="font-medium">
                      {"\u20B9"}
                      {quote?.totalSgst?.toLocaleString("en-IN") || "0"}
                    </span>
                  </div>
                </>
              )}
              {quote?.shippingTax > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-600">Shipping GST</span>
                  <span className="font-medium">
                    {"\u20B9"}
                    {quote.shippingTax.toLocaleString("en-IN")}
                  </span>
                </div>
              )}
              <div className="border-t pt-2 flex justify-between font-bold">
                <span>Total</span>
                <span data-testid="grand-total" className="text-xl">
                  {"\u20B9"}
                  {quote?.totalAmount?.toLocaleString("en-IN") ||
                    subtotal.toLocaleString("en-IN")}
                </span>
              </div>
              {quote?.walletApplied > 0 && (
                <>
                  <div
                    data-testid="checkout-wallet-applied-row"
                    className="flex justify-between text-green-600"
                  >
                    <span>Wallet applied</span>
                    <span className="font-medium">
                      -{"\u20B9"}
                      {quote.walletApplied.toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div
                    data-testid="checkout-amount-due-row"
                    className="flex justify-between pt-2 border-t border-dashed text-base font-bold"
                  >
                    <span>Amount Due</span>
                    <span data-testid="checkout-amount-due">
                      {"\u20B9"}
                      {(quote.amountDue ?? quote.totalAmount).toLocaleString(
                        "en-IN",
                      )}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex justify-between">
            <button
              onClick={() => {
                setStep(1);
                setError("");
              }}
              className="flex items-center gap-2 text-sm text-brand-blue hover:underline"
            >
              <ArrowLeft className="h-4 w-4" /> Back to Addresses
            </button>
            <button
              data-testid="place-order"
              onClick={handlePlaceOrder}
              disabled={paying}
              className="flex items-center gap-2 px-6 py-3 bg-brand-orange text-white text-sm font-bold rounded-xl hover:bg-orange-600 transition-colors disabled:opacity-50"
            >
              {quote?.amountDue === 0 && quote?.walletApplied > 0 ? (
                <>
                  <Wallet className="h-4 w-4" />
                  {paying ? "Processing..." : "Pay with Wallet"}
                </>
              ) : (
                <>
                  <CreditCard className="h-4 w-4" />
                  {paying ? "Processing..." : "Place Order & Pay"}
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function AddressList({ addresses, selectedId, onSelect, testPrefix }) {
  if (addresses.length === 0) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {addresses.map((addr) => (
        <button
          key={addr.id}
          data-testid={`${testPrefix}-address-${addr.id}`}
          onClick={() => onSelect(addr.id)}
          className={`text-left p-4 rounded-xl border-2 transition-all ${
            selectedId === addr.id
              ? "border-brand-blue bg-blue-50"
              : "border-gray-200 hover:border-gray-300"
          }`}
        >
          <div className="flex items-center gap-2 mb-2">
            <MapPin className="h-4 w-4 text-brand-blue" />
            <span className="font-semibold text-sm text-gray-900">
              {addr.label}
            </span>
            {addr.isDefault && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-700 text-xs font-medium rounded-full">
                <Star className="h-3 w-3" /> Default
              </span>
            )}
          </div>
          {addr.companyName && (
            <p className="text-xs text-gray-500">{addr.companyName}</p>
          )}
          <p className="text-sm text-gray-600">{addr.line1}</p>
          {addr.line2 && <p className="text-sm text-gray-600">{addr.line2}</p>}
          <p className="text-sm text-gray-600">
            {addr.city}, {addr.state} {addr.pincode}
          </p>
          {addr.gstin && (
            <p className="text-xs text-gray-500 mt-1">GSTIN: {addr.gstin}</p>
          )}
        </button>
      ))}
    </div>
  );
}

function AddressSummary({ addr }) {
  return (
    <div className="flex items-start gap-2">
      <MapPin className="h-4 w-4 text-brand-blue mt-0.5" />
      <div className="text-sm text-gray-600">
        <p className="font-medium text-gray-900">{addr.label}</p>
        {addr.companyName && <p>{addr.companyName}</p>}
        <p>{addr.line1}</p>
        {addr.line2 && <p>{addr.line2}</p>}
        <p>
          {addr.city}, {addr.state} {addr.pincode}
        </p>
        {addr.gstin && (
          <p className="text-xs text-gray-500 mt-0.5">GSTIN: {addr.gstin}</p>
        )}
      </div>
    </div>
  );
}

function NewAddressForm({
  data,
  onChange,
  onSubmit,
  onCancel,
  saving,
  testPrefix,
  showB2BFields,
}) {
  const update = (field, value) =>
    onChange((prev) => ({ ...prev, [field]: value }));
  return (
    <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 mt-3">
      <h3 className="font-semibold text-gray-900 mb-3 text-sm">New Address</h3>
      <form
        onSubmit={onSubmit}
        className="space-y-3"
        data-testid={`${testPrefix}-new-address-form`}
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Label
            </label>
            <select
              value={data.label}
              onChange={(e) => update("label", e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
            >
              <option value="Home">Home</option>
              <option value="Office">Office</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={data.isDefault}
                onChange={(e) => update("isDefault", e.target.checked)}
                className="rounded border-gray-300"
              />
              Set as default
            </label>
          </div>
        </div>
        {showB2BFields && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Company Name
              </label>
              <input
                type="text"
                data-testid={`${testPrefix}-company-name`}
                value={data.companyName}
                onChange={(e) => update("companyName", e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                GSTIN
              </label>
              <input
                type="text"
                data-testid={`${testPrefix}-gstin`}
                value={data.gstin}
                onChange={(e) => update("gstin", e.target.value.toUpperCase())}
                placeholder="Optional — 15 char GST number"
                maxLength={15}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
              />
            </div>
          </div>
        )}
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">
            Address Line 1 *
          </label>
          <input
            type="text"
            data-testid={`${testPrefix}-line1`}
            value={data.line1}
            onChange={(e) => update("line1", e.target.value)}
            placeholder="Street address"
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">
            Address Line 2
          </label>
          <input
            type="text"
            data-testid={`${testPrefix}-line2`}
            value={data.line2}
            onChange={(e) => update("line2", e.target.value)}
            placeholder="Apartment, landmark (optional)"
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
          />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              City *
            </label>
            <input
              type="text"
              data-testid={`${testPrefix}-city`}
              value={data.city}
              onChange={(e) => update("city", e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              State *
            </label>
            <input
              type="text"
              data-testid={`${testPrefix}-state`}
              value={data.state}
              onChange={(e) => update("state", e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Pincode *
            </label>
            <input
              type="text"
              data-testid={`${testPrefix}-pincode`}
              value={data.pincode}
              onChange={(e) => update("pincode", e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
            />
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="submit"
            data-testid={`${testPrefix}-save-address`}
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50"
          >
            <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save"}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex items-center gap-2 px-4 py-2 text-gray-600 text-sm font-medium hover:bg-gray-100 rounded-lg"
          >
            <X className="h-4 w-4" /> Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── Guest checkout (no account) ──────────────────────────────────────────
function GuestCheckoutView({
  items,
  itemCount,
  subtotal,
  guestMode,
  setGuestMode,
  guestName,
  setGuestName,
  guestEmail,
  setGuestEmail,
  guestPhone,
  setGuestPhone,
  gstin,
  setGstin,
  notes,
  setNotes,
  guestSameAsShipping,
  setGuestSameAsShipping,
  guestShipping,
  setGuestShipping,
  guestBilling,
  setGuestBilling,
  quote,
  loadingQuote,
  paying,
  error,
  onSubmit,
}) {
  const updateShip = (field, value) =>
    setGuestShipping((prev) => ({ ...prev, [field]: value }));
  const updateBill = (field, value) =>
    setGuestBilling((prev) => ({ ...prev, [field]: value }));

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Mode chooser */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <button
          type="button"
          data-testid="guest-mode-toggle"
          onClick={() => setGuestMode(true)}
          className={`text-left p-4 rounded-xl border-2 transition-all ${
            guestMode
              ? "border-brand-blue bg-blue-50"
              : "border-gray-200 hover:border-gray-300"
          }`}
        >
          <div className="flex items-center gap-2 mb-1">
            <UserPlus className="h-4 w-4 text-brand-blue" />
            <span className="font-semibold text-gray-900">
              Continue as Guest
            </span>
          </div>
          <p className="text-sm text-gray-600">
            Quick checkout — no account needed.
          </p>
        </button>
        <Link
          to={`/login?next=${encodeURIComponent("/checkout")}`}
          data-testid="checkout-login-link"
          className="text-left p-4 rounded-xl border-2 border-gray-200 hover:border-gray-300 transition-all"
        >
          <div className="flex items-center gap-2 mb-1">
            <LogIn className="h-4 w-4 text-brand-blue" />
            <span className="font-semibold text-gray-900">
              Sign in or Sign up
            </span>
          </div>
          <p className="text-sm text-gray-600">
            Save your address, track orders, faster reorders.
          </p>
        </Link>
      </div>

      {error && (
        <div
          data-testid="checkout-error"
          className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-6"
        >
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {!guestMode ? (
        <div className="bg-white rounded-xl border border-gray-200 p-6 text-center">
          <p className="text-sm text-gray-600">
            Pick an option above to continue.
          </p>
        </div>
      ) : (
        <form
          data-testid="guest-checkout-form"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          className="space-y-6"
        >
          {/* Cart summary */}
          <section>
            <h2 className="text-lg font-bold text-gray-900 mb-3">
              Your Cart ({itemCount})
            </h2>
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="divide-y divide-gray-50">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between px-5 py-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {item.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        {item.quantity} × {"\u20B9"}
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
            </div>
          </section>

          {/* Contact */}
          <section>
            <h2 className="text-lg font-bold text-gray-900 mb-1">
              Contact Information
            </h2>
            <p className="text-sm text-gray-500 mb-3">
              We&apos;ll email your invoice and tracking link here.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">
                  Full name *
                </label>
                <input
                  type="text"
                  data-testid="guest-name"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">
                  Email *
                </label>
                <input
                  type="email"
                  data-testid="guest-email"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">
                  Phone *
                </label>
                <input
                  type="tel"
                  data-testid="guest-phone"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
                />
              </div>
            </div>
          </section>

          {/* Shipping address */}
          <section>
            <h2 className="text-lg font-bold text-gray-900 mb-3">
              Shipping Address
            </h2>
            <GuestAddressFields
              data={guestShipping}
              onChange={updateShip}
              testPrefix="guest-shipping"
            />
          </section>

          {/* Same-as toggle */}
          <label
            data-testid="guest-same-as-shipping"
            className="inline-flex items-center gap-2 text-sm font-medium text-gray-700 cursor-pointer"
          >
            <input
              type="checkbox"
              checked={guestSameAsShipping}
              onChange={(e) => setGuestSameAsShipping(e.target.checked)}
              className="rounded border-gray-300 h-4 w-4"
            />
            Billing address is the same as shipping
          </label>

          {/* Billing address */}
          {!guestSameAsShipping && (
            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-3">
                Billing Address
              </h2>
              <GuestAddressFields
                data={guestBilling}
                onChange={updateBill}
                testPrefix="guest-billing"
                showB2BFields
              />
            </section>
          )}

          {/* GSTIN + Notes */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                GSTIN (optional, for B2B invoice)
              </label>
              <input
                type="text"
                data-testid="guest-gstin"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                placeholder="15-character GST number"
                maxLength={15}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Order notes (optional)
              </label>
              <input
                type="text"
                data-testid="guest-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
              />
            </div>
          </section>

          {/* Totals */}
          <section
            data-testid="guest-totals"
            className="bg-white rounded-xl border border-gray-200 px-5 py-4"
          >
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">Subtotal</span>
                <span className="font-medium">
                  {"\u20B9"}
                  {(quote?.subtotal ?? subtotal).toLocaleString("en-IN")}
                </span>
              </div>
              {quote?.shippingAmount > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-600">Shipping</span>
                  <span className="font-medium">
                    {"\u20B9"}
                    {quote.shippingAmount.toLocaleString("en-IN")}
                  </span>
                </div>
              )}
              {quote?.totalIgst > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-600">
                    IGST
                    {quote.items?.[0]?.gstRate
                      ? ` (${quote.items[0].gstRate}%)`
                      : ""}
                  </span>
                  <span className="font-medium">
                    {"\u20B9"}
                    {quote.totalIgst.toLocaleString("en-IN")}
                  </span>
                </div>
              )}
              {(quote?.totalCgst > 0 || quote?.totalSgst > 0) && (
                <>
                  <div className="flex justify-between">
                    <span className="text-gray-600">CGST</span>
                    <span className="font-medium">
                      {"\u20B9"}
                      {quote?.totalCgst?.toLocaleString("en-IN") || "0"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">SGST</span>
                    <span className="font-medium">
                      {"\u20B9"}
                      {quote?.totalSgst?.toLocaleString("en-IN") || "0"}
                    </span>
                  </div>
                </>
              )}
              {quote?.shippingTax > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-600">Shipping GST</span>
                  <span className="font-medium">
                    {"\u20B9"}
                    {quote.shippingTax.toLocaleString("en-IN")}
                  </span>
                </div>
              )}
              <div className="border-t pt-2 flex justify-between font-bold">
                <span>Total</span>
                <span data-testid="guest-grand-total" className="text-xl">
                  {"\u20B9"}
                  {(quote?.totalAmount ?? subtotal).toLocaleString("en-IN")}
                </span>
              </div>
              {loadingQuote && (
                <p className="text-xs text-gray-400 pt-1">
                  Recalculating taxes…
                </p>
              )}
            </div>
          </section>

          <div className="flex justify-between items-center">
            <Link
              to="/cart"
              className="flex items-center gap-2 text-sm text-brand-blue hover:underline"
            >
              <ArrowLeft className="h-4 w-4" /> Back to Cart
            </Link>
            <button
              type="submit"
              data-testid="guest-place-order"
              disabled={paying}
              className="flex items-center gap-2 px-6 py-3 bg-brand-orange text-white text-sm font-bold rounded-xl hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CreditCard className="h-4 w-4" />
              {paying ? "Processing..." : "Place Order & Pay"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function GuestAddressFields({ data, onChange, testPrefix, showB2BFields }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">
          Address Line 1 *
        </label>
        <input
          type="text"
          data-testid={`${testPrefix}-line1`}
          value={data.line1}
          onChange={(e) => onChange("line1", e.target.value)}
          placeholder="Street address"
          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">
          Address Line 2
        </label>
        <input
          type="text"
          data-testid={`${testPrefix}-line2`}
          value={data.line2}
          onChange={(e) => onChange("line2", e.target.value)}
          placeholder="Apartment, landmark (optional)"
          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">
            City *
          </label>
          <input
            type="text"
            data-testid={`${testPrefix}-city`}
            value={data.city}
            onChange={(e) => onChange("city", e.target.value)}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">
            State *
          </label>
          <input
            type="text"
            data-testid={`${testPrefix}-state`}
            value={data.state}
            onChange={(e) => onChange("state", e.target.value)}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">
            Pincode *
          </label>
          <input
            type="text"
            data-testid={`${testPrefix}-pincode`}
            value={data.pincode}
            onChange={(e) => onChange("pincode", e.target.value)}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
          />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">
            Country
          </label>
          <input
            type="text"
            data-testid={`${testPrefix}-country`}
            value={data.country}
            onChange={(e) => onChange("country", e.target.value)}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">
            Recipient name
          </label>
          <input
            type="text"
            data-testid={`${testPrefix}-name`}
            value={data.name}
            onChange={(e) => onChange("name", e.target.value)}
            placeholder="Defaults to contact name"
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
          />
        </div>
      </div>
      {showB2BFields && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Company Name
            </label>
            <input
              type="text"
              data-testid={`${testPrefix}-company-name`}
              value={data.companyName || ""}
              onChange={(e) => onChange("companyName", e.target.value)}
              placeholder="Optional"
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Billing GSTIN
            </label>
            <input
              type="text"
              data-testid={`${testPrefix}-gstin`}
              value={data.gstin || ""}
              onChange={(e) => onChange("gstin", e.target.value.toUpperCase())}
              placeholder="Optional"
              maxLength={15}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
            />
          </div>
        </div>
      )}
    </div>
  );
}
