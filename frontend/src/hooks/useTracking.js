import { useRef, useCallback } from 'react';
import { trackEvent } from '../api/analytics';

const SESSION_ID_KEY = '_pac_sid';
const SESSION_CTX_KEY = '_pac_ctx';

function getSession(key) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}
function setSession(key, value) {
  try { sessionStorage.setItem(key, value); } catch { /* ignore */ }
}
function parseJSON(str, fallback = null) {
  try { return JSON.parse(str); } catch { return fallback; }
}

export function getOrCreateSessionId() {
  let sid = getSession(SESSION_ID_KEY);
  if (!sid) {
    sid = crypto.randomUUID();
    setSession(SESSION_ID_KEY, sid);
  }
  return sid;
}

function captureTrafficContext() {
  const cached = getSession(SESSION_CTX_KEY);
  if (cached) return parseJSON(cached, {});

  const params = new URLSearchParams(window.location.search);
  const ctx = { source: '', medium: '', campaign: '', keyword: '', referrer: '' };

  if (params.get('utm_source')) {
    ctx.source   = params.get('utm_source') || '';
    ctx.medium   = params.get('utm_medium') || '';
    ctx.campaign = params.get('utm_campaign') || '';
    ctx.keyword  = params.get('utm_term') || '';
  } else {
    const ref = document.referrer || '';
    ctx.referrer = ref.slice(0, 500);

    if (!ref) {
      ctx.source = 'direct';
    } else if (ref.includes('google.')) {
      ctx.source = 'google';
      ctx.medium = 'organic';
      try {
        ctx.keyword = new URL(ref).searchParams.get('q') || '';
      } catch { /* URL parse may fail for opaque referrers */ }
    } else if (ref.includes('facebook.') || ref.includes('fb.com')) {
      ctx.source = 'facebook';
      ctx.medium = 'social';
    } else if (ref.includes('instagram.')) {
      ctx.source = 'instagram';
      ctx.medium = 'social';
    } else if (ref.includes('linkedin.')) {
      ctx.source = 'linkedin';
      ctx.medium = 'social';
    } else if (ref.includes('twitter.') || ref.includes('t.co')) {
      ctx.source = 'twitter';
      ctx.medium = 'social';
    } else {
      ctx.source = 'referral';
    }
  }

  setSession(SESSION_CTX_KEY, JSON.stringify(ctx));
  return ctx;
}

export function useTracking() {
  // Tracks which products / pages have been recorded in this React component lifecycle
  // (prevents double-fires from React StrictMode or rapid re-renders)
  const tracked = useRef(new Set());

  const trackProductView = useCallback((productId, productName) => {
    if (!productId) return;
    if (tracked.current.has(productId)) return;
    tracked.current.add(productId);

    const sessionId = getOrCreateSessionId();
    const ctx = captureTrafficContext();
    trackEvent({ sessionId, ...ctx, productId, productName });
  }, []);

  const trackPageView = useCallback((page) => {
    const key = `page:${page}`;
    if (tracked.current.has(key)) return;
    tracked.current.add(key);

    const sessionId = getOrCreateSessionId();
    const ctx = captureTrafficContext();
    trackEvent({ sessionId, ...ctx, page });
  }, []);

  return { trackProductView, trackPageView };
}
