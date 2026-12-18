// Express application (exported separately from the HTTP server so tests can import it).
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import fs from 'node:fs';
import path from 'node:path';
import { config, SERVER_ROOT } from './config.js';
import { db } from './db/index.js';
import { attachUser } from './middleware/auth.js';
import { notFoundHandler, errorHandler } from './middleware/error.js';
import { paymentMethods } from './services/checkout.js';

import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import cartRoutes from './routes/cart.js';
import checkoutRoutes from './routes/checkout.js';
import orderRoutes from './routes/orders.js';
import offerRoutes from './routes/offers.js';
import conversationRoutes from './routes/conversations.js';
import sellerRoutes from './routes/seller.js';
import adminRoutes from './routes/admin.js';
import uploadRoutes from './routes/uploads.js';
import socialRoutes from './routes/social.js';
import groupRoutes from './routes/groups.js';

export const app = express();

if (config.trustProxy) app.set('trust proxy', 1);

// Redirect plain HTTP to HTTPS behind a proxy (Render, Railway, Nginx …)
if (config.forceHttps) {
  app.use((req, res, next) => (req.secure ? next() : res.redirect(301, `https://${req.headers.host}${req.originalUrl}`)));
}

app.use(helmet({
  contentSecurityPolicy: config.isProd ? {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      mediaSrc: ["'self'", 'blob:'],          // voice notes + recording previews
      connectSrc: ["'self'", 'wss:', 'ws:'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      fontSrc: ["'self'", 'data:'],
      scriptSrc: ["'self'"],
    },
  } : false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(cors({ origin: config.clientUrl, credentials: true }));
app.use(compression());
app.use(express.json({ limit: '200kb' }));
app.use(cookieParser());
if (!config.isTest) app.use(morgan(config.isProd ? 'combined' : 'dev'));
app.use(attachUser);

// Uploaded + seeded product images
app.use('/uploads', express.static(config.uploadDir, { maxAge: '7d', immutable: false }));

// ── API ─────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  db.prepare('SELECT 1').get();
  res.json({ ok: true, uptime: Math.round(process.uptime()), time: new Date().toISOString() });
});
app.get('/api/config', (_req, res) => res.json({
  paymentMethods: paymentMethods(),
  currency: 'BDT',
  shippingFee: config.shippingFee,
  freeShippingOver: config.freeShippingOver,
  dealHoldHours: config.dealHoldHours,
  groupHours: 48,
  maxOfferRounds: config.maxOfferRounds,
}));

app.use('/api/auth', authRoutes);
app.use('/api', catalogRoutes);          // /api/categories, /api/products, /api/shops
app.use('/api/cart', cartRoutes);
app.use('/api/checkout', checkoutRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/offers', offerRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/seller', sellerRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api', socialRoutes);         // /api/wishlist, /api/shops/:id/follow, /api/feed, /api/notifications
app.use('/api', notFoundHandler);

// ── Production: serve the built React app from the same origin ─────
const clientDist = path.resolve(SERVER_ROOT, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist, { maxAge: '1y', index: false, setHeaders: (res, file) => {
    if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
  } }));
  app.get(/^\/(?!api|uploads|socket\.io).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.use(errorHandler);
