import { formatPrice } from '../lib/currency';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingCart, Trash2, Minus, Plus, PackageOpen } from 'lucide-react';
import { useCart } from '../context/CartContext';
import usePageTitle from '../hooks/usePageTitle';

export default function Cart() {
  usePageTitle('Cart');
  const { items, itemCount, subtotal, loading, updateItem, removeItem, clearCart } = useCart();
  const [stockErrors, setStockErrors] = useState({});

  async function handleUpdateItem(itemId, quantity) {
    try {
      setStockErrors(prev => ({ ...prev, [itemId]: null }));
      await updateItem(itemId, quantity);
    } catch (err) {
      const msg = err.response?.data?.error;
      const available = err.response?.data?.available;
      if (msg) {
        setStockErrors(prev => ({
          ...prev,
          [itemId]: available != null ? `Only ${available} left in stock` : msg,
        }));
      }
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-brand-blue/20 border-t-brand-blue rounded-full animate-spin" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 text-center">
        <PackageOpen className="h-16 w-16 text-gray-300 mb-4" />
        <h2 className="text-2xl font-bold text-gray-800 mb-2">Your cart is empty</h2>
        <p className="text-gray-500 mb-6">Browse our catalog and add products to get started.</p>
        <Link
          to="/"
          className="px-6 py-3 bg-brand-blue text-white font-semibold rounded-xl hover:bg-blue-800 transition-colors"
        >
          Browse Catalog
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <ShoppingCart className="h-6 w-6 text-brand-blue" />
          Your Cart
          <span className="text-base font-normal text-gray-500">({itemCount} {itemCount === 1 ? 'item' : 'items'})</span>
        </h1>
        <button
          onClick={clearCart}
          className="text-sm text-red-500 hover:text-red-700 font-medium transition-colors"
        >
          Clear cart
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mb-6">
        <div className="divide-y divide-gray-100">
          {items.map((item) => (
            <div key={item.id} className="flex items-center gap-4 px-6 py-4 flex-wrap">
              {/* Product name */}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-900 truncate">{item.name}</p>
                <p className="text-sm text-gray-500 mt-0.5">
                  {formatPrice(Number(item.unitPrice))} each
                </p>
                {stockErrors[item.id] && (
                  <p className="text-xs text-red-600 font-medium mt-0.5">{stockErrors[item.id]}</p>
                )}
              </div>

              {/* Quantity controls */}
              <div className={`flex items-center gap-2 border rounded-lg overflow-hidden ${stockErrors[item.id] ? 'border-red-300' : 'border-gray-200'}`}>
                <button
                  onClick={() => handleUpdateItem(item.id, item.quantity - 1)}
                  className="p-2 text-gray-600 hover:bg-gray-50 transition-colors"
                  aria-label="Decrease quantity"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-8 text-center text-sm font-semibold text-gray-800">
                  {item.quantity}
                </span>
                <button
                  onClick={() => handleUpdateItem(item.id, item.quantity + 1)}
                  className="p-2 text-gray-600 hover:bg-gray-50 transition-colors"
                  aria-label="Increase quantity"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Line total */}
              <p className="w-20 text-right font-semibold text-gray-900">
                {formatPrice((item.quantity * item.unitPrice))}
              </p>

              {/* Remove */}
              <button
                onClick={() => removeItem(item.id)}
                className="p-1.5 text-gray-400 hover:text-red-500 transition-colors"
                aria-label="Remove item"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Subtotal + CTA */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white rounded-2xl shadow-sm border border-gray-100 px-6 py-5">
        <div>
          <p className="text-sm text-gray-500">Subtotal</p>
          <p className="text-2xl font-bold text-gray-900">{formatPrice(subtotal)}</p>
          <p className="text-xs text-gray-400 mt-0.5">Shipping and taxes calculated at checkout</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <Link
            to="/"
            className="px-6 py-3 text-sm font-semibold text-brand-blue border border-brand-blue rounded-xl hover:bg-blue-50 transition-colors text-center"
          >
            Continue Shopping
          </Link>
          <Link
            to="/checkout"
            data-testid="cart-proceed-checkout"
            className="px-6 py-3 text-sm font-semibold text-white bg-brand-blue rounded-xl hover:bg-blue-800 transition-colors text-center"
          >
            Proceed to Checkout
          </Link>
        </div>
      </div>
    </div>
  );
}
