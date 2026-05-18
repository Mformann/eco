import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  MessageCircle, X, ChevronLeft, HelpCircle, Package, Mail,
  Send, Clock, CheckCircle, AlertCircle,
} from 'lucide-react';
import { getBotStatus, submitSupportMessage, lookupOrderStatus } from '../../api/support.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { getItem, setItem } from '../../lib/storage.js';

const WIDGET_OPEN_KEY = 'pack_support_open';

// Routes where the widget should stay hidden (admin surfaces, auth flows)
const HIDDEN_PATHS = [
  /^\/admin\/login/,
  /^\/dashboard/,
  /^\/login/,
  /^\/register/,
  /^\/verify-email/,
  /^\/forgot-password/,
  /^\/reset-password/,
];

function safeParseJson(str, fallback) {
  try { return JSON.parse(str); } catch { return fallback; }
}

function readInitialOpen() {
  try { return getItem(WIDGET_OPEN_KEY) === '1'; } catch { return false; }
}

export default function SupportWidget() {
  const location = useLocation();
  const { user } = useAuth();
  const [open, setOpen] = useState(readInitialOpen);
  const [status, setStatus] = useState(null);
  const [view, setView] = useState('menu'); // menu | faq | order-status | contact | done
  const [doneMessage, setDoneMessage] = useState('');
  const panelRef = useRef(null);

  // Hide on admin/auth routes
  const hidden = HIDDEN_PATHS.some(re => re.test(location.pathname));

  useEffect(() => {
    if (hidden) return;
    getBotStatus()
      .then(setStatus)
      .catch(() => setStatus(null));
  }, [hidden]);

  useEffect(() => {
    try { setItem(WIDGET_OPEN_KEY, open ? '1' : '0'); } catch { /* ignore */ }
  }, [open]);

  // Keyboard: Esc closes; focus trap handled by Modal when used inside panel
  useEffect(() => {
    if (!open) return;
    function onKey(e) { if (e.key === 'Escape') setOpen(false); }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (hidden) return null;
  if (!status) return null;
  if (status.enabled === false) return null;

  const faqItems = safeParseJson(status.faqItems || '[]', []);
  const extraOptions = safeParseJson(status.menuOptions || '[]', []);
  const online = !!status.online;

  function goBack() {
    setView('menu');
    setDoneMessage('');
  }

  function goDone(msg) {
    setDoneMessage(msg);
    setView('done');
  }

  return (
    <>
      {/* Floating launcher */}
      <button
        onClick={() => setOpen(o => !o)}
        aria-label={open ? 'Close support widget' : 'Open support widget'}
        data-testid="support-widget-launcher"
        className="fixed bottom-4 right-4 z-40 h-14 w-14 rounded-full bg-brand-blue text-white shadow-lg shadow-brand-blue/30 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform"
        style={{ backgroundColor: 'rgb(var(--theme-primary-rgb, 30, 58, 138))' }}
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
        {!open && (
          <span data-testid={`support-widget-status-${online ? 'online' : 'offline'}`} className={`absolute top-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-white ${online ? 'bg-green-500' : 'bg-gray-400'}`} />
        )}
      </button>

      {/* Panel */}
      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Support chat"
          aria-modal="false"
          data-testid="support-widget-panel"
          className="fixed bottom-20 right-4 z-40 w-[22rem] max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden flex flex-col"
          style={{ maxHeight: 'calc(100vh - 7rem)' }}
        >
          {/* Header */}
          <div
            className="px-4 py-3 text-white flex items-center gap-3"
            style={{ backgroundColor: 'rgb(var(--theme-primary-rgb, 30, 58, 138))' }}
          >
            {view !== 'menu' ? (
              <button onClick={goBack} className="p-1 rounded hover:bg-white/10" aria-label="Back">
                <ChevronLeft className="h-4 w-4" />
              </button>
            ) : (
              <MessageCircle className="h-5 w-5" />
            )}
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm">Support</p>
              <p className="text-[11px] opacity-80 flex items-center gap-1">
                <span className={`h-2 w-2 rounded-full ${online ? 'bg-green-400' : 'bg-gray-300'}`} />
                {online ? 'Agents online' : `Agents offline${status.businessHours ? ` · ${status.businessHours}` : ''}`}
              </p>
            </div>
            <button onClick={() => setOpen(false)} className="p-1 rounded hover:bg-white/10" aria-label="Close">
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto">
            {view === 'menu' && <MenuView status={status} user={user} extraOptions={extraOptions} setView={setView} />}
            {view === 'faq' && <FaqView items={faqItems} />}
            {view === 'order-status' && (
              <OrderStatusView
                initialEmail={user?.email || ''}
                onDone={(msg) => goDone(msg)}
              />
            )}
            {view === 'contact' && (
              <ContactView
                online={online}
                sessionId={safeGetSessionId()}
                user={user}
                businessHours={status.businessHours}
                onDone={(msg) => goDone(msg)}
              />
            )}
            {view === 'done' && (
              <div data-testid="support-done-view" className="p-6 text-center space-y-3">
                <CheckCircle className="h-12 w-12 text-green-500 mx-auto" />
                <p className="text-sm text-gray-800 font-medium">Done!</p>
                <p data-testid="support-done-message" className="text-sm text-gray-500 whitespace-pre-wrap">{doneMessage}</p>
                <button onClick={goBack} className="text-xs text-brand-blue font-semibold hover:underline">Back to menu</button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function MenuView({ status, user, extraOptions, setView }) {
  return (
    <div className="p-4 space-y-3">
      <p className="text-sm text-gray-800">
        {status.greeting || 'Hi! How can we help today?'}
        {user?.name ? <span className="text-gray-500"> {user.name.split(' ')[0]}!</span> : null}
      </p>

      <button onClick={() => setView('order-status')} data-testid="support-menu-order-status" className="w-full flex items-center gap-3 p-3 border border-gray-200 rounded-xl hover:border-brand-blue hover:bg-blue-50/50 transition-colors text-left">
        <Package className="h-5 w-5 text-brand-blue flex-shrink-0" />
        <div>
          <p className="text-sm font-medium text-gray-900">Check order status</p>
          <p className="text-xs text-gray-500">Look up an order using your order ID + email</p>
        </div>
      </button>

      <button onClick={() => setView('faq')} data-testid="support-menu-faq" className="w-full flex items-center gap-3 p-3 border border-gray-200 rounded-xl hover:border-brand-blue hover:bg-blue-50/50 transition-colors text-left">
        <HelpCircle className="h-5 w-5 text-brand-blue flex-shrink-0" />
        <div>
          <p className="text-sm font-medium text-gray-900">Browse FAQs</p>
          <p className="text-xs text-gray-500">Common questions about orders, shipping, returns</p>
        </div>
      </button>

      <button onClick={() => setView('contact')} data-testid="support-menu-contact" className="w-full flex items-center gap-3 p-3 border border-gray-200 rounded-xl hover:border-brand-blue hover:bg-blue-50/50 transition-colors text-left">
        <Mail className="h-5 w-5 text-brand-blue flex-shrink-0" />
        <div>
          <p className="text-sm font-medium text-gray-900">Talk to support</p>
          <p className="text-xs text-gray-500">{status.online ? 'Send us a message — we reply fast' : 'Leave a message — we reply during business hours'}</p>
        </div>
      </button>

      {extraOptions.filter(o => o && o.label).map((opt, i) => (
        <a
          key={opt.id || `extra-${i}`}
          href={opt.type === 'link' ? (opt.payload || '#') : '#'}
          onClick={(e) => { if (opt.type !== 'link') { e.preventDefault(); if (opt.type === 'faq') setView('faq'); else if (opt.type === 'order-status') setView('order-status'); else if (opt.type === 'contact') setView('contact'); } }}
          className="block p-3 border border-gray-200 rounded-xl hover:border-brand-blue hover:bg-blue-50/50 transition-colors text-sm text-gray-900"
        >
          {opt.label}
        </a>
      ))}
    </div>
  );
}

function FaqView({ items }) {
  const [openIdx, setOpenIdx] = useState(null);
  if (items.length === 0) {
    return <p className="p-6 text-center text-gray-400 text-sm">No FAQs available yet.</p>;
  }
  return (
    <div className="p-4 space-y-2">
      {items.map((f, i) => (
        <div key={i} className="border border-gray-200 rounded-xl overflow-hidden">
          <button
            onClick={() => setOpenIdx(o => (o === i ? null : i))}
            className="w-full px-3 py-2.5 text-left text-sm font-medium text-gray-900 hover:bg-gray-50 flex items-center justify-between"
          >
            <span>{f.question}</span>
            <span className="text-gray-400 text-xs">{openIdx === i ? '−' : '+'}</span>
          </button>
          {openIdx === i && (
            <div className="px-3 py-2.5 text-sm text-gray-600 border-t border-gray-100 whitespace-pre-wrap">
              {f.answer}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function OrderStatusView({ initialEmail, onDone }) {
  const [orderId, setOrderId] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setResult(null);
    setSubmitting(true);
    try {
      const data = await lookupOrderStatus(orderId.trim(), email.trim());
      setResult(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Lookup failed');
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <div className="p-4 space-y-3" data-testid="support-order-result">
        <div className="p-3 bg-gray-50 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500 uppercase tracking-wide">Order</span>
            <span className="font-mono text-xs text-gray-700">{result.id.slice(0, 12)}…</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500">Status</span>
            <span data-testid="support-order-result-status" className="text-sm font-semibold capitalize text-brand-blue">{result.status}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500">Placed</span>
            <span className="text-xs text-gray-700">{new Date(result.createdAt).toLocaleDateString()}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500">Total</span>
            <span className="text-sm font-semibold text-gray-900">
              {result.currency === 'INR' ? '\u20B9' : '$'}{Number(result.total || 0).toLocaleString('en-IN')}
            </span>
          </div>
        </div>
        {result.items?.length > 0 && (
          <div>
            <p className="text-xs text-gray-500 mb-1 uppercase tracking-wide">Items</p>
            <ul className="text-sm text-gray-700 space-y-1">
              {result.items.map((it, i) => (
                <li key={i} className="flex justify-between">
                  <span className="truncate">{it.name}</span>
                  <span className="text-gray-400 ml-2">×{it.quantity}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <button
          onClick={() => onDone('Let us know if we can help with anything else.')}
          data-testid="support-order-result-done"
          className="w-full py-2 text-xs text-gray-500 hover:text-gray-700"
        >
          Done
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="p-4 space-y-3">
      <p className="text-xs text-gray-500">We&apos;ll look up the order using the ID + the email on the order.</p>
      <div>
        <label className="block text-xs font-medium text-gray-700 mb-1">Order ID</label>
        <input
          value={orderId}
          onChange={e => setOrderId(e.target.value)}
          placeholder="ord-..."
          required
          data-testid="support-order-id"
          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-700 mb-1">Email on the order</label>
        <input
          type="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          placeholder="you@example.com"
          required
          data-testid="support-order-email"
          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
        />
      </div>
      {error && <p data-testid="support-order-error" className="text-xs text-red-600 flex items-center gap-1"><AlertCircle className="h-3 w-3" />{error}</p>}
      <button
        type="submit"
        disabled={submitting}
        data-testid="support-order-lookup-submit"
        className="w-full py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg disabled:opacity-50"
        style={{ backgroundColor: 'rgb(var(--theme-primary-rgb, 30, 58, 138))' }}
      >
        {submitting ? 'Looking up…' : 'Check status'}
      </button>
    </form>
  );
}

function ContactView({ online, sessionId, user, businessHours, onDone }) {
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (message.trim().length < 5) { setError('Message must be at least 5 characters'); return; }
    setSubmitting(true);
    try {
      const result = await submitSupportMessage({
        sessionId,
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim(),
        message: message.trim(),
      });
      onDone(result.confirmation || "We've received your message.");
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to send message');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="p-4 space-y-3" data-testid="support-contact-form">
      {!online && (
        <div data-testid="support-offline-banner" className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs">
          <Clock className="h-4 w-4 text-amber-600 flex-shrink-0" />
          <div>
            <p className="font-medium text-amber-900">Our team is offline.</p>
            <p className="text-amber-700">We&apos;ll reply by email{businessHours ? ` during business hours (${businessHours})` : ' when we are back'}.</p>
          </div>
        </div>
      )}

      <div>
        <label className="block text-xs font-medium text-gray-700 mb-1">Your name</label>
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Your name" data-testid="support-contact-name" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-700 mb-1">Email *</label>
        <input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" data-testid="support-contact-email" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-700 mb-1">Subject</label>
        <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Order question, shipping, etc." data-testid="support-contact-subject" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-700 mb-1">Message *</label>
        <textarea required rows={4} value={message} onChange={e => setMessage(e.target.value)} placeholder="How can we help?" data-testid="support-contact-message" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" />
      </div>
      {error && <p data-testid="support-contact-error" className="text-xs text-red-600 flex items-center gap-1"><AlertCircle className="h-3 w-3" />{error}</p>}
      <button
        type="submit"
        disabled={submitting}
        data-testid="support-contact-submit"
        className="w-full py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg disabled:opacity-50 flex items-center justify-center gap-2"
        style={{ backgroundColor: 'rgb(var(--theme-primary-rgb, 30, 58, 138))' }}
      >
        <Send className="h-4 w-4" />
        {submitting ? 'Sending…' : 'Send message'}
      </button>
    </form>
  );
}

function safeGetSessionId() {
  try { return sessionStorage.getItem('_pac_sid') || ''; } catch { return ''; }
}
