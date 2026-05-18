// PR #146 — Analytics per-IP + per-customer linkage.

import { test, expect } from '@playwright/test';
import { registerCustomer, apiAsAdmin } from '../../fixtures/api.js';

test.describe('Analytics per-IP', () => {
  test('guest track event stores ipAddress + userAgent, userId=null', async ({ request }) => {
    const sessionId = `e2e-guest-${Date.now()}`;
    const trackRes = await request.post('http://localhost:3001/api/analytics/track', {
      data: { sessionId, source: 'e2e-test', page: '/' },
      headers: { 'User-Agent': 'PlaywrightE2E/1.0' },
    });
    expect(trackRes.status()).toBe(204);

    const { ctx: admin } = await apiAsAdmin();
    try {
      const eventsRes = await admin.get('/api/analytics/events?page=1&limit=50');
      const data = await eventsRes.json();
      const ev = data.events.find((e) => e.sessionId === sessionId);
      expect(ev).toBeTruthy();
      expect(ev.ipAddress.length).toBeGreaterThan(0);
      expect(ev.userAgent).toContain('PlaywrightE2E');
      expect(ev.userId).toBeNull();
    } finally {
      await admin.dispose();
    }
  });

  test('POST /analytics/attach backfills userId onto prior anonymous events', async ({ request }) => {
    const sessionId = `e2e-attach-${Date.now()}`;
    // Anonymous event first
    await request.post('http://localhost:3001/api/analytics/track', {
      data: { sessionId, source: 'e2e', page: '/' },
    });

    const customer = await registerCustomer('analy');
    try {
      const attachRes = await customer.api.post('/api/analytics/attach', {
        data: { sessionId },
      });
      expect(attachRes.ok()).toBeTruthy();
      const body = await attachRes.json();
      expect(body.linked).toBeGreaterThanOrEqual(1);

      const { ctx: admin } = await apiAsAdmin();
      try {
        const eventsRes = await admin.get(`/api/analytics/events?page=1&limit=100`);
        const data = await eventsRes.json();
        const linkedEvent = data.events.find((e) => e.sessionId === sessionId);
        expect(linkedEvent).toBeTruthy();
        expect(linkedEvent.userId).toBe(customer.userId);
      } finally {
        await admin.dispose();
      }
    } finally {
      await customer.api.dispose();
    }
  });

  test('by-ip drill-down returns aggregated rows', async ({ request }) => {
    // Seed a few tracked events for a known session
    const sessionId = `e2e-byip-${Date.now()}`;
    for (let i = 0; i < 3; i++) {
      await request.post('http://localhost:3001/api/analytics/track', {
        data: { sessionId, source: 'e2e', page: `/test-${i}` },
      });
    }

    const { ctx: admin } = await apiAsAdmin();
    try {
      const byIpRes = await admin.get('/api/analytics/by-ip?page=1&limit=50');
      expect(byIpRes.ok()).toBeTruthy();
      const data = await byIpRes.json();
      expect(Array.isArray(data.rows)).toBeTruthy();
      expect(data.rows.length).toBeGreaterThan(0);

      const rowWithEvents = data.rows[0];
      expect(rowWithEvents).toHaveProperty('ipAddress');
      expect(rowWithEvents).toHaveProperty('events');
      expect(rowWithEvents).toHaveProperty('sessions');
      expect(rowWithEvents).toHaveProperty('users');
    } finally {
      await admin.dispose();
    }
  });

  test('session timeline endpoint returns events for a sessionId', async ({ request }) => {
    const sessionId = `e2e-session-${Date.now()}`;
    await request.post('http://localhost:3001/api/analytics/track', {
      data: { sessionId, page: '/first', source: 'e2e' },
    });
    await request.post('http://localhost:3001/api/analytics/track', {
      data: { sessionId, productId: 'prod-1', productName: 'Heavy-Duty Corrugated Box', source: 'e2e' },
    });

    const { ctx: admin } = await apiAsAdmin();
    try {
      const timelineRes = await admin.get(`/api/analytics/sessions/${sessionId}`);
      expect(timelineRes.ok()).toBeTruthy();
      const body = await timelineRes.json();
      expect(body.sessionId).toBe(sessionId);
      expect(body.eventCount).toBe(2);
      expect(body.events).toHaveLength(2);
    } finally {
      await admin.dispose();
    }
  });
});
