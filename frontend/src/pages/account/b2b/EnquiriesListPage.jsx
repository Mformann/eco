import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, MessageSquare, ChevronLeft, ChevronRight } from 'lucide-react';
import { getEnquiries } from '../../../api/b2b.js';
import usePageTitle from '../../../hooks/usePageTitle';
import Badge from '../../../components/ui/Badge';

const PAGE_SIZE = 20;

function statusVariant(status) {
  if (status === 'responded') return 'success';
  if (status === 'closed') return 'default';
  return 'warning';
}

function typeLabel(type) {
  return type === 'bulk' ? 'Bulk Order' : 'Quote';
}

export default function EnquiriesListPage() {
  usePageTitle('Enquiries');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ enquiries: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const load = useCallback(async (p, t, s) => {
    setLoading(true);
    setError('');
    try {
      const params = { page: p, limit: PAGE_SIZE };
      if (t) params.type = t;
      if (s) params.status = s;
      const res = await getEnquiries(params);
      setData(res);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load enquiries');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(page, typeFilter, statusFilter); }, [page, typeFilter, statusFilter, load]);

  const totalPages = Math.ceil((data.total || 0) / PAGE_SIZE) || 1;

  return (
    <div>
      <div className="flex items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Enquiries</h1>
          <p className="text-gray-500 text-sm mt-1">
            Quote requests and bulk order enquiries you&apos;ve sent to our team.
          </p>
        </div>
        <Link
          to="/account/enquiries/new"
          className="flex items-center gap-2 px-4 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-blue-800 transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" /> New Enquiry
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-4">
        <select
          value={typeFilter}
          onChange={(e) => { setPage(1); setTypeFilter(e.target.value); }}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
        >
          <option value="">All types</option>
          <option value="quote">Quote</option>
          <option value="bulk">Bulk Order</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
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
      ) : data.enquiries.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-gray-500">
          <MessageSquare className="h-8 w-8 text-gray-300 mx-auto mb-2" />
          <p className="text-sm">No enquiries yet.</p>
          <Link to="/account/enquiries/new" className="text-brand-blue text-sm font-medium inline-block mt-3">
            Submit your first enquiry →
          </Link>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50 text-left">
                <th className="px-5 py-3 font-medium text-gray-500">Subject</th>
                <th className="px-5 py-3 font-medium text-gray-500">Type</th>
                <th className="px-5 py-3 font-medium text-gray-500">Status</th>
                <th className="px-5 py-3 font-medium text-gray-500">Created</th>
              </tr>
            </thead>
            <tbody>
              {data.enquiries.map((e) => (
                <tr key={e.id} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                  <td className="px-5 py-3">
                    <Link to={`/account/enquiries/${e.id}`} className="text-brand-blue font-medium hover:underline">
                      {e.subject}
                    </Link>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {(e.items || []).length} {(e.items || []).length === 1 ? 'item' : 'items'}
                    </p>
                  </td>
                  <td className="px-5 py-3 text-gray-600">{typeLabel(e.type)}</td>
                  <td className="px-5 py-3">
                    <Badge variant={statusVariant(e.status)} className="capitalize">{e.status}</Badge>
                  </td>
                  <td className="px-5 py-3 text-gray-500">
                    {new Date(e.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
    </div>
  );
}
