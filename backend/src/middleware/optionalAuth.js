import { verifyAccessToken } from '../services/authService.js';
import prisma from '../lib/prisma.js';

/**
 * Optional auth middleware — sets `req.user` if a valid access token is
 * present, otherwise proceeds unauthenticated. Never rejects the request.
 *
 * Use this for routes that are public but benefit from knowing the logged-in
 * user (e.g. analytics tracking, pixel events, personalized public data).
 */
export default async function optionalAuth(req, _res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next();
  }

  const token = header.slice(7);
  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch {
    return next(); // bad token — treat as unauthenticated
  }

  try {
    const dbUser = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: { tokenVersion: true, status: true },
    });
    if (dbUser && dbUser.status !== 'inactive' && dbUser.tokenVersion === decoded.tokenVersion) {
      req.user = decoded;
    }
  } catch {
    // DB lookup failed — proceed unauthenticated, don't block the request
  }
  next();
}
