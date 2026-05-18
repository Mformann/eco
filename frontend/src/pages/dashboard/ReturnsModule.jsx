import { useState, useEffect, useCallback } from 'react';
import { PackageSearch, Check, X } from 'lucide-react';
import { getReturnRequests, approveReturn, rejectReturn } from '../../api/returns.js';
import usePageTitle from '../../hooks/usePageTitle';
import Modal from '../../components/ui/Modal';

const TABS = [
  { key: 'pending',   label: 'Pending' },
  { key: 'approved',  label: 'Approved' },
  { key: 'received',  label: 'Received' },
  { key: 'completed', label: 'Completed' },
  { key: 'rejected',  label: 'Rejected' },
  { key: 'all',       label: 'All' },
];

const STATUS_BADGES = {
  pending:   'bg-yellow-50 text-yellow-700 border-yellow-200',
  approved:  'bg-blue-50 text-blue-700 border-blue-200',
  received:  'bg-indigo-50 text-indigo-700 border-indigo-200',
  completed: 'bg-green-50 text-green-700 border-green-200',
  rejected:  'bg-gray-100 text-gray-600 border-gray-200',
};

const REASON_LABELS = {
  wrong_item:       'Wrong item',
  damaged:          'Damaged',
  not_as_described: 'Not as described',
  other:            'Other',
};

export default function ReturnsModule() {
  usePageTitle('Returns');
  const [tab, setTab] = useState('pending');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [approveModal, setApproveModal] = useState(null);
  const [rejectModal, setRejectModal] = useState(null);
  const [approveForm, setApproveForm] = useState({ refundAmount: 0, refundMethod: 'wallet', note: '' });
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);

  const fetchData = useCallback((t) => {
    setLoading(true);
    const params = { all: true };
    if (t !== 'all') params.status = t;
    getReturnRequests(params)
      .then(setData)
      .catch(err => setError(err.response?.data?.error || 'Failed to load returns'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchData(tab); }, [tab, fetchData]);

  function openApprove(r) {
    setApproveForm({
      refundAmount: r.order?.totalAmount || r.order?.amount || 0,
      refundMethod: 'wallet',
      note: '',
    });
    setApproveModal(r);
  }

  async function handleApprove() {
    if (!approveModal) return;
    setBusy(true);
    try {
      await approveReturn(approveModal.id, {
        refundAmount: Number(approveForm.refundAmount),
        refundMethod: approveForm.refundMethod,
        note: approveForm.note,
      });
      setApproveModal(null);
      fetchData(tab);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to approve');
    } finally {
      setBusy(false);
    }
  }

  async function handleReject() {
    if (!rejectModal) return;
    setBusy(true);
    try {
      await rejectReturn(rejectModal.id, rejectReason);
      setRejectModal(null);
      setRejectReason('');
      fetchData(tab);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to reject');
    } finally {
      setBusy(false);
    }
  }

  const counts = data?.counts || {};

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Return Requests</h1>
        <p className="text-gray-500 text-sm mt-1">Review and action customer return requests</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4 flex items-center justify-between">
          <p className="text-sm text-red-600">{error}</p>
          <button onClick={() => setError('')} className="text-red-400 hover:text-red-600 text-xs font-medium">Dismiss</button>
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map(t => {
          const isActive = tab === t.key;
          const count = t.key === 'all' ? null : counts[t.key];
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              data-testid={`returns-admin-tab-${t.key}`}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                isActive
                  ? 'bg-gray-900 border-gray-900 text-white'
                  : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'
              }`}
            >
              {t.label}
              {count !== null && count !== undefined && (
                <span data-testid={`returns-admin-tab-${t.key}-count`} className={`ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full ${isActive ? 'bg-white/20' : 'bg-gray-100 text-gray-500'}`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-100 text-left text-gray-500">
              <th className="px-5 py-3 font-medium">Customer</th>
              <th className="px-5 py-3 font-medium">Order</th>
              <th className="px-5 py-3 font-medium">Reason</th>
              <th className="px-5 py-3 font-medium">Items</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 font-medium">Requested</th>
              <th className="px-5 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-5 py-10 text-center text-gray-400">Loading…</td></tr>
            ) : data?.requests?.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-10 text-center text-gray-400">
                  <PackageSearch className="h-10 w-10 mx-auto text-gray-300 mb-2" />
                  No requests in this view
                </td>
              </tr>
            ) : data?.requests?.map(r => (
              <tr key={r.id} data-testid={`returns-admin-row-${r.id}`} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                <td className="px-5 py-3">
                  <p className="font-medium text-gray-900">{r.user?.name}</p>
                  <p className="text-xs text-gray-400">{r.user?.email}</p>
                </td>
                <td className="px-5 py-3 font-mono text-xs text-gray-600">{r.orderId.slice(-12)}</td>
                <td className="px-5 py-3 text-gray-700">
                  {REASON_LABELS[r.reason] || r.reason}
                  {r.description && <p className="text-[11px] text-gray-500 line-clamp-2 max-w-[200px]">{r.description}</p>}
                </td>
                <td className="px-5 py-3 text-xs text-gray-600">
                  {r.items?.length || 0} item{r.items?.length === 1 ? '' : 's'}
                </td>
                <td className="px-5 py-3">
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border capitalize ${STATUS_BADGES[r.status] || 'bg-gray-100 text-gray-600 border-gray-200'}`}>
                    {r.status}
                  </span>
                </td>
                <td className="px-5 py-3 text-xs text-gray-400 whitespace-nowrap">
                  {new Date(r.createdAt).toLocaleDateString()}
                </td>
                <td className="px-5 py-3">
                  {r.status === 'pending' && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openApprove(r)}
                        data-testid={`returns-admin-approve-${r.id}`}
                        className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg"
                        title="Approve + refund"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => { setRejectModal(r); setRejectReason(''); }}
                        data-testid={`returns-admin-reject-${r.id}`}
                        className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg"
                        title="Reject"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                  {r.refundAmount > 0 && (
                    <p className="text-xs text-green-600 font-semibold">\u20B9{r.refundAmount.toLocaleString('en-IN')}</p>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {approveModal && (
        <Modal isOpen={true} title="Approve Return" onClose={() => setApproveModal(null)}>
          <div className="space-y-4">
            <div className="bg-gray-50 rounded-lg p-3 text-xs space-y-1">
              <p><span className="text-gray-500">Customer:</span> {approveModal.user?.name} ({approveModal.user?.email})</p>
              <p><span className="text-gray-500">Order:</span> <span className="font-mono">{approveModal.orderId}</span></p>
              <p><span className="text-gray-500">Reason:</span> {REASON_LABELS[approveModal.reason] || approveModal.reason}</p>
              {approveModal.description && (
                <p><span className="text-gray-500">Description:</span> {approveModal.description}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Refund amount *</label>
              <input
                type="number"
                min={0}
                step={0.01}
                value={approveForm.refundAmount}
                onChange={e => setApproveForm(p => ({ ...p, refundAmount: e.target.value }))}
                data-testid="approve-return-refund-amount"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
              />
              <p className="text-[11px] text-gray-400 mt-1">
                Order total: \u20B9{(approveModal.order?.totalAmount || approveModal.order?.amount || 0).toLocaleString('en-IN')}
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Refund method</label>
              <select
                value={approveForm.refundMethod}
                onChange={e => setApproveForm(p => ({ ...p, refundMethod: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
              >
                <option value="wallet">Credit to customer wallet</option>
                <option value="razorpay" disabled>Razorpay refund (coming soon)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Internal note</label>
              <textarea
                rows={2}
                value={approveForm.note}
                onChange={e => setApproveForm(p => ({ ...p, note: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setApproveModal(null)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancel</button>
              <button
                onClick={handleApprove}
                disabled={busy}
                data-testid="approve-return-submit"
                className="px-4 py-2 bg-green-600 text-white text-sm font-semibold rounded-lg hover:bg-green-700 disabled:opacity-50"
              >
                {busy ? 'Approving…' : 'Approve & Refund'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {rejectModal && (
        <Modal isOpen={true} title="Reject Return Request" onClose={() => setRejectModal(null)}>
          <div className="space-y-4">
            <p className="text-sm text-gray-700">
              Reject return request from <span className="font-semibold">{rejectModal.user?.name}</span>?
              The order will revert to <span className="font-medium">delivered</span>.
            </p>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Reason (visible to customer)</label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={e => setRejectReason(e.target.value)}
                placeholder="e.g. Return window expired, item was customized, etc."
                data-testid="reject-return-reason"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setRejectModal(null)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancel</button>
              <button
                onClick={handleReject}
                disabled={busy}
                data-testid="reject-return-submit"
                className="px-4 py-2 bg-red-500 text-white text-sm font-semibold rounded-lg hover:bg-red-600 disabled:opacity-50"
              >
                {busy ? 'Rejecting…' : 'Reject'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
