import { useEffect, useState } from 'react';
import { Save, CheckCircle, Briefcase } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { updateMe, updatePreferences } from '../../api/auth.js';
import usePageTitle from '../../hooks/usePageTitle';

export default function ProfilePage() {
  usePageTitle('My Profile');
  const { user, refreshUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // B2B preferences — only meaningful for B2B users but always kept in sync
  const [b2bEmailsEnabled, setB2bEmailsEnabled] = useState(user?.b2bEmailsEnabled ?? true);
  const [prefSaving, setPrefSaving] = useState(false);
  const [prefError, setPrefError] = useState('');
  const [prefSuccess, setPrefSuccess] = useState('');

  // Keep local state in sync if the user object refreshes
  useEffect(() => {
    if (user) setB2bEmailsEnabled(user.b2bEmailsEnabled ?? true);
  }, [user?.b2bEmailsEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSave(e) {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setError('Name and email are required');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await updateMe({ name: name.trim(), email: email.trim() });
      await refreshUser();
      setSuccess('Profile updated successfully');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  }

  async function handleTogglePrefs(nextValue) {
    setPrefSaving(true);
    setPrefError('');
    setPrefSuccess('');
    setB2bEmailsEnabled(nextValue); // optimistic

    try {
      await updatePreferences({ b2bEmailsEnabled: nextValue });
      await refreshUser();
      setPrefSuccess('Preferences updated');
      setTimeout(() => setPrefSuccess(''), 2500);
    } catch (err) {
      setB2bEmailsEnabled(!nextValue); // revert
      setPrefError(err.response?.data?.error || 'Failed to update preferences');
    } finally {
      setPrefSaving(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Profile</h1>
      <p className="text-gray-500 text-sm mb-6">Manage your personal information</p>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {success && (
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 mb-4 flex items-center gap-2">
          <CheckCircle className="h-4 w-4 text-green-500" />
          <p className="text-sm text-green-700">{success}</p>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <form onSubmit={handleSave} className="space-y-5 max-w-md">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Role</label>
            <input
              type="text"
              value={user?.role || ''}
              disabled
              className="w-full px-4 py-2.5 border border-gray-100 rounded-xl text-sm bg-gray-50 text-gray-500 capitalize"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-brand-blue/90 transition-colors disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>

      {/* B2B section — visible only to B2B users */}
      {user?.isB2B && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 mt-6 max-w-md">
          <div className="flex items-center gap-2 mb-3">
            <Briefcase className="h-4 w-4 text-brand-blue" />
            <h2 className="text-lg font-semibold text-gray-900">B2B Partner</h2>
          </div>
          <p className="text-xs text-gray-500 mb-4">
            You have access to the B2B catalog, enquiries, and announcements. Manage your
            notification preferences below.
          </p>

          {prefError && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">
              <p className="text-sm text-red-600">{prefError}</p>
            </div>
          )}
          {prefSuccess && (
            <div className="bg-green-50 border border-green-200 rounded-lg px-3 py-2 mb-3 flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-500" />
              <p className="text-sm text-green-700">{prefSuccess}</p>
            </div>
          )}

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={b2bEmailsEnabled}
              disabled={prefSaving}
              onChange={(e) => handleTogglePrefs(e.target.checked)}
              className="mt-1 h-4 w-4 text-brand-blue rounded"
            />
            <span className="flex-1">
              <span className="block text-sm font-medium text-gray-800">
                New product email digest
              </span>
              <span className="block text-xs text-gray-500 mt-0.5">
                Get a daily email summary of new products added to the catalog. You can always
                view them in-app under <b>New Products</b>.
              </span>
            </span>
          </label>
        </div>
      )}
    </div>
  );
}
