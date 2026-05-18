import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Calendar, MessageSquare } from 'lucide-react';
import { getEnquiry } from '../../../api/b2b.js';
import usePageTitle from '../../../hooks/usePageTitle';
import Badge from '../../../components/ui/Badge';

function statusVariant(status) {
  if (status === 'responded') return 'success';
  if (status === 'closed') return 'default';
  return 'warning';
}

function typeLabel(type) {
  return type === 'bulk' ? 'Bulk Order Enquiry' : 'Quote Request';
}

export default function EnquiryDetailPage() {
  const { id } = useParams();
  usePageTitle('Enquiry');

  const [enquiry, setEnquiry] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    getEnquiry(id)
      .then((data) => { if (mounted) setEnquiry(data); })
      .catch((err) => {
        if (mounted) setError(err.response?.data?.error || 'Failed to load enquiry');
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [id]);

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  if (error || !enquiry) {
    return (
      <div>
        <Link to="/account/enquiries" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 mb-4">
          <ArrowLeft className="h-4 w-4" /> Back to enquiries
        </Link>
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          <p className="text-sm text-red-600">{error || 'Enquiry not found.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Link to="/account/enquiries" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 mb-4">
        <ArrowLeft className="h-4 w-4" /> Back to enquiries
      </Link>

      <div className="flex items-start justify-between gap-4 mb-5">
        <div>
          <p className="text-xs uppercase tracking-wider text-gray-500 font-medium mb-1">
            {typeLabel(enquiry.type)}
          </p>
          <h1 className="text-2xl font-bold text-gray-900">{enquiry.subject}</h1>
          <p className="text-xs text-gray-400 mt-1">
            Submitted {new Date(enquiry.createdAt).toLocaleString()}
          </p>
        </div>
        <Badge variant={statusVariant(enquiry.status)} className="capitalize">{enquiry.status}</Badge>
      </div>

      {/* Admin response */}
      {enquiry.adminResponse && enquiry.adminResponse.trim() !== '' ? (
        <div className="bg-green-50 border border-green-200 rounded-xl p-5 mb-5">
          <div className="flex items-center gap-2 mb-2">
            <MessageSquare className="h-4 w-4 text-green-600" />
            <p className="text-sm font-semibold text-green-700">Response from our team</p>
          </div>
          <p className="text-sm text-gray-800 whitespace-pre-wrap">{enquiry.adminResponse}</p>
          {enquiry.respondedAt && (
            <p className="text-[11px] text-gray-500 mt-2">
              Replied {new Date(enquiry.respondedAt).toLocaleString()}
            </p>
          )}
        </div>
      ) : (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-5">
          <p className="text-sm text-amber-800">
            We&apos;ve received your enquiry and will reply shortly. You&apos;ll also get an email notification.
          </p>
        </div>
      )}

      {/* Details */}
      <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
        {enquiry.type === 'bulk' && enquiry.targetDate && (
          <div className="flex items-center gap-2 px-5 py-3 text-sm text-gray-700">
            <Calendar className="h-4 w-4 text-gray-400" />
            <span className="font-medium">Target delivery:</span>
            <span>{new Date(enquiry.targetDate).toLocaleDateString()}</span>
          </div>
        )}

        {enquiry.message && enquiry.message.trim() !== '' && (
          <div className="px-5 py-4">
            <p className="text-xs uppercase tracking-wider text-gray-500 font-medium mb-1">Your message</p>
            <p className="text-sm text-gray-800 whitespace-pre-wrap">{enquiry.message}</p>
          </div>
        )}

        <div className="px-5 py-4">
          <p className="text-xs uppercase tracking-wider text-gray-500 font-medium mb-2">
            Products ({(enquiry.items || []).length})
          </p>
          <ul className="divide-y divide-gray-100">
            {(enquiry.items || []).map((item, idx) => (
              <li key={idx} className="py-2 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    to={`/product/${encodeURIComponent(item.productId)}`}
                    className="text-sm font-medium text-brand-blue hover:underline"
                  >
                    {item.productName || item.productId}
                  </Link>
                  {item.notes && (
                    <p className="text-xs text-gray-500 mt-0.5">{item.notes}</p>
                  )}
                </div>
                <p className="text-sm text-gray-700 whitespace-nowrap">× {item.quantity}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
