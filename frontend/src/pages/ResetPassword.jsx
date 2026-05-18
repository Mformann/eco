import { useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Package, Eye, EyeOff, CheckCircle } from 'lucide-react';
import { resetPassword } from '../api/auth.js';
import usePageTitle from '../hooks/usePageTitle';

export default function ResetPassword() {
  usePageTitle('Reset Password');
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!password || !confirmPassword) {
      setError('Please fill in both fields.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to reset password. The link may have expired.');
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-brand-blue via-blue-800 to-blue-900 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
            <div className="bg-gradient-to-r from-brand-blue to-blue-700 px-8 py-8 text-center">
              <Link to="/" className="flex items-center justify-center gap-2 text-white font-bold text-2xl mb-2">
                <Package className="h-8 w-8 text-brand-orange" />
                Pack<span className="text-brand-orange">Catalog</span>
              </Link>
            </div>
            <div className="px-8 py-8 text-center">
              <h1 className="text-xl font-bold text-gray-900 mb-2">Invalid Reset Link</h1>
              <p className="text-gray-500 text-sm mb-6">
                This password reset link is missing a token. Please request a new one.
              </p>
              <Link
                to="/forgot-password"
                className="inline-block px-6 py-2.5 bg-brand-blue text-white font-semibold rounded-xl hover:bg-blue-800 transition-colors text-sm"
              >
                Request New Link
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-blue via-blue-800 to-blue-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-r from-brand-blue to-blue-700 px-8 py-8 text-center">
            <Link to="/" className="flex items-center justify-center gap-2 text-white font-bold text-2xl mb-2">
              <Package className="h-8 w-8 text-brand-orange" />
              Pack<span className="text-brand-orange">Catalog</span>
            </Link>
            <p className="text-blue-200 text-sm">Reset Your Password</p>
          </div>

          {/* Body */}
          <div className="px-8 py-8">
            {done ? (
              <div className="text-center">
                <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle className="h-7 w-7 text-green-600" />
                </div>
                <h1 className="text-xl font-bold text-gray-900 mb-2">Password Reset</h1>
                <p className="text-gray-500 text-sm mb-6">
                  Your password has been updated successfully. You can now sign in with your new password.
                </p>
                <Link
                  to="/login"
                  className="inline-block px-6 py-2.5 bg-brand-blue text-white font-semibold rounded-xl hover:bg-blue-800 transition-colors text-sm"
                >
                  Sign In
                </Link>
              </div>
            ) : (
              <>
                <h1 className="text-xl font-bold text-gray-900 mb-1">Set New Password</h1>
                <p className="text-gray-500 text-sm mb-6">
                  Enter your new password below. It must be at least 8 characters.
                </p>

                <form onSubmit={handleSubmit} className="space-y-4">
                  {error && (
                    <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3">
                      <p className="text-sm text-red-600">{error}</p>
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      New Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full border border-gray-200 rounded-xl px-4 py-3 pr-11 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue focus:border-transparent"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      Confirm Password
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue focus:border-transparent"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-brand-blue text-white font-semibold rounded-xl hover:bg-blue-800 transition-colors disabled:opacity-60"
                  >
                    {loading ? (
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      'Reset Password'
                    )}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
