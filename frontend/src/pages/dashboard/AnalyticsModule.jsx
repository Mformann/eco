import { useState, useEffect, useCallback } from 'react';
import {
  BarChart3, Users, Eye, TrendingUp, ChevronLeft, ChevronRight,
  Globe, User as UserIcon, X,
} from 'lucide-react';
import {
  getAnalyticsSummary, getAnalyticsEvents,
  getAnalyticsByIp, getAnalyticsByUser, getSessionTimeline,
} from '../../api/analytics.js';
import usePageTitle from '../../hooks/usePageTitle';
import Modal from '../../components/ui/Modal';

const SOURCE_COLORS = {
  google: 'bg-blue-100 text-blue-700',
  facebook: 'bg-indigo-100 text-indigo-700',
  instagram: 'bg-pink-100 text-pink-700',
  linkedin: 'bg-sky-100 text-sky-700',
  twitter: 'bg-cyan-100 text-cyan-700',
  direct: 'bg-green-100 text-green-700',
  referral: 'bg-orange-100 text-orange-700',
};

function SourceBadge({ source }) {
  const cls = SOURCE_COLORS[source] || 'bg-gray-100 text-gray-600';
  return (
    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full capitalize ${cls}`}>
      {source || 'unknown'}
    </span>
  );
}

function timeAgo(date) {
  const s = Math.floor((Date.now() - new Date(date)) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(date).toLocaleDateString();
}

// Summarize UA into a compact label
function uaLabel(ua) {
  if (!ua) return '—';
  if (/iPhone|iPad|iPod/.test(ua)) return 'iOS';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Mac OS X/.test(ua)) return 'macOS';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Other';
}

const TABS = [
  { key: 'overview',  label: 'Overview' },
  { key: 'by-ip',     label: 'By IP' },
  { key: 'by-user',   label: 'By Customer' },
  { key: 'events',    label: 'Event Log' },
];

export default function AnalyticsModule() {
  usePageTitle('Analytics');
  const [tab, setTab] = useState('overview');
  const [summary, setSummary] = useState(null);
  const [eventsData, setEventsData] = useState(null);
  const [byIpData, setByIpData] = useState(null);
  const [byUserData, setByUserData] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [tabLoading, setTabLoading] = useState(false);
  const [error, setError] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sessionModal, setSessionModal] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(false);

  const dateParams = { ...(dateFrom && { from: dateFrom }), ...(dateTo && { to: dateTo }) };

  const fetchSummary = useCallback(async (params) => {
    try {
      const data = await getAnalyticsSummary(params);
      setSummary(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchEvents = useCallback(async (p, params) => {
    setTabLoading(true);
    try {
      const data = await getAnalyticsEvents({ page: p, ...params });
      setEventsData(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load events');
    } finally {
      setTabLoading(false);
    }
  }, []);

  const fetchByIp = useCallback(async (p, params) => {
    setTabLoading(true);
    try {
      const data = await getAnalyticsByIp({ page: p, ...params });
      setByIpData(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load IP analytics');
    } finally {
      setTabLoading(false);
    }
  }, []);

  const fetchByUser = useCallback(async (p, params) => {
    setTabLoading(true);
    try {
      const data = await getAnalyticsByUser({ page: p, ...params });
      setByUserData(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load customer analytics');
    } finally {
      setTabLoading(false);
    }
  }, []);

  useEffect(() => { fetchSummary(dateParams); }, [dateFrom, dateTo, fetchSummary]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setPage(1);
    if (tab === 'events')  fetchEvents(1, dateParams);
    if (tab === 'by-ip')   fetchByIp(1, dateParams);
    if (tab === 'by-user') fetchByUser(1, dateParams);
  }, [tab, dateFrom, dateTo, fetchEvents, fetchByIp, fetchByUser]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (page === 1) return; // initial page is fetched by the tab-change effect above
    if (tab === 'events')  fetchEvents(page, dateParams);
    if (tab === 'by-ip')   fetchByIp(page, dateParams);
    if (tab === 'by-user') fetchByUser(page, dateParams);
  }, [page, tab, fetchEvents, fetchByIp, fetchByUser]); // eslint-disable-line react-hooks/exhaustive-deps

  async function openSession(sessionId) {
    setSessionLoading(true);
    setSessionModal({ sessionId });
    try {
      const data = await getSessionTimeline(sessionId);
      setSessionModal(data);
    } catch (err) {
      setSessionModal({ sessionId, error: err.response?.data?.error || 'Failed to load session' });
    } finally {
      setSessionLoading(false);
    }
  }

  function clearDates() {
    setDateFrom('');
    setDateTo('');
  }

  if (loading) {
    return (
      <div className="flex justify-center py-32">
        <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  const topSource = summary?.topSources?.[0]?.source || '—';
  const activePager =
    tab === 'events'  ? eventsData :
    tab === 'by-ip'   ? byIpData   :
    tab === 'by-user' ? byUserData : null;

  return (
    <div>
      <div className="mb-6 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Analytics</h1>
          <p className="text-gray-500 text-sm mt-1">Visitor traffic, IP drill-down, and customer activity</p>
        </div>
        <div className="flex items-end gap-2">
          <div>
            <label className="block text-[11px] text-gray-500 mb-1">From</label>
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg" />
          </div>
          <div>
            <label className="block text-[11px] text-gray-500 mb-1">To</label>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg" />
          </div>
          {(dateFrom || dateTo) && (
            <button onClick={clearDates} className="p-1.5 text-gray-400 hover:text-gray-600" title="Clear date range">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4 flex items-center justify-between">
          <p className="text-sm text-red-600">{error}</p>
          <button onClick={() => setError('')} className="text-red-400 hover:text-red-600 text-xs font-medium">Dismiss</button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-gray-200 overflow-x-auto">
        {TABS.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-3 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${
              tab === t.key ? 'border-brand-blue text-brand-blue' : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {tab === 'overview' && summary && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              { icon: Eye,         label: 'Page Views',      value: summary.totalPageViews ?? summary.totalViews ?? 0, color: 'text-brand-blue',  bg: 'bg-blue-50' },
              { icon: BarChart3,   label: 'Product Views',   value: summary.totalProductViews ?? 0, color: 'text-purple-600', bg: 'bg-purple-50' },
              { icon: Users,       label: 'Unique Sessions', value: summary.uniqueSessions ?? 0,    color: 'text-green-600',  bg: 'bg-green-50' },
              { icon: Globe,       label: 'Unique IPs',      value: summary.uniqueIps ?? 0,         color: 'text-teal-600',   bg: 'bg-teal-50' },
              { icon: TrendingUp,  label: 'Top Source',      value: topSource,                       color: 'text-orange-600', bg: 'bg-orange-50' },
            ].map(({ icon: Icon, label, value, color, bg }) => (
              <div key={label} className="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4">
                <div className={`p-3 rounded-xl ${bg}`}>
                  <Icon className={`h-5 w-5 ${color}`} />
                </div>
                <div>
                  <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">{label}</p>
                  <p className={`text-2xl font-bold capitalize ${color}`}>{value}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-brand-blue" /> Traffic Sources
              </h3>
              {!summary.topSources?.length ? (
                <p className="text-gray-400 text-sm text-center py-6">No data yet</p>
              ) : (
                <div className="space-y-3">
                  {summary.topSources.map(({ source, count = 0 }) => {
                    const pct = summary.totalViews > 0 ? Math.round((count / summary.totalViews) * 100) : 0;
                    return (
                      <div key={source}>
                        <div className="flex items-center justify-between mb-1">
                          <SourceBadge source={source} />
                          <span className="text-sm font-semibold text-gray-700">{count} <span className="text-gray-400 font-normal text-xs">({pct}%)</span></span>
                        </div>
                        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div className="h-full bg-brand-blue rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h3 className="font-semibold text-gray-900 mb-4">Top Search Keywords</h3>
              {!summary.topKeywords?.length ? (
                <p className="text-gray-400 text-sm text-center py-6">No keyword data yet.<br /><span className="text-xs">Keywords are captured when visitors arrive via Google search.</span></p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-400 text-xs uppercase border-b border-gray-100">
                      <th className="pb-2">Keyword</th>
                      <th className="pb-2 text-right">Views</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.topKeywords.map(({ keyword, count = 0 }) => (
                      <tr key={keyword} className="border-b border-gray-50 last:border-0">
                        <td className="py-2 text-gray-700 truncate max-w-[140px]" title={keyword}>{keyword}</td>
                        <td className="py-2 text-right font-semibold text-brand-blue">{count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h3 className="font-semibold text-gray-900 mb-4">Most Viewed Products</h3>
              {!summary.topProducts?.length ? (
                <p className="text-gray-400 text-sm text-center py-6">No product views yet</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-400 text-xs uppercase border-b border-gray-100">
                      <th className="pb-2">Product</th>
                      <th className="pb-2 text-right">Views</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.topProducts.map(({ productId, productName, count = 0 }) => (
                      <tr key={productId} className="border-b border-gray-50 last:border-0">
                        <td className="py-2 text-gray-700 truncate max-w-[140px]" title={productName}>{productName}</td>
                        <td className="py-2 text-right font-semibold text-brand-blue">{count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="font-semibold text-gray-900">Recent Activity</h3>
              <span className="text-xs text-gray-400">{summary.uniqueUsers ?? 0} identified customers</span>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100 text-left text-gray-500">
                  <th className="px-5 py-3 font-medium">Time</th>
                  <th className="px-5 py-3 font-medium">Source</th>
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">IP</th>
                  <th className="px-5 py-3 font-medium">Product</th>
                </tr>
              </thead>
              <tbody>
                {!summary.recentEvents?.length ? (
                  <tr><td colSpan={5} className="px-5 py-10 text-center text-gray-400">No events recorded yet</td></tr>
                ) : summary.recentEvents.map(ev => (
                  <tr key={ev.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50 cursor-pointer" onClick={() => openSession(ev.sessionId)}>
                    <td className="px-5 py-3 text-gray-400 whitespace-nowrap">{timeAgo(ev.createdAt)}</td>
                    <td className="px-5 py-3"><SourceBadge source={ev.source} /></td>
                    <td className="px-5 py-3 text-gray-700 max-w-[180px] truncate">{ev.user?.name || <span className="text-gray-300">guest</span>}</td>
                    <td className="px-5 py-3 text-gray-400 font-mono text-xs">{ev.ipAddress || '—'}</td>
                    <td className="px-5 py-3 text-gray-700 max-w-[200px] truncate">{ev.productName || <span className="text-gray-300">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* By IP Tab */}
      {tab === 'by-ip' && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100 text-left text-gray-500">
                <th className="px-5 py-3 font-medium">IP Address</th>
                <th className="px-5 py-3 font-medium">Events</th>
                <th className="px-5 py-3 font-medium">Sessions</th>
                <th className="px-5 py-3 font-medium">Customers</th>
                <th className="px-5 py-3 font-medium">Last Seen</th>
              </tr>
            </thead>
            <tbody>
              {tabLoading ? (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-gray-400">Loading…</td></tr>
              ) : byIpData?.rows?.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-gray-400">No IP data in range</td></tr>
              ) : byIpData?.rows?.map(row => (
                <tr key={row.ipAddress} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                  <td className="px-5 py-3 font-mono text-gray-800">{row.ipAddress}</td>
                  <td className="px-5 py-3 font-semibold text-brand-blue">{row.events}</td>
                  <td className="px-5 py-3 text-gray-600">{row.sessions}</td>
                  <td className="px-5 py-3">
                    {row.users.length === 0 ? (
                      <span className="text-gray-300 text-xs">guest only</span>
                    ) : (
                      <div className="flex flex-col gap-0.5">
                        {row.users.map(u => (
                          <span key={u.id} className="text-xs text-gray-600">{u.name} <span className="text-gray-400">({u.email})</span></span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-5 py-3 text-gray-400 whitespace-nowrap">{timeAgo(row.lastSeen)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager data={activePager} page={page} setPage={setPage} />
        </div>
      )}

      {/* By Customer Tab */}
      {tab === 'by-user' && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100 text-left text-gray-500">
                <th className="px-5 py-3 font-medium">Customer</th>
                <th className="px-5 py-3 font-medium">Events</th>
                <th className="px-5 py-3 font-medium">Sessions</th>
                <th className="px-5 py-3 font-medium">Role</th>
                <th className="px-5 py-3 font-medium">Last Seen</th>
              </tr>
            </thead>
            <tbody>
              {tabLoading ? (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-gray-400">Loading…</td></tr>
              ) : byUserData?.rows?.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-gray-400">No identified customers in range</td></tr>
              ) : byUserData?.rows?.map(row => (
                <tr key={row.user.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                  <td className="px-5 py-3">
                    <p className="font-medium text-gray-900">{row.user.name}</p>
                    <p className="text-xs text-gray-400">{row.user.email}</p>
                  </td>
                  <td className="px-5 py-3 font-semibold text-brand-blue">{row.events}</td>
                  <td className="px-5 py-3 text-gray-600">{row.sessions}</td>
                  <td className="px-5 py-3 text-xs text-gray-500 capitalize">{row.user.role || '—'}</td>
                  <td className="px-5 py-3 text-gray-400 whitespace-nowrap">{timeAgo(row.lastSeen)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager data={activePager} page={page} setPage={setPage} />
        </div>
      )}

      {/* Events Tab */}
      {tab === 'events' && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100 text-left text-gray-500">
                <th className="px-5 py-3 font-medium">Time</th>
                <th className="px-5 py-3 font-medium">Source</th>
                <th className="px-5 py-3 font-medium">Medium</th>
                <th className="px-5 py-3 font-medium">Customer</th>
                <th className="px-5 py-3 font-medium">IP</th>
                <th className="px-5 py-3 font-medium">Device</th>
                <th className="px-5 py-3 font-medium">Product</th>
                <th className="px-5 py-3 font-medium">Session</th>
              </tr>
            </thead>
            <tbody>
              {tabLoading ? (
                <tr><td colSpan={8} className="px-5 py-10 text-center text-gray-400">Loading…</td></tr>
              ) : eventsData?.events?.length === 0 ? (
                <tr><td colSpan={8} className="px-5 py-10 text-center text-gray-400">No events in range</td></tr>
              ) : eventsData?.events?.map(ev => (
                <tr key={ev.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50 cursor-pointer" onClick={() => openSession(ev.sessionId)}>
                  <td className="px-5 py-3 text-gray-400 whitespace-nowrap text-xs">{new Date(ev.createdAt).toLocaleString()}</td>
                  <td className="px-5 py-3"><SourceBadge source={ev.source} /></td>
                  <td className="px-5 py-3 text-gray-500 capitalize">{ev.medium || '—'}</td>
                  <td className="px-5 py-3 text-gray-700 max-w-[140px] truncate">{ev.user?.name || <span className="text-gray-300">guest</span>}</td>
                  <td className="px-5 py-3 text-gray-400 font-mono text-xs">{ev.ipAddress || '—'}</td>
                  <td className="px-5 py-3 text-gray-500 text-xs">{uaLabel(ev.userAgent)}</td>
                  <td className="px-5 py-3 text-gray-700 max-w-[180px] truncate">{ev.productName || '—'}</td>
                  <td className="px-5 py-3 text-gray-300 font-mono text-xs">{ev.sessionId.slice(0, 8)}…</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager data={activePager} page={page} setPage={setPage} />
        </div>
      )}

      {/* Session timeline modal */}
      {sessionModal && (
        <Modal isOpen={true} title="Session Timeline" onClose={() => setSessionModal(null)}>
          {sessionLoading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin h-6 w-6 border-2 border-brand-blue border-t-transparent rounded-full" />
            </div>
          ) : sessionModal.error ? (
            <p className="text-sm text-red-600">{sessionModal.error}</p>
          ) : sessionModal.events ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs bg-gray-50 rounded-lg p-3">
                <div><span className="text-gray-400">Session:</span> <span className="font-mono text-gray-700">{sessionModal.sessionId.slice(0, 12)}…</span></div>
                <div><span className="text-gray-400">IP:</span> <span className="font-mono text-gray-700">{sessionModal.ipAddress || '—'}</span></div>
                <div>
                  <span className="text-gray-400">Customer:</span>{' '}
                  {sessionModal.user
                    ? <span className="inline-flex items-center gap-1 text-gray-700"><UserIcon className="h-3 w-3" />{sessionModal.user.name}</span>
                    : <span className="text-gray-400">guest</span>}
                </div>
                <div><span className="text-gray-400">Device:</span> <span className="text-gray-700">{uaLabel(sessionModal.userAgent)}</span></div>
                <div><span className="text-gray-400">First seen:</span> <span className="text-gray-700">{new Date(sessionModal.firstSeen).toLocaleString()}</span></div>
                <div><span className="text-gray-400">Events:</span> <span className="font-semibold text-gray-700">{sessionModal.eventCount}</span></div>
              </div>
              <div className="border border-gray-100 rounded-lg divide-y divide-gray-50 max-h-80 overflow-y-auto">
                {sessionModal.events.map(ev => (
                  <div key={ev.id} className="px-3 py-2 flex items-center gap-3 text-xs hover:bg-gray-50">
                    <span className="text-gray-400 font-mono whitespace-nowrap">{new Date(ev.createdAt).toLocaleTimeString()}</span>
                    <SourceBadge source={ev.source} />
                    <span className="text-gray-600 truncate flex-1">{ev.productName || ev.page || ev.referrer || '—'}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </Modal>
      )}
    </div>
  );
}

function Pager({ data, page, setPage }) {
  if (!data || data.pages <= 1) return null;
  return (
    <div className="flex items-center justify-between px-5 py-3 border-t border-gray-100 bg-gray-50">
      <p className="text-xs text-gray-500">Page {data.page} of {data.pages} · {data.total} rows</p>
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
  );
}
