import { useState, useEffect, useCallback } from 'react';
import { Wallet, Plus, Minus, ChevronLeft, ChevronRight } from 'lucide-react';
import { getAdminWallets, getAdminWalletForUser, adjustUserWallet } from '../../api/wallet.js';
import usePageTitle from '../../hooks/usePageTitle';
import Modal from '../../components/ui/Modal';

const REASON_LABELS = {
  return_refund:       'Return refund',
  admin_adjust:        'Manual adjustment',
  checkout_redeem:     'Checkout',
  checkout_reverse:    'Checkout reversal',
  cancellation_refund: 'Cancellation',
  points_conversion:   'Points conversion',
};

export default function WalletModule() {
  usePageTitle('Wallets');
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [nonzeroOnly, setNonzeroOnly] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [selectedLoading, setSelectedLoading] = useState(false);
  const [adjustForm, setAdjustForm] = useState({ amount: '', note: '' });
  const [adjustModal, setAdjustModal] = useState(null);
  const [busy, setBusy] = useState(false);

  const fetchData = useCallback((p, nz) => {
    setLoading(true);
    getAdminWallets({ page: p, nonzero: nz })
      .then(setData)
      .catch(err => setError(err.response?.data?.error || 'Failed to load wallets'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchData(page, nonzeroOnly); }, [page, nonzeroOnly, fetchData]);

  async function openWallet(userId) {
    setSelectedLoading(true);
    try {
      const w = await getAdminWalletForUser(userId);
      setSelected(w);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load wallet');
    } finally {
      setSelectedLoading(false);
    }
  }

  async function handleAdjust() {
    if (!adjustModal) return;
    const amount = Number(adjustForm.amount);
    if (!Number.isFinite(amount) || amount === 0) {
      setError('Amount must be non-zero');
      return;
    }
    setBusy(true);
    try {
      await adjustUserWallet(adjustModal.user.id, amount, adjustForm.note);
      const refreshed = await getAdminWalletForUser(adjustModal.user.id);
      setSelected(refreshed);
      setAdjustModal(null);
      setAdjustForm({ amount: '', note: '' });
      fetchData(page, nonzeroOnly);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to adjust');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-6 flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Wallets</h1>
          <p className="text-gray-500 text-sm mt-1">Customer store credit balances</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input type="checkbox" checked={nonzeroOnly} onChange={e => { setNonzeroOnly(e.target.checked); setPage(1); }} className="h-4 w-4" />
          Only non-zero balances
        </label>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4 flex items-center justify-between">
          <p className="text-sm text-red-600">{error}</p>
          <button onClick={() => setError('')} className="text-red-400 hover:text-red-600 text-xs font-medium">Dismiss</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.2fr] gap-4">
        {/* List */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="max-h-[70vh] overflow-y-auto divide-y divide-gray-50">
            {loading ? (
              <div className="p-8 text-center text-gray-400 text-sm">Loading…</div>
            ) : data?.wallets?.length === 0 ? (
              <div className="p-8 text-center text-gray-400 text-sm">No wallets match</div>
            ) : data?.wallets?.map(w => (
              <button
                key={w.id}
                onClick={() => openWallet(w.user.id)}
                className={`w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors flex items-center justify-between ${
                  selected?.user?.id === w.user.id ? 'bg-blue-50/50' : ''
                }`}
              >
                <div>
                  <p className="font-medium text-gray-900 text-sm">{w.user.name}</p>
                  <p className="text-xs text-gray-400">{w.user.email}</p>
                </div>
                <p className={`text-sm font-bold ${w.balance > 0 ? 'text-green-600' : 'text-gray-400'}`}>
                  \u20B9{Number(w.balance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </p>
              </button>
            ))}
          </div>
          {data && data.pages > 1 && (
            <div className="flex items-center justify-between px-3 py-2 border-t border-gray-100 bg-gray-50">
              <span className="text-xs text-gray-500">Page {data.page} of {data.pages}</span>
              <div className="flex gap-1">
                <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="p-1.5 rounded border border-gray-200 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
                <button onClick={() => setPage(p => Math.min(data.pages, p + 1))} disabled={page === data.pages} className="p-1.5 rounded border border-gray-200 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
              </div>
            </div>
          )}
        </div>

        {/* Detail */}
        <div className="bg-white rounded-xl border border-gray-200">
          {selectedLoading ? (
            <div className="p-12 flex justify-center">
              <div className="animate-spin h-6 w-6 border-2 border-brand-blue border-t-transparent rounded-full" />
            </div>
          ) : !selected ? (
            <div className="p-12 text-center text-gray-400">
              <Wallet className="h-10 w-10 mx-auto mb-3 opacity-40" />
              <p className="text-sm">Select a customer to view wallet ledger</p>
            </div>
          ) : (
            <div className="p-5">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <p className="font-semibold text-gray-900">{selected.user.name}</p>
                  <p className="text-xs text-gray-400">{selected.user.email}</p>
                  <p className="text-2xl font-bold text-brand-blue mt-2">\u20B9{Number(selected.balance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                </div>
                <button
                  onClick={() => { setAdjustModal(selected); setAdjustForm({ amount: '', note: '' }); }}
                  className="flex items-center gap-1 px-3 py-1.5 bg-brand-blue text-white text-xs font-semibold rounded-lg hover:bg-blue-800"
                >
                  <Plus className="h-3 w-3" /> Adjust
                </button>
              </div>

              <h4 className="text-xs uppercase tracking-wide text-gray-400 mb-2">Ledger</h4>
              <div className="border border-gray-100 rounded-lg divide-y divide-gray-50 max-h-[50vh] overflow-y-auto">
                {selected.entries?.length === 0 ? (
                  <div className="p-6 text-center text-gray-400 text-xs">No transactions</div>
                ) : selected.entries?.map(e => (
                  <div key={e.id} className="px-3 py-2 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-gray-700">{REASON_LABELS[e.reason] || e.reason}</p>
                      <p className="text-gray-400">{new Date(e.createdAt).toLocaleString()}</p>
                      {e.note && <p className="text-gray-500 truncate">{e.note}</p>}
                    </div>
                    <p className={`font-bold whitespace-nowrap ${e.type === 'credit' ? 'text-green-600' : 'text-orange-600'}`}>
                      {e.type === 'credit' ? '+' : '−'}\u20B9{Number(e.amount).toLocaleString('en-IN')}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {adjustModal && (
        <Modal isOpen={true} title="Adjust Wallet Balance" onClose={() => setAdjustModal(null)}>
          <div className="space-y-4">
            <p className="text-sm text-gray-700">
              Adjusting wallet for <span className="font-semibold">{adjustModal.user?.name}</span>
              <span className="text-gray-400"> (current balance \u20B9{Number(adjustModal.balance).toFixed(2)})</span>
            </p>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Amount</label>
              <div className="flex gap-2">
                <button onClick={() => setAdjustForm(p => ({ ...p, amount: Math.abs(parseFloat(p.amount) || 0).toString() }))} className="p-2 border border-gray-200 rounded-lg" title="Credit">
                  <Plus className="h-4 w-4 text-green-600" />
                </button>
                <button onClick={() => setAdjustForm(p => ({ ...p, amount: (-Math.abs(parseFloat(p.amount) || 0)).toString() }))} className="p-2 border border-gray-200 rounded-lg" title="Debit">
                  <Minus className="h-4 w-4 text-orange-600" />
                </button>
                <input
                  type="number"
                  step={0.01}
                  value={adjustForm.amount}
                  onChange={e => setAdjustForm(p => ({ ...p, amount: e.target.value }))}
                  placeholder="e.g. 100 or -50"
                  className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm"
                />
              </div>
              <p className="text-[11px] text-gray-400 mt-1">Positive to credit, negative to debit.</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Note *</label>
              <textarea
                rows={2}
                value={adjustForm.note}
                onChange={e => setAdjustForm(p => ({ ...p, note: e.target.value }))}
                placeholder="Reason for adjustment (shown in ledger)"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setAdjustModal(null)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancel</button>
              <button
                onClick={handleAdjust}
                disabled={busy}
                className="px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50"
              >
                {busy ? 'Saving…' : 'Apply adjustment'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
