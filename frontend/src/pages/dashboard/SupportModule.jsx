import { useState, useEffect, useCallback } from 'react';
import { Mail, Clock, Trash2, CheckCircle, Reply } from 'lucide-react';
import { getSupportMessages, updateSupportMessage, deleteSupportMessage } from '../../api/support.js';
import usePageTitle from '../../hooks/usePageTitle';

const TABS = [
  { key: 'new',     label: 'New' },
  { key: 'read',    label: 'Read' },
  { key: 'replied', label: 'Replied' },
  { key: 'all',     label: 'All' },
];

export default function SupportModule() {
  usePageTitle('Support Messages');
  const [tab, setTab] = useState('new');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);

  const fetchMessages = useCallback((t) => {
    setLoading(true);
    const params = {};
    if (t !== 'all') params.status = t;
    getSupportMessages(params)
      .then(setData)
      .catch(err => setError(err.response?.data?.error || 'Failed to load messages'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchMessages(tab); }, [tab, fetchMessages]);

  async function markStatus(id, status) {
    setBusyId(id);
    try {
      const updated = await updateSupportMessage(id, { status });
      if (selected?.id === id) setSelected(updated);
      fetchMessages(tab);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this support message?')) return;
    setBusyId(id);
    try {
      await deleteSupportMessage(id);
      if (selected?.id === id) setSelected(null);
      fetchMessages(tab);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete');
    } finally {
      setBusyId(null);
    }
  }

  const counts = data?.counts || {};

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Support Messages</h1>
        <p className="text-gray-500 text-sm mt-1">Messages submitted via the on-site support widget</p>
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
          const count = t.key === 'all' ? null : counts[t.key];
          return (
            <button
              key={t.key}
              onClick={() => { setTab(t.key); setSelected(null); }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                isActive
                  ? 'bg-gray-900 border-gray-900 text-white'
                  : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'
              }`}
            >
              {t.label}
              {count !== null && count !== undefined && (
                <span className={`ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full ${isActive ? 'bg-white/20' : 'bg-gray-100 text-gray-500'}`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.2fr] gap-4">
        {/* List */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="max-h-[70vh] overflow-y-auto divide-y divide-gray-50">
            {loading ? (
              <div className="p-8 text-center text-gray-400 text-sm">Loading…</div>
            ) : data?.messages?.length === 0 ? (
              <div className="p-8 text-center text-gray-400 text-sm">No messages in this view</div>
            ) : (
              data?.messages?.map(m => (
                <button
                  key={m.id}
                  onClick={() => { setSelected(m); if (m.status === 'new') markStatus(m.id, 'read'); }}
                  className={`w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors ${
                    selected?.id === m.id ? 'bg-blue-50/50' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <p className={`font-medium text-sm truncate ${m.status === 'new' ? 'text-gray-900' : 'text-gray-600'}`}>
                        {m.name || m.email || 'Anonymous'}
                      </p>
                      {m.offline && <Clock className="h-3 w-3 text-amber-500 flex-shrink-0" title="Submitted offline" />}
                      {m.user && <span className="text-[10px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full font-semibold">User</span>}
                    </div>
                    <span className="text-[10px] text-gray-400 whitespace-nowrap">
                      {new Date(m.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 truncate mt-0.5">{m.subject || m.message.slice(0, 60)}</p>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Detail panel */}
        <div className="bg-white rounded-xl border border-gray-200">
          {!selected ? (
            <div className="p-12 text-center text-gray-400">
              <Mail className="h-10 w-10 mx-auto mb-3 opacity-40" />
              <p className="text-sm">Select a message to view details</p>
            </div>
          ) : (
            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-gray-900">{selected.name || 'Anonymous'}</p>
                  <a href={`mailto:${selected.email}`} className="text-xs text-brand-blue hover:underline">{selected.email}</a>
                  {selected.phone && <p className="text-xs text-gray-500 mt-0.5">{selected.phone}</p>}
                </div>
                <div className="flex gap-1">
                  {selected.status !== 'replied' && (
                    <button
                      onClick={() => markStatus(selected.id, 'replied')}
                      disabled={busyId === selected.id}
                      className="p-2 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg disabled:opacity-40"
                      title="Mark as replied"
                    >
                      <CheckCircle className="h-4 w-4" />
                    </button>
                  )}
                  <a
                    href={`mailto:${selected.email}?subject=Re: ${encodeURIComponent(selected.subject || 'Your message')}`}
                    className="p-2 text-gray-400 hover:text-brand-blue hover:bg-blue-50 rounded-lg"
                    title="Reply via email"
                  >
                    <Reply className="h-4 w-4" />
                  </a>
                  <button
                    onClick={() => handleDelete(selected.id)}
                    disabled={busyId === selected.id}
                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg disabled:opacity-40"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <span className={`px-2 py-0.5 rounded-full border font-medium capitalize ${
                  selected.status === 'new'     ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                  selected.status === 'read'    ? 'bg-blue-50 text-blue-700 border-blue-200' :
                                                   'bg-green-50 text-green-700 border-green-200'
                }`}>
                  {selected.status}
                </span>
                {selected.offline && (
                  <span className="px-2 py-0.5 rounded-full border font-medium bg-amber-50 text-amber-700 border-amber-200 flex items-center gap-1">
                    <Clock className="h-3 w-3" /> Offline
                  </span>
                )}
                <span className="text-gray-400">{new Date(selected.createdAt).toLocaleString()}</span>
              </div>

              {selected.subject && (
                <div>
                  <p className="text-[11px] text-gray-400 uppercase tracking-wide mb-0.5">Subject</p>
                  <p className="text-sm font-medium text-gray-900">{selected.subject}</p>
                </div>
              )}

              <div>
                <p className="text-[11px] text-gray-400 uppercase tracking-wide mb-1">Message</p>
                <p className="text-sm text-gray-700 whitespace-pre-wrap bg-gray-50 border border-gray-100 rounded-lg p-3">
                  {selected.message}
                </p>
              </div>

              {selected.orderId && (
                <div>
                  <p className="text-[11px] text-gray-400 uppercase tracking-wide mb-0.5">Order ID</p>
                  <p className="text-xs font-mono text-gray-700">{selected.orderId}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
