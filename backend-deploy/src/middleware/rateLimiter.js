import rateLimit, { ipKeyGenerator } from "express-rate-limit";

// E2E-only escape hatch: when running Playwright we don't want per-IP limits to
// throttle the suite. The flag is only honored outside of production so there's
// no risk of a misconfigured prod server silently disabling rate limits.
const E2E_BYPASS =
  process.env.NODE_ENV !== "production" && process.env.E2E_MODE === "1";

function skipForE2E() {
  return E2E_BYPASS;
}

// Order creation: 30 requests per 15 minutes per user (or IP if unauthenticated)
export const orderCreationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req, res) => req.user?.id || ipKeyGenerator(req, res),
  message: {
    error: "Too many orders created. Please try again in 15 minutes.",
  },
  skip: skipForE2E,
});

// General API: 100 requests per minute per IP
export const generalApiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Please slow down." },
  skip: skipForE2E,
});

// Auth: login — 10 attempts per 15 minutes per IP (brute-force protection)
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too many login attempts. Please try again in 15 minutes.",
  },
  skip: skipForE2E,
});

// Auth: register — 5 attempts per hour per IP (spam protection)
export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many registration attempts. Please try again later." },
  skip: skipForE2E,
});

// Auth: forgot-password / reset-password — 5 attempts per 15 minutes per IP
export const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too many password reset requests. Please try again in 15 minutes.",
  },
  skip: skipForE2E,
});

// Contact form: 5 requests per hour per IP
export const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many contact requests. Please try again later." },
  skip: skipForE2E,
});

// Email verification: 3 requests per hour per user (or IP if unauthenticated)
export const verificationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 3,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req, res) => req.user?.id || ipKeyGenerator(req, res),
  message: {
    error: "Too many verification email requests. Please try again later.",
  },
  skip: skipForE2E,
});

// Analytics tracking: 60 requests per minute per IP
export const analyticsLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many tracking requests. Please slow down." },
  skip: skipForE2E,
});

// Support messages: 5 per hour per IP (same bar as contact form)
export const supportMessageLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many support messages. Please try again in an hour." },
  skip: skipForE2E,
});

// Order status lookup (bot): 20 per minute per IP
export const orderLookupLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many lookups. Please wait a moment." },
  skip: skipForE2E,
});

// Guest order tracking lookup: 10 per minute per IP (token brute-force protection)
export const guestTrackingLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many tracking requests. Try again shortly." },
  skip: skipForE2E,
});

// B2B enquiry submissions: 10 per hour per user (authenticated only)
export const enquiryLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req, res) => req.user?.id || ipKeyGenerator(req, res),
  message: {
    error: "Too many enquiries submitted. Please try again in an hour.",
  },
  skip: skipForE2E,
});
