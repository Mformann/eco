import express from 'express';
import { randomBytes, randomUUID } from 'crypto';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';
import {
  signAccessToken, signRefreshToken, verifyRefreshToken, verifyAccessToken,
  hashPassword, comparePassword,
} from '../services/authService.js';
import { sendPasswordResetEmail, sendUserInviteEmail, sendVerificationEmail } from '../lib/emailService.js';
import { loginLimiter, registerLimiter, passwordResetLimiter, verificationLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Cookie flags are env-configurable so the same build works over HTTPS (ngrok/prod)
// AND plain localhost HTTP (E2E tests). Defaults preserve the existing
// HTTPS-first behavior; tests set COOKIE_SECURE=false + COOKIE_SAMESITE=lax.
const COOKIE_SECURE = process.env.COOKIE_SECURE !== 'false';
const COOKIE_SAMESITE = process.env.COOKIE_SAMESITE || 'none';

function setRefreshCookie(res, token) {
  res.cookie('refreshToken', token, {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: COOKIE_SAMESITE,
    path: '/api/auth',
    maxAge: REFRESH_TTL_MS,
  });
}

function clearRefreshCookie(res) {
  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: COOKIE_SAMESITE,
    path: '/api/auth',
  });
}

function safeUser(user) {
  const {
    password: _pw, resetToken: _rt, resetTokenExpiry: _rte, refreshTokens: _rts,
    emailVerificationToken: _evt, emailVerificationExpiry: _eve, tokenVersion: _tv,
    ...safe
  } = user;
  return safe;
}

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ─── POST /auth/register ─────────────────────────────────────────────────────
router.post('/register', registerLimiter, async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'name, email, and password are required' });
  }
  if (!emailRegex.test(email)) {
    return res.status(400).json({ error: 'Invalid email format' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }
  if (name.length > 100) {
    return res.status(400).json({ error: 'Name must not exceed 100 characters' });
  }
  if (email.length > 254) {
    return res.status(400).json({ error: 'Email must not exceed 254 characters' });
  }
  if (password.length > 128) {
    return res.status(400).json({ error: 'Password must not exceed 128 characters' });
  }

  try {
    const existing = await prisma.user.findFirst({ where: { email: email.toLowerCase() } });
    if (existing) return res.status(409).json({ error: 'Email already in use' });

    const hashed = await hashPassword(password);
    const id = `usr-${randomUUID()}`;
    const verificationToken = randomBytes(32).toString('hex');
    const verificationExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const user = await prisma.user.create({
      data: {
        id, name, email: email.toLowerCase(), password: hashed,
        role: 'customer', status: 'active', emailVerified: false,
        emailVerificationToken: verificationToken, emailVerificationExpiry: verificationExpiry,
      },
    });

    await sendVerificationEmail({ to: user.email, name: user.name, token: verificationToken });

    const accessToken = signAccessToken(user);
    const refreshTokenValue = signRefreshToken(user.id);

    await prisma.refreshToken.create({
      data: { token: refreshTokenValue, userId: user.id, expiresAt: new Date(Date.now() + REFRESH_TTL_MS) },
    });

    setRefreshCookie(res, refreshTokenValue);
    res.status(201).json({ accessToken, user: safeUser(user) });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /auth/login ────────────────────────────────────────────────────────
router.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  if (!emailRegex.test(email)) {
    return res.status(400).json({ error: 'Invalid email format' });
  }

  try {
    const user = await prisma.user.findFirst({ where: { email: email.toLowerCase() } });
    if (!user || user.status === 'inactive') {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const valid = await comparePassword(password, user.password);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Lazily clean up expired refresh tokens for this user
    await prisma.refreshToken.deleteMany({
      where: { userId: user.id, expiresAt: { lt: new Date() } },
    });

    const accessToken = signAccessToken(user);
    const refreshTokenValue = signRefreshToken(user.id);

    await prisma.refreshToken.create({
      data: { token: refreshTokenValue, userId: user.id, expiresAt: new Date(Date.now() + REFRESH_TTL_MS) },
    });

    setRefreshCookie(res, refreshTokenValue);
    res.json({
      accessToken,
      user: safeUser(user),
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /auth/refresh ──────────────────────────────────────────────────────
router.post('/refresh', async (req, res) => {
  const refreshToken = req.cookies?.refreshToken;
  if (!refreshToken) return res.status(401).json({ error: 'Refresh token required' });

  try {
    verifyRefreshToken(refreshToken);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired refresh token' });
  }

  try {
    const record = await prisma.refreshToken.findUnique({ where: { token: refreshToken } });
    if (!record || record.expiresAt < new Date()) {
      if (record) await prisma.refreshToken.delete({ where: { id: record.id } });
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    const user = await prisma.user.findUnique({ where: { id: record.userId } });
    if (!user || user.status === 'inactive') {
      await prisma.refreshToken.delete({ where: { id: record.id } });
      return res.status(401).json({ error: 'User not found or inactive' });
    }

    // Rotate: delete old, issue new (atomic transaction)
    const accessToken = signAccessToken(user);
    const newRefreshToken = signRefreshToken(user.id);

    await prisma.$transaction([
      prisma.refreshToken.delete({ where: { id: record.id } }),
      prisma.refreshToken.create({
        data: { token: newRefreshToken, userId: user.id, expiresAt: new Date(Date.now() + REFRESH_TTL_MS) },
      }),
    ]);

    setRefreshCookie(res, newRefreshToken);
    res.json({ accessToken });
  } catch (err) {
    // P2025 = "Record to delete does not exist" — a concurrent refresh already
    // consumed this token.  Return 401 (stale token) instead of 500.
    if (err.code === 'P2025') {
      return res.status(401).json({ error: 'Refresh token already consumed' });
    }
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /auth/logout ───────────────────────────────────────────────────────
router.post('/logout', async (req, res) => {
  const refreshToken = req.cookies?.refreshToken;

  // Best-effort: resolve userId from access token header or refresh token record
  let userId = null;
  try {
    const header = req.headers.authorization;
    if (header?.startsWith('Bearer ')) {
      const decoded = verifyAccessToken(header.slice(7));
      userId = decoded.id;
    }
  } catch { /* token may be expired — that's fine */ }

  if (refreshToken) {
    try {
      const record = await prisma.refreshToken.findUnique({ where: { token: refreshToken } });
      if (record) userId = userId ?? record.userId;
      await prisma.refreshToken.deleteMany({ where: userId ? { userId } : { token: refreshToken } });
    } catch { /* silent */ }
  }

  // Increment tokenVersion to instantly invalidate all outstanding access tokens
  if (userId) {
    try {
      await prisma.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });
    } catch { /* silent */ }
  }

  clearRefreshCookie(res);
  res.status(204).send();
});

// ─── GET /auth/me ────────────────────────────────────────────────────────────
router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(safeUser(user));
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── PATCH /auth/me ──────────────────────────────────────────────────────────
router.patch('/me', requireAuth, async (req, res) => {
  const { name, email } = req.body;
  if (!name && !email) {
    return res.status(400).json({ error: 'At least one field (name or email) is required' });
  }

  if (email && !emailRegex.test(email)) {
    return res.status(400).json({ error: 'Invalid email format' });
  }
  if (name && name.length > 100) {
    return res.status(400).json({ error: 'Name must not exceed 100 characters' });
  }
  if (email && email.length > 254) {
    return res.status(400).json({ error: 'Email must not exceed 254 characters' });
  }

  try {
    const currentUser = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!currentUser) return res.status(404).json({ error: 'User not found' });

    if (email) {
      const existing = await prisma.user.findFirst({ where: { email: email.toLowerCase() } });
      if (existing && existing.id !== req.user.id) {
        return res.status(409).json({ error: 'Email is already in use' });
      }
    }

    const emailChanged = email && email.toLowerCase() !== currentUser.email.toLowerCase();

    const updateData = {
      ...(name && { name }),
      ...(email && { email: email.toLowerCase() }),
      ...(emailChanged && { emailVerified: false }),
    };

    // If email changed, generate a new verification token
    if (emailChanged) {
      const verificationToken = randomBytes(32).toString('hex');
      const verificationExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);
      updateData.emailVerificationToken = verificationToken;
      updateData.emailVerificationExpiry = verificationExpiry;
    }

    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: updateData,
    });

    // Send verification email to the new address (best-effort, don't fail the request)
    if (emailChanged) {
      sendVerificationEmail({
        to: updated.email,
        name: updated.name,
        token: updateData.emailVerificationToken,
      }).catch((err) => logger.error({ err }, 'Failed to send verification email after email change'));
    }

    res.json(safeUser(updated));
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'User not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── PATCH /auth/me/preferences ──────────────────────────────────────────────
// Customer-facing preference toggles (currently: B2B digest email opt-out).
router.patch('/me/preferences', requireAuth, async (req, res) => {
  const { b2bEmailsEnabled } = req.body;

  if (b2bEmailsEnabled === undefined) {
    return res.status(400).json({ error: 'No preference fields provided' });
  }
  if (typeof b2bEmailsEnabled !== 'boolean') {
    return res.status(400).json({ error: 'b2bEmailsEnabled must be a boolean' });
  }

  try {
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: { b2bEmailsEnabled },
    });
    res.json(safeUser(updated));
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'User not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── PATCH /auth/me/password ─────────────────────────────────────────────────
router.patch('/me/password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'currentPassword and newPassword are required' });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters' });
  }
  if (newPassword.length > 128) {
    return res.status(400).json({ error: 'Password must not exceed 128 characters' });
  }

  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const valid = await comparePassword(currentPassword, user.password);
    if (!valid) return res.status(400).json({ error: 'Current password is incorrect' });

    const hashed = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: req.user.id },
      data: { password: hashed, tokenVersion: { increment: 1 } },
    });

    // Revoke all refresh tokens — force re-login on all devices
    await prisma.refreshToken.deleteMany({ where: { userId: user.id } });

    res.json({ message: 'Password changed successfully. Please log in again.' });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /auth/forgot-password ──────────────────────────────────────────────
router.post('/forgot-password', passwordResetLimiter, async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email is required' });
  if (!emailRegex.test(email)) {
    return res.status(400).json({ error: 'Invalid email format' });
  }

  try {
    const user = await prisma.user.findFirst({ where: { email: email.toLowerCase() } });
    if (!user || user.status === 'inactive') {
      return res.json({ message: 'If that email exists, a reset link has been sent.' });
    }

    const resetToken = randomBytes(32).toString('hex');
    const resetTokenExpiry = new Date(Date.now() + 60 * 60 * 1000);

    await prisma.user.update({ where: { id: user.id }, data: { resetToken, resetTokenExpiry } });
    await sendPasswordResetEmail({ to: user.email, name: user.name, resetToken });

    res.json({ message: 'If that email exists, a reset link has been sent.' });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /auth/reset-password ───────────────────────────────────────────────
router.post('/reset-password', passwordResetLimiter, async (req, res) => {
  const { token, password } = req.body;
  if (!token || !password) {
    return res.status(400).json({ error: 'Token and new password are required' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }
  if (password.length > 128) {
    return res.status(400).json({ error: 'Password must not exceed 128 characters' });
  }

  try {
    const user = await prisma.user.findFirst({
      where: { resetToken: token, resetTokenExpiry: { gt: new Date() } },
    });
    if (!user) return res.status(400).json({ error: 'Reset token is invalid or has expired' });

    const hashed = await hashPassword(password);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashed,
        resetToken: null,
        resetTokenExpiry: null,
        tokenVersion: { increment: 1 },
      },
    });

    // Delete all refresh tokens so existing sessions are invalidated
    await prisma.refreshToken.deleteMany({ where: { userId: user.id } });

    res.json({ message: 'Password reset successfully. You can now log in.' });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /auth/invite ───────────────────────────────────────────────────────
router.post('/invite', requireAuth, requireRole('admin'), async (req, res) => {
  const { name, email, role } = req.body;
  if (!name || !email) {
    return res.status(400).json({ error: 'name and email are required' });
  }
  if (!emailRegex.test(email)) {
    return res.status(400).json({ error: 'Invalid email format' });
  }
  if (name.length > 100) {
    return res.status(400).json({ error: 'Name must not exceed 100 characters' });
  }
  if (email.length > 254) {
    return res.status(400).json({ error: 'Email must not exceed 254 characters' });
  }

  const validRoles = ['admin', 'editor', 'customer'];
  const assignedRole = validRoles.includes(role) ? role : 'editor';

  try {
    const existing = await prisma.user.findFirst({ where: { email: email.toLowerCase() } });
    if (existing) return res.status(409).json({ error: 'A user with that email already exists' });

    const temporaryPassword = randomBytes(8).toString('hex');
    const hashed = await hashPassword(temporaryPassword);
    const id = `usr-${randomUUID()}`;
    const verificationToken = randomBytes(32).toString('hex');
    const verificationExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const user = await prisma.user.create({
      data: {
        id, name, email: email.toLowerCase(), password: hashed, role: assignedRole, status: 'active',
        emailVerificationToken: verificationToken, emailVerificationExpiry: verificationExpiry,
      },
    });

    await sendUserInviteEmail({ to: user.email, name: user.name, temporaryPassword, verificationToken });

    res.status(201).json(safeUser(user));
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /auth/send-verification ────────────────────────────────────────────
router.post('/send-verification', requireAuth, verificationLimiter, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.emailVerified) return res.status(400).json({ error: 'Email is already verified' });

    const verificationToken = randomBytes(32).toString('hex');
    const verificationExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerificationToken: verificationToken, emailVerificationExpiry: verificationExpiry },
    });

    await sendVerificationEmail({ to: user.email, name: user.name, token: verificationToken });

    res.json({ message: 'Verification email sent. Please check your inbox.' });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /auth/verify-email ──────────────────────────────────────────────────
router.post('/verify-email', async (req, res) => {
  const { token } = req.body;
  if (!token) return res.status(400).json({ error: 'Token is required' });

  try {
    const user = await prisma.user.findFirst({
      where: { emailVerificationToken: token, emailVerificationExpiry: { gt: new Date() } },
    });

    if (!user) return res.status(400).json({ error: 'Invalid or expired verification link' });

    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true, emailVerificationToken: null, emailVerificationExpiry: null },
    });

    res.json({ message: 'Email verified successfully' });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
