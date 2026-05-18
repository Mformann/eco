import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, Send, X } from 'lucide-react';
import { getAdminEnquiries, respondToEnquiry } from '../../api/b2b.js';
import usePageTitle from '../../hooks/usePageTitle';
import Badge from '../../components/ui/Badge';

const PAGE_SIZE = 20;

function statusVariant(status) {
  if (status === 'responded') return 'success';
  if (status === 'closed') return 'default';
  return 'warning';
}

export default function EnquiriesModule() {
  usePageTitle('Enquiries');
  const [data, setData] = useState({ enquiries: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState(null);
  const [response, setResponse] = useState('');
  const [newStatus, setNewStatus] = useState('responded');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (p, s, t, st) => {
    setLoading(true);
    setError('');
    try {
      const params = { page: p, limit: PAGE_SIZE };
      if (s) params.search = s;
      if (t) params.type = t;
      if (st) params.status = st;
      const res = await getAdminEnquiries(params);
      setData(res);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load enquiries');
    } finally {
      setLoading(false);
    }
  }, []);

  // Debounced search — resets to page 1
  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      load(1, search, typeFilter, statusFilter);
    }, 300);
    return () => clearTimeout(t);
  }, [search, typeFilter, statusFilter, load]);

  useEffect(() => {
    if (!search && !typeFilter && !statusFilter) load(page, '', '', '');
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

  function openEnquiry(e) {
    setSelected(e);
    setResponse(e.adminResponse || '');
    setNewStatus(e.adminResponse ? e.status : 'responded');
  }

  function closeDrawer() {
    setSelected(null);
    setResponse('');
    setNewStatus('responded');
  }

  async function saveResponse() {
    if (!selected) return;
    setSaving(true);
    setError('');
    try {
      await respondToEnquiry(selected.id, {
        adminResponse: response,
        status: newStatus,
      });
      closeDrawer();
      await load(page, search, typeFilter, statusFilter);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save response');
    } finally {
      setSaving(false);
    }
  }

  const totalPages = Math.ceil((data.total || 0) / PAGE_SIZE) || 1;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Enquiries</h1>
        <p className="text-gray-500 text-sm mt-1">{data.total} enquiries total — respond to quote requests and bulk orders.</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-4">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subject or message..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
        >
          <option value="">All types</option>
          <option value="quote">Quote</option>
          <option value="bulk">Bulk</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
        >
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="responded">Responded</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-24">
          <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50 text-left">
                  <th className="px-5 py-3 font-medium text-gray-500">Subject / Customer</th>
                  <th className="px-5 py-3 font-medium text-gray-500">Type</th>
                  <th className="px-5 py-3 font-medium text-gray-500">Items</th>
                  <th className="px-5 py-3 font-medium text-gray-500">Status</th>
                  <th className="px-5 py-3 font-medium text-gray-500">Created</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.enquiries.map((e) => (
                  <tr key={e.id} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-3">
                      <button onClick={() => openEnquiry(e)} className="text-brand-blue font-medium hover:underline">
                        {e.subject}
                      </button>
                      <p className="text-xs text-gray-400 mt-0.5">{e.user?.name} — {e.user?.email}</p>
                    </td>
                    <td className="px-5 py-3 text-gray-600 capitalize">{e.type}</td>
                    <td className="px-5 py-3 text-gray-600">{(e.items || []).length}</td>
                    <td className="px-5 py-3">
                      <Badge variant={statusVariant(e.status)} className="capitalize">{e.status}</Badge>
                    </td>
                    <td className="px-5 py-3 text-gray-500">{new Date(e.createdAt).toLocaleDateString()}</td>
                    <td className="px-5 py-3">
                      <button
                        onClick={() => openEnquiry(e)}
                        className="text-xs text-brand-blue font-medium hover:underline"
                      >
                        Respond
                      </button>
                    </td>
                  </tr>
                ))}
                {data.enquiries.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-gray-400">No enquiries found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-gray-500">
            Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, data.total)} of {data.total}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm text-gray-700 font-medium px-2">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Response drawer */}
      {selected && (
        <div className="fixed inset-0 z-40 flex">
          <div className="absolute inset-0 bg-black/40" onClick={closeDrawer} />
          <aside className="relative ml-auto w-full sm:max-w-lg bg-white shadow-xl overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b border-gray-200">
              <div>
                <p className="text-xs uppercase tracking-wider text-gray-500">{selected.type}</p>
                <h2 className="text-lg font-semibold text-gray-900">{selected.subject}</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  {selected.user?.name} — {selected.user?.email}
                </p>
              </div>
              <button onClick={closeDrawer} className="p-2 text-gray-400 hover:bg-gray-100 rounded-lg">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {selected.message && (
                <div>
                  <p className="text-xs uppercase tracking-wider text-gray-500 font-medium mb-1">Customer message</p>
                  <p className="text-sm text-gray-800 whitespace-pre-wrap bg-gray-50 border border-gray-100 rounded-lg p-3">
                    {selected.message}
                  </p>
                </div>
              )}

              {selected.type === 'bulk' && selected.targetDate && (
                <div>
                  <p className="text-xs uppercase tracking-wider text-gray-500 font-medium mb-1">Target delivery</p>
                  <p className="text-sm text-gray-800">{new Date(selected.targetDate).toLocaleDateString()}</p>
                </div>
              )}

              <div>
                <p className="text-xs uppercase tracking-wider text-gray-500 font-medium mb-2">
                  Products ({(selected.items || []).length})
                </p>
                <ul className="divide-y divide-gray-100 border border-gray-100 rounded-lg">
                  {(selected.items || []).map((item, idx) => (
                    <li key={idx} className="p-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-800">{item.productName || item.productId}</p>
                        {item.notes && <p className="text-xs text-gray-500 mt-0.5">{item.notes}</p>}
                      </div>
                      <p className="text-sm text-gray-700 whitespace-nowrap">× {item.quantity}</p>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-gray-500 font-medium mb-1">
                  Your response
                </label>
                <textarea
                  value={response}
                  onChange={(e) => setResponse(e.target.value)}
                  rows={6}
                  placeholder="Reply to the customer. They'll get an email notification."
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-gray-500 font-medium mb-1">Status</label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
                >
                  <option value="pending">Pending</option>
                  <option value="responded">Responded</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  onClick={closeDrawer}
                  className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  onClick={saveResponse}
                  disabled={saving}
                  className="flex items-center gap-2 px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-brand-blue/90 transition-colors disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {saving ? 'Saving…' : 'Save & notify'}
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
