import { useEffect, useState } from 'react';
import { Briefcase, Mail, Phone, MessageCircle } from 'lucide-react';
import { getAccountManager } from '../../../api/b2b.js';
import usePageTitle from '../../../hooks/usePageTitle';

export default function AccountManagerPage() {
  usePageTitle('Account Manager');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    getAccountManager()
      .then((res) => { if (mounted) setData(res); })
      .catch((err) => {
        if (mounted) setError(err.response?.data?.error || 'Failed to load account manager info');
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  const manager = data?.accountManager;
  const storePhone = data?.storePhone || '';
  const storeSupportEmail = data?.storeSupportEmail || '';

  return (
    <div>
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          <Briefcase className="h-5 w-5 text-brand-blue" />
          <h1 className="text-2xl font-bold text-gray-900">Account Manager</h1>
        </div>
        <p className="text-gray-500 text-sm">
          Your dedicated point of contact for custom quotes, pricing, and special orders.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {manager ? (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-start gap-4 mb-5">
            <div className="w-14 h-14 rounded-full bg-brand-blue flex items-center justify-center text-white font-semibold text-lg flex-shrink-0">
              {manager.name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)}
            </div>
            <div>
              <p className="font-semibold text-gray-900">{manager.name}</p>
              <p className="text-xs text-gray-500">Dedicated account manager</p>
            </div>
          </div>

          <ul className="space-y-3">
            {manager.email && (
              <li className="flex items-center gap-3 p-3 border border-gray-100 rounded-lg">
                <Mail className="h-4 w-4 text-gray-400 flex-shrink-0" />
                <a href={`mailto:${manager.email}`} className="text-sm text-brand-blue hover:underline">
                  {manager.email}
                </a>
              </li>
            )}
            {storePhone && (
              <li className="flex items-center gap-3 p-3 border border-gray-100 rounded-lg">
                <Phone className="h-4 w-4 text-gray-400 flex-shrink-0" />
                <a href={`tel:${storePhone}`} className="text-sm text-brand-blue hover:underline">
                  {storePhone}
                </a>
              </li>
            )}
          </ul>

          <div className="mt-5 p-4 bg-blue-50 rounded-lg">
            <p className="text-xs text-brand-blue font-semibold mb-1">Need a quote instead?</p>
            <p className="text-xs text-blue-900">
              Submit a{' '}
              <a href="/account/enquiries/new" className="underline font-medium">
                quote request
              </a>{' '}
              so we can respond with pricing inline in your account.
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-start gap-3 mb-4">
            <MessageCircle className="h-5 w-5 text-gray-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-gray-900 mb-1">
                No dedicated account manager assigned yet
              </p>
              <p className="text-sm text-gray-600">
                In the meantime, reach our team directly using the details below.
              </p>
            </div>
          </div>

          <ul className="space-y-3">
            {storeSupportEmail && (
              <li className="flex items-center gap-3 p-3 border border-gray-100 rounded-lg">
                <Mail className="h-4 w-4 text-gray-400 flex-shrink-0" />
                <a href={`mailto:${storeSupportEmail}`} className="text-sm text-brand-blue hover:underline">
                  {storeSupportEmail}
                </a>
              </li>
            )}
            {storePhone && (
              <li className="flex items-center gap-3 p-3 border border-gray-100 rounded-lg">
                <Phone className="h-4 w-4 text-gray-400 flex-shrink-0" />
                <a href={`tel:${storePhone}`} className="text-sm text-brand-blue hover:underline">
                  {storePhone}
                </a>
              </li>
            )}
            {!storeSupportEmail && !storePhone && (
              <li className="p-3 text-sm text-gray-500">
                Please check back soon — contact details will appear here once an admin configures them.
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
