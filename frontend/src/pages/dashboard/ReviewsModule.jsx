import { useState, useEffect, useCallback } from 'react';
import {
  Star, Trash2, ChevronLeft, ChevronRight, ShieldCheck,
  Check, X, Eye, EyeOff,
} from 'lucide-react';
import { getAdminReviews, deleteReview, updateReview } from '../../api/reviews.js';
import usePageTitle from '../../hooks/usePageTitle';

function StarDisplay({ rating }) {
  return (
    <div className="flex gap-0.5">
      {[1,2,3,4,5].map(i => (
        <Star key={i} className={`h-3.5 w-3.5 ${i <= rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200'}`} />
      ))}
    </div>
  );
}

const STATUS_BADGE = {
  pending:  { label: 'Pending',  cls: 'bg-yellow-50 text-yellow-700 border-yellow-200' },
  approved: { label: 'Approved', cls: 'bg-green-50 text-green-700 border-green-200' },
  rejected: { label: 'Rejected', cls: 'bg-gray-100 text-gray-600 border-gray-200' },
};

const TABS = [
  { key: 'pending',  label: 'Pending'  },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'hidden',   label: 'Hidden'   },
  { key: 'all',      label: 'All'      },
];

export default function ReviewsModule() {
  usePageTitle('Reviews');
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState('pending');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const fetchReviews = useCallback((p, t) => {
    setLoading(true);
    const params = { page: p };
    if (t === 'hidden') params.hidden = true;
    else if (t !== 'all') params.status = t;
    getAdminReviews(params)
      .then(setData)
      .catch(() => setError('Failed to load reviews'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchReviews(page, tab); }, [page, tab, fetchReviews]);

  function changeTab(next) {
    setTab(next);
    setPage(1);
  }

  async function handleApprove(id) {
    setBusyId(id);
    try {
      await updateReview(id, { status: 'approved' });
      fetchReviews(page, tab);
    } catch {
      setError('Failed to approve review');
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(id) {
    const reason = window.prompt('Reason for rejection (optional):', '');
    if (reason === null) return;
    setBusyId(id);
    try {
      await updateReview(id, { status: 'rejected', rejectionReason: reason });
      fetchReviews(page, tab);
    } catch {
      setError('Failed to reject review');
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleHidden(review) {
    setBusyId(review.id);
    try {
      await updateReview(review.id, { hidden: !review.hidden });
      fetchReviews(page, tab);
    } catch {
      setError('Failed to update review visibility');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this review? This cannot be undone.')) return;
    setBusyId(id);
    try {
      await deleteReview(id);
      fetchReviews(page, tab);
    } catch {
      setError('Failed to delete review');
    } finally {
      setBusyId(null);
    }
  }

  const counts = data?.counts || {};

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Reviews</h1>
        <p className="text-gray-500 text-sm mt-1">Moderate customer product reviews</p>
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
          const count =
            t.key === 'all'    ? null :
            t.key === 'hidden' ? counts.hidden :
                                  counts[t.key];
          return (
            <button
              key={t.key}
              onClick={() => changeTab(t.key)}
              data-testid={`reviews-tab-${t.key}`}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                isActive
                  ? 'bg-gray-900 border-gray-900 text-white'
                  : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'
              }`}
            >
              {t.label}
              {count !== null && count !== undefined && (
                <span data-testid={`reviews-tab-${t.key}-count`} className={`ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full ${
                  isActive ? 'bg-white/20' : 'bg-gray-100 text-gray-500'
                }`}>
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
              <th className="px-5 py-3 font-medium">Product</th>
              <th className="px-5 py-3 font-medium">Customer</th>
              <th className="px-5 py-3 font-medium">Rating</th>
              <th className="px-5 py-3 font-medium">Review</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 font-medium">Date</th>
              <th className="px-5 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-5 py-10 text-center text-gray-400">Loading…</td></tr>
            ) : data?.reviews?.length === 0 ? (
              <tr><td colSpan={7} className="px-5 py-10 text-center text-gray-400">No reviews in this view</td></tr>
            ) : data?.reviews?.map(review => {
              const badge = STATUS_BADGE[review.status] || STATUS_BADGE.pending;
              return (
                <tr key={review.id} data-testid={`review-row-${review.id}`} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                  <td className="px-5 py-3 font-medium text-gray-900 max-w-[160px] truncate" title={review.product?.name}>
                    {review.product?.name || '—'}
                  </td>
                  <td className="px-5 py-3">
                    <p className="text-gray-900 font-medium">{review.user?.name || '—'}</p>
                    <p className="text-xs text-gray-400">{review.user?.email}</p>
                    {review.verified && (
                      <span className="inline-flex items-center gap-1 text-xs text-green-600 font-medium mt-0.5">
                        <ShieldCheck className="h-3 w-3" /> Verified
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3"><StarDisplay rating={review.rating} /></td>
                  <td className="px-5 py-3 max-w-[260px]">
                    {review.title && <p className="font-medium text-gray-800 truncate">{review.title}</p>}
                    <p className="text-gray-500 text-xs line-clamp-2">{review.body || <span className="text-gray-300">No text</span>}</p>
                    {review.status === 'rejected' && review.rejectionReason && (
                      <p className="text-[11px] text-red-500 mt-1 italic">Reason: {review.rejectionReason}</p>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex flex-col gap-1 items-start">
                      <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${badge.cls}`}>
                        {badge.label}
                      </span>
                      {review.hidden && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border bg-orange-50 text-orange-700 border-orange-200 inline-flex items-center gap-1">
                          <EyeOff className="h-3 w-3" /> Hidden
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-3 text-gray-400 text-xs whitespace-nowrap">
                    {new Date(review.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-1">
                      {review.status !== 'approved' && (
                        <button
                          onClick={() => handleApprove(review.id)}
                          disabled={busyId === review.id}
                          data-testid={`review-approve-${review.id}`}
                          className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors disabled:opacity-40"
                          title="Approve review"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                      )}
                      {review.status !== 'rejected' && (
                        <button
                          onClick={() => handleReject(review.id)}
                          disabled={busyId === review.id}
                          data-testid={`review-reject-${review.id}`}
                          className="p-1.5 text-gray-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors disabled:opacity-40"
                          title="Reject review"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        onClick={() => handleToggleHidden(review)}
                        disabled={busyId === review.id}
                        data-testid={`review-hide-${review.id}`}
                        className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors disabled:opacity-40"
                        title={review.hidden ? 'Unhide review' : 'Hide review'}
                      >
                        {review.hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                      </button>
                      <button
                        onClick={() => handleDelete(review.id)}
                        disabled={busyId === review.id}
                        data-testid={`review-delete-${review.id}`}
                        className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-40"
                        title="Delete review"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {data && data.pages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-gray-100 bg-gray-50">
            <p className="text-xs text-gray-500">Page {data.page} of {data.pages} · {data.total} reviews</p>
            <div className="flex gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-white disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => setPage(p => Math.min(data.pages, p + 1))}
                disabled={page === data.pages}
                className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-white disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
