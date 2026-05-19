console.log("--- APP IS STARTING ---");
import 'dotenv/config';

// ─── Startup env validation ──────────────────────────────────────────────────
const REQUIRED_ENV = ['JWT_SECRET', 'JWT_REFRESH_SECRET', 'DATABASE_URL'];
const missing = REQUIRED_ENV.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`FATAL: Missing required environment variables: ${missing.join(', ')}`);
  console.error('Set them in backend/.env — see .env.example for reference.');
  process.exit(1);
}

// Warn about recommended env vars (non-fatal in dev, fatal in production)
const WARN_ENV = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'FRONTEND_URL'];
const PRODUCTION_REQUIRED = ['FRONTEND_URL', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'];
const isProduction = process.env.NODE_ENV === 'production';

for (const key of WARN_ENV) {
  if (!process.env[key]) {
    if (isProduction && PRODUCTION_REQUIRED.includes(key)) {
      console.error(`FATAL: ${key} is required in production.`);
      process.exit(1);
    }
    console.warn(`[Startup] WARNING: ${key} is not set. Some features may not work.`);
  }
}

import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { fileURLToPath } from 'url';
import path from 'path';
import categoriesRouter from './src/routes/categories.js';
import subcategoriesRouter from './src/routes/subcategories.js';
import productsRouter from './src/routes/products.js';
import featuresRouter from './src/routes/features.js';
import unitsRouter from './src/routes/units.js';
import authRouter from './src/routes/auth.js';
import paymentsRouter from './src/routes/payments.js';
import contactRouter from './src/routes/contact.js';
import cartRouter from './src/routes/cart.js';
import uploadRouter from './src/routes/upload.js';
import usersRouter from './src/routes/users.js';
import addressesRouter from './src/routes/addresses.js';
import ordersRouter from './src/routes/orders.js';
import offersRouter from './src/routes/offers.js';
import wishlistRouter from './src/routes/wishlist.js';
import settingsRouter from './src/routes/settings.js';
import invoicesRouter from './src/routes/invoices.js';
import analyticsRouter from './src/routes/analytics.js';
import dashboardRouter from './src/routes/dashboard.js';
import reviewsRouter from './src/routes/reviews.js';
import supportRouter from './src/routes/support.js';
import walletRouter from './src/routes/wallet.js';
import returnsRouter from './src/routes/returns.js';
import loyaltyRouter from './src/routes/loyalty.js';
import b2bRouter from './src/routes/b2b.js';
import adminB2bRouter from './src/routes/admin/b2b.js';
import { generalApiLimiter } from './src/middleware/rateLimiter.js';
import logger from './src/lib/logger.js';
import prisma from './src/lib/prisma.js';
import { registerDigestCron, stopDigestCron } from './src/jobs/digestJob.js';

// ─── Process-level error handlers ─────────────────────────────────────────────
process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, '[Process] Unhandled promise rejection — shutting down');
  process.exit(1);
});

process.on('uncaughtException', (err) => {
  logger.fatal({ err }, '[Process] Uncaught exception — shutting down');
  process.exit(1);
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3001;

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cookieParser());

// Request logging middleware
app.use((req, res, next) => {
  logger.info({ method: req.method, url: req.url, ip: req.ip }, 'Incoming request');
  next();
});

// Load allowed origins from .env or fallback to defaults
const envOrigins = process.env.ALLOWED_ORIGINS;
const ALLOWED_ORIGINS = envOrigins 
  ? envOrigins.split(',').map(o => o.trim()).filter(Boolean)
  : [
      'https://flowaxxispackaging.com',
      'https://www.flowaxxispackaging.com',
      'https://midnightblue-moose-410428.hostingersite.com',
      'https://slategrey-antelope-260243.hostingersite.com',
      'http://localhost:5173',
      'https://olivedrab-okapi-230376.hostingersite.com'
    ];

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    if (ALLOWED_ORIGINS.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'ngrok-skip-browser-warning']
}));

// Explicitly handle OPTIONS preflight requests
app.options('*', cors());

// Serve uploaded images as static files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Upload route must be before express.json() — multer handles multipart parsing
app.use('/api/upload', uploadRouter);

// Apply global JSON parser with raw body capture for webhook signature verification
app.use(express.json({
  verify: (req, _res, buf) => {
    // Capture raw body only for the webhook endpoint (needed for HMAC signature check)
    if (req.originalUrl === '/api/payments/webhook') {
      req.rawBody = buf.toString('utf8');
    }
  },
}));

// General rate limiting for all API routes
app.use('/api', generalApiLimiter);

app.use('/api/auth', authRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/subcategories', subcategoriesRouter);
app.use('/api/products', productsRouter);
app.use('/api/features', featuresRouter);
app.use('/api/units', unitsRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/contact', contactRouter);
app.use('/api/cart', cartRouter);
app.use('/api/users', usersRouter);
app.use('/api/addresses', addressesRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/offers', offersRouter);
app.use('/api/wishlist', wishlistRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/invoices', invoicesRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/reviews', reviewsRouter);
app.use('/api/support', supportRouter);
app.use('/api/wallet', walletRouter);
app.use('/api/returns', returnsRouter);
app.use('/api/loyalty', loyaltyRouter);
app.use('/api/b2b', b2bRouter);
app.use('/api/admin/b2b', adminB2bRouter);

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

// Handle unknown routes with a JSON 404 response (since frontend is hosted separately)
app.get('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found'
  });
});

// Global error handler — must be registered after all routes
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  logger.error({ err }, '[Server] Unhandled error');
  const status = err.status || err.statusCode || 500;
  res.status(status).json({ error: err.message });
});

const server = app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
  // Register the B2B new-products digest cron after the HTTP server is up.
  // Fire-and-forget: failures are logged but do not block boot.
  registerDigestCron().catch((err) => logger.error({ err }, '[Startup] Failed to register digest cron'));
});

// ─── Graceful shutdown ──────────────────────────────────────────────────────
function gracefulShutdown(signal) {
  logger.info(`${signal} received. Shutting down gracefully...`);
  stopDigestCron();
  server.close(() => {
    logger.info('HTTP server closed');
    prisma.$disconnect().then(() => {
      logger.info('Prisma connection closed');
      process.exit(0);
    }).catch((err) => {
      logger.error({ err }, 'Error disconnecting Prisma');
      process.exit(1);
    });
  });
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
