import { verifyAccessToken } from '../services/authService.js';
import prisma from '../lib/prisma.js';

export default async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }

  const token = header.slice(7);
  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  try {
    const dbUser = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: { tokenVersion: true, status: true },
    });

    if (!dbUser || dbUser.status === 'inactive') {
      return res.status(401).json({ error: 'Account not found or inactive' });
    }

    if (dbUser.tokenVersion !== decoded.tokenVersion) {
      return res.status(401).json({ error: 'Token revoked' });
    }
  } catch {
    return res.status(500).json({ error: 'Authentication check failed' });
  }

  req.user = decoded;
  next();
}
