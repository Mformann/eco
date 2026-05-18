import { useState, useEffect, useCallback } from 'react';
import { Award, Plus, Minus, ChevronLeft, ChevronRight } from 'lucide-react';
import { getAdminLoyaltyAccounts, getAdminLoyaltyAccount, adjustLoyalty } from '../../api/loyalty.js';
import usePageTitle from '../../hooks/usePageTitle';
import Modal from '../../components/ui/Modal';

const REASON_LABELS = {
  order_paid:        'Order earn',
  admin_adjust:      'Manual adjust',
  convert_to_wallet: 'Converted → wallet',
  return_reversal:   'Return reversal',
  expiry:            'Expired',
};

export default function LoyaltyModule() {
  usePageTitle('Loyalty');
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [nonzeroOnly, setNonzeroOnly] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [selectedLoading, setSelectedLoading] = useState(false);
  const [adjustModal, setAdjustModal] = useState(null);
  const [adjustForm, setAdjustForm] = useState({ points: '', note: '' });
  const [busy, setBusy] = useState(false);

  const fetchData = useCallback((p, nz) => {
    setLoading(true);
    getAdminLoyaltyAccounts({ page: p, nonzero: nz })
      .then(setData)
      .catch(err => setError(err.response?.data?.error || 'Failed to load accounts'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchData(page, nonzeroOnly); }, [page, nonzeroOnly, fetchData]);

  async function openAccount(userId) {
    setSelectedLoading(true);
    try {
      const a = await getAdminLoyaltyAccount(userId);
      setSelected(a);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load account');
    } finally {
      setSelectedLoading(false);
    }
  }

  async function handleAdjust() {
    if (!adjustModal) return;
    const points = parseInt(adjustForm.points, 10);
    if (!Number.isInteger(points) || points === 0) {
      setError('Points must be a non-zero integer');
      return;
    }
    setBusy(true);
    try {
      await adjustLoyalty(adjustModal.user.id, points, adjustForm.note);
      const refreshed = await getAdminLoyaltyAccount(adjustModal.user.id);
      setSelected(refreshed);
      setAdjustModal(null);
      setAdjustForm({ points: '', note: '' });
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
          <h1 className="text-2xl font-bold text-gray-900">Loyalty Accounts</h1>
          <p className="text-gray-500 text-sm mt-1">Customer point balances and lifetime earnings</p>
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
            ) : data?.accounts?.length === 0 ? (
              <div className="p-8 text-center text-gray-400 text-sm">No accounts match</div>
            ) : data?.accounts?.map(a => (
              <button
                key={a.id}
                onClick={() => openAccount(a.user.id)}
                className={`w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors flex items-center justify-between ${
                  selected?.user?.id === a.user.id ? 'bg-purple-50/50' : ''
                }`}
              >
                <div>
                  <p className="font-medium text-gray-900 text-sm">{a.user.name}</p>
                  <p className="text-xs text-gray-400">{a.user.email}</p>
                </div>
                <div className="text-right">
                  <p className={`text-sm font-bold ${a.balance > 0 ? 'text-purple-600' : 'text-gray-400'}`}>
                    {a.balance.toLocaleString('en-IN')} pts
                  </p>
                  <p className="text-[10px] text-gray-400">lifetime {a.lifetime.toLocaleString('en-IN')}</p>
                </div>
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
            <div className="p-12 flex justify-center"><div className="animate-spin h-6 w-6 border-2 border-purple-600 border-t-transparent rounded-full" /></div>
          ) : !selected ? (
            <div className="p-12 text-center text-gray-400">
              <Award className="h-10 w-10 mx-auto mb-3 opacity-40" />
              <p className="text-sm">Select a customer to view points ledger</p>
            </div>
          ) : (
            <div className="p-5">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <p className="font-semibold text-gray-900">{selected.user.name}</p>
                  <p className="text-xs text-gray-400">{selected.user.email}</p>
                  <p className="text-2xl font-bold text-purple-600 mt-2">{selected.balance.toLocaleString('en-IN')} pts</p>
                  <p className="text-[11px] text-gray-400">lifetime {selected.lifetime.toLocaleString('en-IN')}</p>
                </div>
                <button
                  onClick={() => { setAdjustModal(selected); setAdjustForm({ points: '', note: '' }); }}
                  className="flex items-center gap-1 px-3 py-1.5 bg-purple-600 text-white text-xs font-semibold rounded-lg hover:bg-purple-700"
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
                    <p className={`font-bold whitespace-nowrap ${e.type === 'earn' || (e.type === 'adjust' && e.reason === 'admin_adjust') ? 'text-green-600' : 'text-orange-600'}`}>
                      {e.type === 'earn' ? '+' : '−'}{e.points.toLocaleString('en-IN')}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {adjustModal && (
        <Modal isOpen={true} title="Adjust Loyalty Points" onClose={() => setAdjustModal(null)}>
          <div className="space-y-4">
            <p className="text-sm text-gray-700">
              Adjusting points for <span className="font-semibold">{adjustModal.user?.name}</span>
              <span className="text-gray-400"> (current {adjustModal.balance} pts)</span>
            </p>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Points</label>
              <div className="flex gap-2">
                <button onClick={() => setAdjustForm(p => ({ ...p, points: Math.abs(parseInt(p.points, 10) || 0).toString() }))} className="p-2 border border-gray-200 rounded-lg" title="Award">
                  <Plus className="h-4 w-4 text-green-600" />
                </button>
                <button onClick={() => setAdjustForm(p => ({ ...p, points: (-Math.abs(parseInt(p.points, 10) || 0)).toString() }))} className="p-2 border border-gray-200 rounded-lg" title="Revoke">
                  <Minus className="h-4 w-4 text-orange-600" />
                </button>
                <input
                  type="number"
                  step={1}
                  value={adjustForm.points}
                  onChange={e => setAdjustForm(p => ({ ...p, points: e.target.value }))}
                  placeholder="e.g. 500 or -100"
                  className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm"
                />
              </div>
              <p className="text-[11px] text-gray-400 mt-1">Positive to award, negative to revoke. Integers only.</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Note</label>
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
                className="px-4 py-2 bg-purple-600 text-white text-sm font-semibold rounded-lg hover:bg-purple-700 disabled:opacity-50"
              >
                {busy ? 'Saving…' : 'Apply'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
