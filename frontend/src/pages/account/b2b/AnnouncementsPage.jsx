import { useEffect, useState, useCallback } from 'react';
import { Megaphone } from 'lucide-react';
import { getAnnouncements, markAnnouncementRead } from '../../../api/b2b.js';
import usePageTitle from '../../../hooks/usePageTitle';

export default function AnnouncementsPage() {
  usePageTitle('Announcements');

  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getAnnouncements({ page: 1, limit: 50 });
      setAnnouncements(res.announcements || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load announcements');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function openAnnouncement(a) {
    setOpenId(openId === a.id ? null : a.id);
    if (!a.read) {
      try {
        await markAnnouncementRead(a.id);
        setAnnouncements((prev) => prev.map((x) => (x.id === a.id ? { ...x, read: true } : x)));
      } catch {
        // Silently ignore — unread count will eventually reconcile
      }
    }
  }

  return (
    <div>
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          <Megaphone className="h-5 w-5 text-brand-blue" />
          <h1 className="text-2xl font-bold text-gray-900">Announcements</h1>
        </div>
        <p className="text-gray-500 text-sm">
          Updates and news from the team — new launches, policy changes, and more.
        </p>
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
      ) : announcements.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-gray-500">
          <Megaphone className="h-8 w-8 text-gray-300 mx-auto mb-2" />
          <p className="text-sm">Nothing to show right now.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {announcements.map((a) => {
            const isOpen = openId === a.id;
            return (
              <li
                key={a.id}
                className={`bg-white border rounded-xl transition-all ${
                  a.read ? 'border-gray-200' : 'border-blue-200 ring-1 ring-blue-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openAnnouncement(a)}
                  className="w-full text-left p-4 flex items-start gap-3"
                >
                  {!a.read && (
                    <span className="mt-1.5 flex-shrink-0 w-2 h-2 bg-brand-blue rounded-full" aria-label="Unread" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm ${a.read ? 'text-gray-700' : 'font-semibold text-gray-900'}`}>
                      {a.title}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {new Date(a.publishedAt).toLocaleString()}
                      {a.expiresAt && ` · expires ${new Date(a.expiresAt).toLocaleDateString()}`}
                    </p>
                  </div>
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 border-t border-gray-100 pt-3">
                    <div
                      className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap"
                    >
                      {a.body}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
