import { useCallback, useEffect, useState } from 'react';
import { Plus, Edit2, Trash2, X, Save, ChevronLeft, ChevronRight, Megaphone } from 'lucide-react';
import { getAdminAnnouncements, createAnnouncement, updateAnnouncement, deleteAnnouncement } from '../../api/b2b.js';
import usePageTitle from '../../hooks/usePageTitle';
import Badge from '../../components/ui/Badge';

const PAGE_SIZE = 20;

function emptyForm() {
  return { title: '', body: '', audience: 'b2b', sendEmail: false, expiresAt: '' };
}

export default function AnnouncementsModule() {
  usePageTitle('Announcements');

  const [data, setData] = useState({ announcements: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);

  const [drawer, setDrawer] = useState(null); // { mode: 'create' | 'edit', form }
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (p) => {
    setLoading(true);
    setError('');
    try {
      const res = await getAdminAnnouncements({ page: p, limit: PAGE_SIZE });
      setData(res);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load announcements');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(page); }, [page, load]);

  function openCreate() {
    setDrawer({ mode: 'create', form: emptyForm() });
  }

  function openEdit(a) {
    setDrawer({
      mode: 'edit',
      id: a.id,
      form: {
        title: a.title,
        body: a.body,
        audience: a.audience,
        sendEmail: false, // never re-send email on edit
        expiresAt: a.expiresAt ? new Date(a.expiresAt).toISOString().slice(0, 10) : '',
      },
    });
  }

  async function handleSave() {
    if (!drawer) return;
    const { title, body, audience, sendEmail, expiresAt } = drawer.form;
    if (!title.trim()) { setError('Title is required'); return; }
    if (!body.trim()) { setError('Body is required'); return; }
    setSaving(true);
    setError('');

    const payload = {
      title: title.trim(),
      body: body.trim(),
      audience,
      ...(expiresAt ? { expiresAt: new Date(expiresAt).toISOString() } : { expiresAt: null }),
    };

    try {
      if (drawer.mode === 'create') {
        await createAnnouncement({ ...payload, sendEmail: !!sendEmail });
      } else {
        await updateAnnouncement(drawer.id, payload);
      }
      setDrawer(null);
      await load(page);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save announcement');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this announcement? It will disappear from all B2B users\' inbox.')) return;
    setError('');
    try {
      await deleteAnnouncement(id);
      await load(page);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete announcement');
    }
  }

  const totalPages = Math.ceil((data.total || 0) / PAGE_SIZE) || 1;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Announcements</h1>
          <p className="text-gray-500 text-sm mt-1">Broadcast updates to B2B customers. Optionally send via email.</p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-blue-800 transition-colors"
        >
          <Plus className="h-4 w-4" /> New Announcement
        </button>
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
      ) : data.announcements.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-gray-500">
          <Megaphone className="h-8 w-8 text-gray-300 mx-auto mb-2" />
          <p className="text-sm">No announcements yet.</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50 text-left">
                <th className="px-5 py-3 font-medium text-gray-500">Title</th>
                <th className="px-5 py-3 font-medium text-gray-500">Audience</th>
                <th className="px-5 py-3 font-medium text-gray-500">Published</th>
                <th className="px-5 py-3 font-medium text-gray-500">Expires</th>
                <th className="px-5 py-3 font-medium text-gray-500 text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.announcements.map((a) => (
                <tr key={a.id} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                  <td className="px-5 py-3 font-medium text-gray-900">{a.title}</td>
                  <td className="px-5 py-3">
                    <Badge variant={a.audience === 'all' ? 'info' : 'default'}>{a.audience}</Badge>
                  </td>
                  <td className="px-5 py-3 text-gray-500">{new Date(a.publishedAt).toLocaleDateString()}</td>
                  <td className="px-5 py-3 text-gray-500">
                    {a.expiresAt ? new Date(a.expiresAt).toLocaleDateString() : '—'}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        onClick={() => openEdit(a)}
                        className="p-1.5 text-gray-400 hover:text-brand-blue hover:bg-blue-50 rounded-lg"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(a.id)}
                        className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-gray-500">Page {page} of {totalPages}</p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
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

      {/* Create/edit drawer */}
      {drawer && (
        <div className="fixed inset-0 z-40 flex">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDrawer(null)} />
          <aside className="relative ml-auto w-full sm:max-w-lg bg-white shadow-xl overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">
                {drawer.mode === 'create' ? 'New Announcement' : 'Edit Announcement'}
              </h2>
              <button onClick={() => setDrawer(null)} className="p-2 text-gray-400 hover:bg-gray-100 rounded-lg">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div>
                <label className="block text-xs uppercase tracking-wider text-gray-500 font-medium mb-1">Title</label>
                <input
                  type="text"
                  value={drawer.form.title}
                  onChange={(e) => setDrawer({ ...drawer, form: { ...drawer.form, title: e.target.value } })}
                  maxLength={200}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-gray-500 font-medium mb-1">Body</label>
                <textarea
                  value={drawer.form.body}
                  onChange={(e) => setDrawer({ ...drawer, form: { ...drawer.form, body: e.target.value } })}
                  maxLength={20000}
                  rows={10}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
                />
                <p className="text-[11px] text-gray-400 mt-1">Plain text. Line breaks are preserved.</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs uppercase tracking-wider text-gray-500 font-medium mb-1">Audience</label>
                  <select
                    value={drawer.form.audience}
                    onChange={(e) => setDrawer({ ...drawer, form: { ...drawer.form, audience: e.target.value } })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
                  >
                    <option value="b2b">B2B customers only</option>
                    <option value="all">All logged-in customers</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-gray-500 font-medium mb-1">Expires (optional)</label>
                  <input
                    type="date"
                    value={drawer.form.expiresAt}
                    onChange={(e) => setDrawer({ ...drawer, form: { ...drawer.form, expiresAt: e.target.value } })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
                  />
                </div>
              </div>

              {drawer.mode === 'create' && (
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={drawer.form.sendEmail}
                    onChange={(e) => setDrawer({ ...drawer, form: { ...drawer.form, sendEmail: e.target.checked } })}
                    className="mt-1 h-4 w-4 text-brand-blue rounded"
                  />
                  <span>
                    <span className="block text-sm font-medium text-gray-800">Also send email</span>
                    <span className="block text-xs text-gray-500 mt-0.5">
                      Emails each B2B customer (with notifications enabled and verified email).
                      This cannot be undone after publishing.
                    </span>
                  </span>
                </label>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  onClick={() => setDrawer(null)}
                  className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="flex items-center gap-2 px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-brand-blue/90 transition-colors disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {saving ? 'Saving…' : drawer.mode === 'create' ? 'Publish' : 'Save'}
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
