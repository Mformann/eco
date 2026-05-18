import express from 'express';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import { parsePagination } from '../lib/pagination.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';
import optionalAuth from '../middleware/optionalAuth.js';
import { analyticsLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();
const adminOnly = [requireAuth, requireRole('admin')];

// Helper: build { createdAt: { gte, lte } } filter from ?from=&to= query params
function buildDateFilter(query) {
  const filter = {};
  if (query.from) {
    const d = new Date(query.from);
    if (!isNaN(d.getTime())) filter.gte = d;
  }
  if (query.to) {
    const d = new Date(query.to);
    if (!isNaN(d.getTime())) {
      // Include the end day fully — push to end-of-day
      d.setHours(23, 59, 59, 999);
      filter.lte = d;
    }
  }
  return Object.keys(filter).length ? { createdAt: filter } : {};
}

// ─── POST /api/analytics/track — public, optional auth ─────────────────────

router.post('/track', analyticsLimiter, optionalAuth, async (req, res) => {
  try {
    const { sessionId, source, medium, campaign, keyword, referrer, page, productId, productName } = req.body;

    if (!sessionId) return res.status(400).json({ error: 'sessionId required' });

    // IP + UA are captured server-side — never trust client-supplied values
    const ipAddress = String(req.ip || '').slice(0, 100);
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 500);
    const userId = req.user?.id || null;

    await prisma.visitorEvent.create({
      data: {
        sessionId,
        source: source || '',
        medium: medium || '',
        campaign: campaign || '',
        keyword: keyword || '',
        referrer: (referrer || '').slice(0, 500),
        page: page || '',
        productId: productId || null,
        productName: productName || '',
        ipAddress,
        userAgent,
        userId,
      },
    });

    res.status(204).end();
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/analytics/attach — auth: backfill anonymous events on login ───

router.post('/attach', requireAuth, async (req, res) => {
  try {
    const { sessionId } = req.body;
    if (!sessionId) return res.status(400).json({ error: 'sessionId required' });

    const result = await prisma.visitorEvent.updateMany({
      where: { sessionId: String(sessionId), userId: null },
      data: { userId: req.user.id },
    });
    res.json({ linked: result.count });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/analytics/summary — admin only, optional ?from=&to= ────────────

router.get('/summary', adminOnly, async (req, res) => {
  try {
    const where = buildDateFilter(req.query);

    const [
      totalEvents,
      totalPageViews,
      totalProductViews,
      topSourcesRaw,
      topKeywordsRaw,
      topProductsRaw,
      uniqueSessionsRaw,
      uniqueIpsRaw,
      uniqueUsersRaw,
      recentEvents,
    ] = await Promise.all([
      prisma.visitorEvent.count({ where }),
      prisma.visitorEvent.count({ where: { ...where, page: { not: '' } } }),
      prisma.visitorEvent.count({ where: { ...where, productId: { not: null } } }),

      prisma.visitorEvent.groupBy({
        by: ['source'],
        where,
        _count: { id: true },
        orderBy: { _count: { id: 'desc' } },
        take: 10,
      }),

      prisma.visitorEvent.groupBy({
        by: ['keyword'],
        where: { ...where, keyword: { not: '' } },
        _count: { id: true },
        orderBy: { _count: { id: 'desc' } },
        take: 10,
      }),

      prisma.visitorEvent.groupBy({
        by: ['productId', 'productName'],
        where: { ...where, productId: { not: null } },
        _count: { id: true },
        orderBy: { _count: { id: 'desc' } },
        take: 10,
      }),

      // Raw SQL for DISTINCT — Prisma's groupBy doesn't support COUNT DISTINCT.
      // Date filters applied via parameterized fragments for safety.
      buildUniqueCountQuery('sessionId', where),
      buildUniqueCountQuery('ipAddress', where, { excludeEmpty: true }),
      buildUniqueCountQuery('userId',    where, { excludeNull: true }),

      prisma.visitorEvent.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: { user: { select: { id: true, name: true, email: true } } },
      }),
    ]);

    res.json({
      totalEvents,
      totalPageViews,
      totalProductViews,
      totalViews: totalEvents,
      uniqueSessions: Number(uniqueSessionsRaw?.[0]?.count ?? 0),
      uniqueIps:      Number(uniqueIpsRaw?.[0]?.count ?? 0),
      uniqueUsers:    Number(uniqueUsersRaw?.[0]?.count ?? 0),
      topSources: (topSourcesRaw || []).map(r => ({ source: r.source || 'unknown', count: r._count?.id ?? 0 })),
      topKeywords: (topKeywordsRaw || []).map(r => ({ keyword: r.keyword, count: r._count?.id ?? 0 })),
      topProducts: (topProductsRaw || []).map(r => ({ productId: r.productId, productName: r.productName, count: r._count?.id ?? 0 })),
      recentEvents: recentEvents || [],
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/analytics/events — admin, paginated, optional date filter ──────

router.get('/events', adminOnly, async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const where = buildDateFilter(req.query);

    const [events, total] = await Promise.all([
      prisma.visitorEvent.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: { user: { select: { id: true, name: true, email: true } } },
      }),
      prisma.visitorEvent.count({ where }),
    ]);

    res.json({ events, total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/analytics/by-ip — admin: aggregate per IP ──────────────────────

router.get('/by-ip', adminOnly, async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const dateWhere = buildDateFilter(req.query);

    const where = { ...dateWhere, ipAddress: { not: '' } };
    const groups = await prisma.visitorEvent.groupBy({
      by: ['ipAddress'],
      where,
      _count: { id: true },
      _max: { createdAt: true },
      orderBy: { _count: { id: 'desc' } },
      skip,
      take: limit,
    });

    // Enrich with per-IP session + user lookups (one query per batch for small N)
    const enriched = await Promise.all(groups.map(async (g) => {
      const [sessionsRaw, users] = await Promise.all([
        prisma.$queryRawUnsafe(
          'SELECT COUNT(DISTINCT sessionId) as count FROM VisitorEvent WHERE ipAddress = ?',
          g.ipAddress,
        ),
        prisma.visitorEvent.findMany({
          where: { ipAddress: g.ipAddress, userId: { not: null } },
          select: { userId: true, user: { select: { id: true, name: true, email: true } } },
          distinct: ['userId'],
          take: 5,
        }),
      ]);
      return {
        ipAddress: g.ipAddress,
        events: g._count.id,
        sessions: Number(sessionsRaw?.[0]?.count ?? 0),
        lastSeen: g._max.createdAt,
        users: users.map(u => u.user).filter(Boolean),
      };
    }));

    const dateClause = buildDateClause(dateWhere);
    const [totalGroups] = await prisma.$queryRawUnsafe(
      `SELECT COUNT(*) as count FROM (SELECT DISTINCT ipAddress FROM VisitorEvent WHERE ipAddress != ''${dateClause.sql})`,
      ...dateClause.params,
    );

    res.json({
      rows: enriched,
      total: Number(totalGroups?.count ?? 0),
      page,
      pages: Math.ceil(Number(totalGroups?.count ?? 0) / limit),
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/analytics/by-user — admin: aggregate per customer ──────────────

router.get('/by-user', adminOnly, async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const dateWhere = buildDateFilter(req.query);

    const where = { ...dateWhere, userId: { not: null } };
    const groups = await prisma.visitorEvent.groupBy({
      by: ['userId'],
      where,
      _count: { id: true },
      _max: { createdAt: true },
      orderBy: { _count: { id: 'desc' } },
      skip,
      take: limit,
    });

    const userIds = groups.map(g => g.userId).filter(Boolean);
    const users = userIds.length
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true, email: true, role: true, createdAt: true },
        })
      : [];
    const userMap = Object.fromEntries(users.map(u => [u.id, u]));

    const rows = await Promise.all(groups.map(async (g) => {
      const sessionsRaw = await prisma.$queryRawUnsafe(
        'SELECT COUNT(DISTINCT sessionId) as count FROM VisitorEvent WHERE userId = ?',
        g.userId,
      );
      return {
        user: userMap[g.userId] || { id: g.userId, name: 'Unknown', email: '' },
        events: g._count.id,
        sessions: Number(sessionsRaw?.[0]?.count ?? 0),
        lastSeen: g._max.createdAt,
      };
    }));

    const dateClause = buildDateClause(dateWhere);
    const [totalGroups] = await prisma.$queryRawUnsafe(
      `SELECT COUNT(*) as count FROM (SELECT DISTINCT userId FROM VisitorEvent WHERE userId IS NOT NULL${dateClause.sql})`,
      ...dateClause.params,
    );

    res.json({
      rows,
      total: Number(totalGroups?.count ?? 0),
      page,
      pages: Math.ceil(Number(totalGroups?.count ?? 0) / limit),
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/analytics/sessions/:sessionId — admin: event timeline ──────────

router.get('/sessions/:sessionId', adminOnly, async (req, res) => {
  try {
    const events = await prisma.visitorEvent.findMany({
      where: { sessionId: req.params.sessionId },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { id: true, name: true, email: true } } },
    });

    if (events.length === 0) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Summary metadata from first event
    const first = events[0];
    res.json({
      sessionId: first.sessionId,
      ipAddress: first.ipAddress,
      userAgent: first.userAgent,
      user: first.user,
      firstSeen: first.createdAt,
      lastSeen: events[events.length - 1].createdAt,
      eventCount: events.length,
      events,
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── helpers ─────────────────────────────────────────────────────────────────

async function buildUniqueCountQuery(column, where, opts = {}) {
  // Guard against SQL injection by whitelisting column names
  const allowed = ['sessionId', 'ipAddress', 'userId'];
  if (!allowed.includes(column)) throw new Error(`Invalid column: ${column}`);

  const clauses = [];
  const params = [];
  if (opts.excludeNull)  clauses.push(`${column} IS NOT NULL`);
  if (opts.excludeEmpty) clauses.push(`${column} != ''`);
  if (where.createdAt?.gte) { clauses.push('createdAt >= ?'); params.push(where.createdAt.gte.toISOString()); }
  if (where.createdAt?.lte) { clauses.push('createdAt <= ?'); params.push(where.createdAt.lte.toISOString()); }
  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return prisma.$queryRawUnsafe(
    `SELECT COUNT(DISTINCT ${column}) as count FROM VisitorEvent ${whereSql}`,
    ...params,
  );
}

/**
 * Build the SQL fragment + matching parameter list for a date range clause.
 * Returns `{ sql: ' AND createdAt >= ? AND createdAt <= ?', params: [...] }` —
 * values are always pushed as bound parameters so nothing is interpolated
 * into the SQL string. Callers splice `params` into their $queryRawUnsafe args.
 */
function buildDateClause(dateWhere) {
  const parts = [];
  const params = [];
  if (dateWhere.createdAt?.gte) { parts.push(' AND createdAt >= ?'); params.push(dateWhere.createdAt.gte.toISOString()); }
  if (dateWhere.createdAt?.lte) { parts.push(' AND createdAt <= ?'); params.push(dateWhere.createdAt.lte.toISOString()); }
  return { sql: parts.join(''), params };
}

export default router;
