import { useEffect } from 'react';
import { Wallet, ArrowDownCircle, ArrowUpCircle, RefreshCw } from 'lucide-react';
import { useWallet } from '../../context/WalletContext';
import usePageTitle from '../../hooks/usePageTitle';

const REASON_LABELS = {
  return_refund:        'Refund from return',
  admin_adjust:         'Admin adjustment',
  checkout_redeem:      'Applied at checkout',
  checkout_reverse:     'Checkout cancelled (refund)',
  cancellation_refund:  'Order cancelled (refund)',
  points_conversion:    'Converted from loyalty points',
};

function formatCurrency(amount, currency = 'INR') {
  const sym = currency === 'INR' ? '\u20B9' : '$';
  return `${sym}${Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function WalletPage() {
  usePageTitle('Wallet');
  const { balance, entries, currency, loading, refresh } = useWallet();

  useEffect(() => { refresh(); /* fetch on mount */ }, [refresh]);

  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Wallet</h1>
        <p className="text-gray-500 text-sm mt-1">Store credit applied at checkout or returned from orders.</p>
      </div>

      {/* Balance card */}
      <div className="bg-gradient-to-br from-brand-blue to-blue-800 text-white rounded-2xl p-6 mb-6 flex items-center justify-between shadow-lg">
        <div>
          <p className="text-xs uppercase tracking-wide opacity-80 mb-1">Current Balance</p>
          <p data-testid="wallet-balance" className="text-4xl font-bold">{formatCurrency(balance, currency)}</p>
          <p className="text-xs opacity-70 mt-1">Use at checkout to reduce your payable amount</p>
        </div>
        <Wallet className="h-12 w-12 opacity-60" />
      </div>

      {/* Ledger */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-semibold text-gray-900">Transaction history</h3>
          <button
            onClick={refresh}
            disabled={loading}
            className="p-1.5 text-gray-400 hover:text-gray-600 disabled:opacity-40"
            aria-label="Refresh"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {entries.length === 0 ? (
          <div className="px-5 py-12 text-center text-gray-400 text-sm">
            {loading ? 'Loading…' : 'No transactions yet.'}
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {entries.map(e => (
              <div key={e.id} className="px-5 py-3 flex items-center gap-3">
                {e.type === 'credit' ? (
                  <ArrowDownCircle className="h-8 w-8 text-green-500 flex-shrink-0" />
                ) : (
                  <ArrowUpCircle className="h-8 w-8 text-orange-500 flex-shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900">
                    {REASON_LABELS[e.reason] || e.reason}
                  </p>
                  <p className="text-xs text-gray-400">
                    {new Date(e.createdAt).toLocaleString()}
                    {e.orderId && (
                      <span className="text-gray-300"> · Order <span className="font-mono">{e.orderId.slice(-10)}</span></span>
                    )}
                  </p>
                  {e.note && <p className="text-xs text-gray-500 mt-0.5">{e.note}</p>}
                </div>
                <div className={`text-sm font-bold whitespace-nowrap ${e.type === 'credit' ? 'text-green-600' : 'text-orange-600'}`}>
                  {e.type === 'credit' ? '+' : '−'}{formatCurrency(e.amount, currency)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
