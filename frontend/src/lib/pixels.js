/**
 * Marketing pixels loader + event emitter.
 *
 * - `installPixels(settings)` injects vendor scripts once per session when
 *   `settings.analyticsEnabled` is true and the corresponding ID is set.
 * - Event helpers (`trackViewContent`, `trackAddToCart`, `trackPurchase`)
 *   fire standard events to every installed vendor. They resolve per-product
 *   overrides at call time so individual SKUs can target a different pixel.
 *
 * Nothing here runs in non-browser environments, during development
 * (controlled by `settings.analyticsEnabled`), or when `window.navigator`
 * signals Do Not Track. Failures are swallowed — a broken pixel should
 * never crash the app.
 */

const installed = new Set();

function safeAppendScript(src, async = true) {
  if (typeof document === 'undefined') return;
  const s = document.createElement('script');
  s.src = src;
  s.async = async;
  document.head.appendChild(s);
}

function canTrack(settings) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (!settings || !settings.analyticsEnabled) return false;
  try { if (window.navigator?.doNotTrack === '1') return false; } catch { /* ignore */ }
  return true;
}

export function installPixels(settings) {
  if (!canTrack(settings)) return;

  // Meta Pixel
  if (settings.metaPixelId && !installed.has('meta')) {
    installed.add('meta');
    try {
      // Standard Meta snippet

      !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', settings.metaPixelId);
      window.fbq('track', 'PageView');

    } catch { /* swallow */ }
  }

  // Google Tag Manager
  if (settings.googleTagManagerId && !installed.has('gtm')) {
    installed.add('gtm');
    try {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
      safeAppendScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(settings.googleTagManagerId)}`);
    } catch { /* swallow */ }
  }

  // GA4
  if (settings.gaMeasurementId && !installed.has('ga4')) {
    installed.add('ga4');
    try {
      safeAppendScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(settings.gaMeasurementId)}`);
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      window.gtag('config', settings.gaMeasurementId);
    } catch { /* swallow */ }
  }

  // TikTok Pixel
  if (settings.tiktokPixelId && !installed.has('tiktok')) {
    installed.add('tiktok');
    try {

      !function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e};ttq.load=function(e,n){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};var o=document.createElement("script");o.type="text/javascript";o.async=!0;o.src=i+"?sdkid="+e+"&lib="+t;var a=document.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load(settings.tiktokPixelId);ttq.page();}(window, document, 'ttq');

    } catch { /* swallow */ }
  }

  // Pinterest Tag
  if (settings.pinterestTagId && !installed.has('pinterest')) {
    installed.add('pinterest');
    try {

      !function(e){if(!window.pintrk){window.pintrk=function(){window.pintrk.queue.push(Array.prototype.slice.call(arguments))};var n=window.pintrk;n.queue=[],n.version='3.0';var t=document.createElement('script');t.async=!0,t.src=e;var r=document.getElementsByTagName('script')[0];r.parentNode.insertBefore(t,r)}}('https://s.pinimg.com/ct/core.js');
      window.pintrk('load', settings.pinterestTagId);
      window.pintrk('page');

    } catch { /* swallow */ }
  }

  // Hotjar
  if (settings.hotjarSiteId && !installed.has('hotjar')) {
    installed.add('hotjar');
    try {

      (function(h,o,t,j,a,r){h.hj=h.hj||function(){(h.hj.q=h.hj.q||[]).push(arguments)};h._hjSettings={hjid:parseInt(settings.hotjarSiteId, 10),hjsv:6};a=o.getElementsByTagName('head')[0];r=o.createElement('script');r.async=1;r.src=t+h._hjSettings.hjid+j+h._hjSettings.hjsv;a.appendChild(r);})(window,document,'https://static.hotjar.com/c/hotjar-',".js?sv=");

    } catch { /* swallow */ }
  }

  // LinkedIn Insight Tag
  if (settings.linkedinInsightTagId && !installed.has('linkedin')) {
    installed.add('linkedin');
    try {
      window._linkedin_partner_id = settings.linkedinInsightTagId;
      window._linkedin_data_partner_ids = window._linkedin_data_partner_ids || [];
      window._linkedin_data_partner_ids.push(settings.linkedinInsightTagId);
      safeAppendScript('https://snap.licdn.com/li.lms-analytics/insight.min.js');
    } catch { /* swallow */ }
  }
}

function resolveIds(product, settings) {
  if (!product) {
    return {
      meta:    settings?.metaPixelId || '',
      ga:      settings?.gaMeasurementId || '',
      tiktok:  settings?.tiktokPixelId || '',
    };
  }
  return {
    meta:   product.metaPixelIdOverride   || settings?.metaPixelId      || '',
    ga:     product.gaMeasurementIdOverride || settings?.gaMeasurementId  || '',
    tiktok: product.tiktokPixelIdOverride || settings?.tiktokPixelId    || '',
  };
}

export function trackViewContent(product, settings) {
  if (!canTrack(settings) || !product) return;
  const ids = resolveIds(product, settings);
  const payload = {
    content_ids: [product.id],
    content_name: product.name,
    content_type: 'product',
    value: Number(product.basePrice) || 0,
    currency: 'INR',
  };
  try { if (ids.meta   && window.fbq) window.fbq('trackSingle', ids.meta, 'ViewContent', payload); } catch { /* swallow */ }
  try { if (ids.ga     && window.gtag) window.gtag('event', 'view_item', { items: [{ item_id: product.id, item_name: product.name, price: payload.value }], currency: 'INR' }); } catch { /* swallow */ }
  try { if (ids.tiktok && window.ttq) window.ttq.track('ViewContent', payload); } catch { /* swallow */ }
}

export function trackAddToCart(product, quantity, settings) {
  if (!canTrack(settings) || !product) return;
  const ids = resolveIds(product, settings);
  const value = (Number(product.basePrice) || 0) * (Number(quantity) || 1);
  const payload = {
    content_ids: [product.id],
    content_name: product.name,
    content_type: 'product',
    value,
    currency: 'INR',
    num_items: quantity,
  };
  try { if (ids.meta   && window.fbq) window.fbq('trackSingle', ids.meta, 'AddToCart', payload); } catch { /* swallow */ }
  try { if (ids.ga     && window.gtag) window.gtag('event', 'add_to_cart', { items: [{ item_id: product.id, item_name: product.name, quantity, price: Number(product.basePrice) || 0 }], currency: 'INR', value }); } catch { /* swallow */ }
  try { if (ids.tiktok && window.ttq) window.ttq.track('AddToCart', payload); } catch { /* swallow */ }
}

export function trackPurchase(order, settings) {
  if (!canTrack(settings) || !order) return;
  const ids = resolveIds(null, settings);
  const total = Number(order.totalAmount ?? order.amount) || 0;
  const items = (order.items || []).map(it => ({
    item_id: it.productId,
    item_name: it.productName,
    quantity: it.quantity,
    price: Number(it.unitPrice) || 0,
  }));
  try { if (ids.meta   && window.fbq) window.fbq('track', 'Purchase', { value: total, currency: order.currency || 'INR', content_ids: items.map(i => i.item_id), content_type: 'product' }); } catch { /* swallow */ }
  try { if (ids.ga     && window.gtag) window.gtag('event', 'purchase', { transaction_id: order.id, value: total, currency: order.currency || 'INR', items }); } catch { /* swallow */ }
  try { if (ids.tiktok && window.ttq) window.ttq.track('CompletePayment', { value: total, currency: order.currency || 'INR', content_ids: items.map(i => i.item_id) }); } catch { /* swallow */ }
  // Google Ads conversion pings
  if (settings.googleAdsConversionId && settings.googleAdsConversionLabel && window.gtag) {
    try {
      window.gtag('event', 'conversion', {
        send_to: `${settings.googleAdsConversionId}/${settings.googleAdsConversionLabel}`,
        value: total,
        currency: order.currency || 'INR',
        transaction_id: order.id,
      });
    } catch { /* swallow */ }
  }
}
