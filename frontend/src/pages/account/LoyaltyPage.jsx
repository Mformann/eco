import { useState, useEffect, useCallback } from 'react';
import { Award, ArrowRight, RefreshCw } from 'lucide-react';
import { getLoyalty, convertPoints } from '../../api/loyalty.js';
import { useWallet } from '../../context/WalletContext';
import usePageTitle from '../../hooks/usePageTitle';

const REASON_LABELS = {
  order_paid:        'Earned from order',
  admin_adjust:      'Admin adjustment',
  convert_to_wallet: 'Converted to wallet',
  return_reversal:   'Return — points reversed',
  expiry:            'Points expired',
};

export default function LoyaltyPage() {
  usePageTitle('Loyalty Points');
  const { refresh: refreshWallet } = useWallet();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [convertAmount, setConvertAmount] = useState(0);
  const [converting, setConverting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const fetchData = useCallback(() => {
    setLoading(true);
    getLoyalty()
      .then(d => {
        setData(d);
        // Default convert amount to max possible multiple of redeem rate
        const rate = Math.max(1, Math.floor(d.settings?.redeemRate || 10));
        const max = Math.floor((d.balance || 0) / rate) * rate;
        setConvertAmount(max >= (d.settings?.minRedeem || 100) ? max : 0);
      })
      .catch(err => setError(err.response?.data?.error || 'Failed to load loyalty account'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  async function handleConvert() {
    setError('');
    setSuccessMsg('');
    setConverting(true);
    try {
      const result = await convertPoints(convertAmount);
      setSuccessMsg(`Converted ${result.pointsRedeemed} points to \u20B9${result.rupeesCredited} in your wallet.`);
      await Promise.all([fetchData(), refreshWallet()]);
    } catch (err) {
      setError(err.response?.data?.error || 'Conversion failed');
    } finally {
      setConverting(false);
    }
  }

  if (loading) {
    return <div className="flex justify-center py-20"><div className="animate-spin h-6 w-6 border-2 border-brand-blue border-t-transparent rounded-full" /></div>;
  }

  const settings = data?.settings || {};
  const enabled = !!settings.enabled;
  const rate = Math.max(1, Math.floor(settings.redeemRate || 10));
  const minRedeem = settings.minRedeem || 100;
  const rupeesForAmount = Math.floor((convertAmount || 0) / rate);
  const canConvert = enabled && convertAmount >= minRedeem && convertAmount % rate === 0 && (data?.balance || 0) >= convertAmount;

  return (
    <div className="max-w-3xl">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Loyalty Points</h1>
          <p className="text-gray-500 text-sm mt-1">Earn points on paid orders and convert them to wallet credit.</p>
        </div>
        <button onClick={fetchData} className="p-1.5 text-gray-400 hover:text-gray-600" aria-label="Refresh">
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {!enabled && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-amber-800">The loyalty program is currently disabled. Check back soon.</p>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}
      {successMsg && (
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-green-700">{successMsg}</p>
        </div>
      )}

      {/* Balance card — uses theme CSS vars so admin-configured brand colours show through. */}
      <div
        className="text-white rounded-2xl p-6 mb-6 shadow-lg"
        style={{
          background:
            'linear-gradient(135deg, rgb(var(--theme-primary-rgb, 30, 58, 138)), rgb(var(--theme-accent-rgb, 249, 115, 22)))',
        }}
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wide opacity-80 mb-1">Available Points</p>
            <p data-testid="loyalty-balance" className="text-4xl font-bold">{data?.balance?.toLocaleString('en-IN') ?? 0}</p>
            <p data-testid="loyalty-lifetime" className="text-xs opacity-70 mt-1">Lifetime earned: {data?.lifetime?.toLocaleString('en-IN') ?? 0}</p>
          </div>
          <Award className="h-12 w-12 opacity-60" />
        </div>
      </div>

      {/* Conversion card */}
      {enabled && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 mb-6">
          <h3 className="font-semibold text-gray-900 mb-3">Convert points to wallet</h3>
          <p className="text-xs text-gray-500 mb-4">
            Rate: <span className="font-medium text-gray-700">{rate} points = \u20B91</span> &middot;
            Minimum: <span className="font-medium text-gray-700">{minRedeem} points</span> &middot;
            Earn rate: <span className="font-medium text-gray-700">{settings.pointsPerRupee} pt per \u20B91 spent</span>
          </p>

          <div className="grid grid-cols-[1fr_auto_auto] gap-3 items-end">
            <div>
              <label className="block text-xs text-gray-500 mb-1">Points to convert</label>
              <input
                type="number"
                min={0}
                max={data?.balance || 0}
                step={rate}
                value={convertAmount}
                onChange={e => setConvertAmount(Math.max(0, parseInt(e.target.value, 10) || 0))}
                data-testid="loyalty-convert-amount"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
              />
            </div>
            <div className="flex items-end pb-2">
              <ArrowRight className="h-5 w-5 text-gray-400" />
            </div>
            <div className="pb-2">
              <p className="text-xs text-gray-500">You get</p>
              <p data-testid="loyalty-convert-rupees-preview" className="text-lg font-bold text-brand-blue">\u20B9{rupeesForAmount.toLocaleString('en-IN')}</p>
            </div>
          </div>

          <button
            onClick={handleConvert}
            disabled={!canConvert || converting}
            data-testid="loyalty-convert-submit"
            className="mt-4 w-full px-4 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {converting ? 'Converting…' : 'Convert to wallet credit'}
          </button>

          {!canConvert && convertAmount > 0 && (
            <p className="text-[11px] text-gray-400 mt-2">
              {convertAmount < minRedeem && `Minimum ${minRedeem} points required to convert.`}
              {convertAmount >= minRedeem && convertAmount % rate !== 0 && `Convert in multiples of ${rate}.`}
              {(data?.balance || 0) < convertAmount && 'Insufficient balance.'}
            </p>
          )}
        </div>
      )}

      {/* Ledger */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100">
          <h3 className="font-semibold text-gray-900">Points history</h3>
        </div>
        {data?.entries?.length === 0 ? (
          <div className="px-5 py-10 text-center text-gray-400 text-sm">No points activity yet.</div>
        ) : (
          <div className="divide-y divide-gray-50">
            {data?.entries?.map(e => (
              <div key={e.id} className="px-5 py-3 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-900">{REASON_LABELS[e.reason] || e.reason}</p>
                  <p className="text-xs text-gray-400">
                    {new Date(e.createdAt).toLocaleString()}
                    {e.orderId && <span className="text-gray-300"> · Order <span className="font-mono">{e.orderId.slice(-10)}</span></span>}
                  </p>
                  {e.note && <p className="text-xs text-gray-500 mt-0.5">{e.note}</p>}
                </div>
                <p className={`text-sm font-bold whitespace-nowrap ${e.type === 'earn' || (e.type === 'adjust' && e.reason === 'admin_adjust') ? 'text-green-600' : 'text-orange-600'}`}>
                  {e.type === 'earn' ? '+' : '−'}{e.points.toLocaleString('en-IN')} pts
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
