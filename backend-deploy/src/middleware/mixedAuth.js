import { verifyAccessToken } from "../services/authService.js";
import prisma from "../lib/prisma.js";

/**
 * Like requireAuth but does NOT 401 when a token is missing/invalid.
 * Sets `req.user` on success, leaves it `null` otherwise, and always
 * calls next(). Routes that need real auth must check `req.user` themselves
 * or use requireAuth.
 */
export default async function mixedAuth(req, res, next) {
  req.user = null;
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return next();

  let decoded;
  try {
    decoded = verifyAccessToken(header.slice(7));
  } catch {
    return next();
  }

  try {
    const dbUser = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        tokenVersion: true,
        status: true,
      },
    });
    if (!dbUser || dbUser.status === "inactive") return next();
    if (
      typeof decoded.tokenVersion === "number" &&
      decoded.tokenVersion !== dbUser.tokenVersion
    ) {
      return next();
    }
    req.user = {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role: dbUser.role,
    };
  } catch {
    /* swallow — treat as guest */
  }
  next();
}
