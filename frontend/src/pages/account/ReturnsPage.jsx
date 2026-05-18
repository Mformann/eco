import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { PackageSearch, ChevronRight } from 'lucide-react';
import { getReturnRequests } from '../../api/returns.js';
import usePageTitle from '../../hooks/usePageTitle';

const STATUS_BADGES = {
  pending:   'bg-yellow-50 text-yellow-700 border-yellow-200',
  approved:  'bg-blue-50 text-blue-700 border-blue-200',
  received:  'bg-indigo-50 text-indigo-700 border-indigo-200',
  completed: 'bg-green-50 text-green-700 border-green-200',
  rejected:  'bg-gray-100 text-gray-600 border-gray-200',
};

const REASON_LABELS = {
  wrong_item:       'Wrong item received',
  damaged:          'Damaged in transit',
  not_as_described: 'Not as described',
  other:            'Other',
};

export default function ReturnsPage() {
  usePageTitle('Returns');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getReturnRequests()
      .then(setData)
      .catch(err => setError(err.response?.data?.error || 'Failed to load returns'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Returns</h1>
        <p className="text-gray-500 text-sm mt-1">Track your return requests and refund status.</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-gray-400 text-sm">Loading…</div>
        ) : data?.requests?.length === 0 ? (
          <div className="p-10 text-center">
            <PackageSearch className="h-10 w-10 mx-auto text-gray-300 mb-3" />
            <p className="text-sm text-gray-500">No return requests yet.</p>
            <p className="text-xs text-gray-400 mt-1">Request a return from any delivered order page.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {data.requests.map(r => (
              <Link
                key={r.id}
                to={`/account/orders/${r.orderId}`}
                className="flex items-center justify-between px-5 py-4 hover:bg-gray-50 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="font-mono text-xs text-gray-500">{r.orderId.slice(-12)}</p>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border capitalize ${STATUS_BADGES[r.status] || 'bg-gray-100 text-gray-600 border-gray-200'}`}>
                      {r.status}
                    </span>
                  </div>
                  <p className="text-sm text-gray-800 truncate">{REASON_LABELS[r.reason] || r.reason}</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Requested {new Date(r.createdAt).toLocaleDateString()}
                    {r.refundAmount > 0 && <span className="ml-2">· \u20B9{r.refundAmount.toLocaleString('en-IN')} refunded</span>}
                  </p>
                  {r.status === 'rejected' && r.rejectionReason && (
                    <p className="text-xs text-red-500 italic mt-1">Reason: {r.rejectionReason}</p>
                  )}
                </div>
                <ChevronRight className="h-4 w-4 text-gray-300" />
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
