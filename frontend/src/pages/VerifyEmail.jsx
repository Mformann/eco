import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle, XCircle, Package } from 'lucide-react';
import { verifyEmail } from '../api/auth.js';
import usePageTitle from '../hooks/usePageTitle';

export default function VerifyEmail() {
  usePageTitle('Verify Email');
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [status, setStatus] = useState(() => token ? 'loading' : 'no-token');
  const [message, setMessage] = useState('');
  const calledRef = useRef(false);

  useEffect(() => {
    if (!token) return;
    if (calledRef.current) return;
    calledRef.current = true;

    verifyEmail(token)
      .then((data) => {
        setMessage(data.message || 'Email verified successfully');
        setStatus('success');
      })
      .catch((err) => {
        setMessage(err.response?.data?.error || 'Verification failed. Please try again.');
        setStatus('error');
      });
  }, [token]);

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-gray-200 p-8 text-center">
        {/* Logo */}
        <div className="flex items-center justify-center gap-2 mb-8">
          <Package className="h-7 w-7 text-orange-400" />
          <span className="font-bold text-[#1E3A8A] text-xl">
            Pack<span className="text-orange-400">Catalog</span>
          </span>
        </div>

        {status === 'loading' && (
          <>
            <div className="animate-spin h-12 w-12 border-4 border-[#1E3A8A] border-t-transparent rounded-full mx-auto mb-4" />
            <p className="text-gray-600">Verifying your email address…</p>
          </>
        )}

        {status === 'success' && (
          <>
            <CheckCircle className="h-14 w-14 text-green-500 mx-auto mb-4" />
            <h1 className="text-xl font-bold text-gray-900 mb-2">Email Verified</h1>
            <p className="text-gray-500 mb-6">{message}</p>
            <Link
              to="/login"
              className="inline-block px-6 py-2.5 bg-[#1E3A8A] text-white text-sm font-semibold rounded-xl hover:bg-blue-800 transition-colors"
            >
              Sign In
            </Link>
          </>
        )}

        {status === 'error' && (
          <>
            <XCircle className="h-14 w-14 text-red-400 mx-auto mb-4" />
            <h1 className="text-xl font-bold text-gray-900 mb-2">Verification Failed</h1>
            <p className="text-gray-500 mb-6">{message}</p>
            <p className="text-sm text-gray-400">
              Need a new link?{' '}
              <Link to="/login" className="text-[#1E3A8A] hover:underline">
                Sign in
              </Link>{' '}
              and request another from your account settings.
            </p>
          </>
        )}

        {status === 'no-token' && (
          <>
            <XCircle className="h-14 w-14 text-gray-300 mx-auto mb-4" />
            <h1 className="text-xl font-bold text-gray-900 mb-2">No Verification Token</h1>
            <p className="text-gray-500 mb-6">
              This link appears to be incomplete. Please use the link from your invitation email.
            </p>
            <Link
              to="/"
              className="text-sm text-[#1E3A8A] hover:underline"
            >
              Back to home
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
