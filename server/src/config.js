// Central configuration. Every value can be overridden in server/.env
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config({ quiet: true });

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(__dirname, '..');

const env = process.env;
const isProd = env.NODE_ENV === 'production';

export const config = {
  isProd,
  isTest: env.NODE_ENV === 'test',
  port: Number(env.PORT || 4000),
  clientUrl: env.CLIENT_URL || 'http://localhost:5173',

  // Auth
  jwtSecret: env.JWT_SECRET || 'dev-only-change-me-in-production',
  jwtExpiresIn: env.JWT_EXPIRES_IN || '7d',
  cookieName: 'haat_token',

  // Storage
  dbFile: env.DB_FILE
    ? path.resolve(SERVER_ROOT, env.DB_FILE)
    : path.join(SERVER_ROOT, 'data', 'haat.db'),
  uploadDir: env.UPLOAD_DIR ? path.resolve(SERVER_ROOT, env.UPLOAD_DIR) : path.join(SERVER_ROOT, 'uploads'),
  backupDir: path.join(SERVER_ROOT, 'backups'),
  backupIntervalHours: Number(env.BACKUP_INTERVAL_HOURS || 0), // 0 = off
  backupKeep: Number(env.BACKUP_KEEP || 7),

  // Payments
  stripeSecretKey: env.STRIPE_SECRET_KEY || '',
  stripeCurrency: (env.STRIPE_CURRENCY || 'bdt').toLowerCase(),

  // Commerce rules (whole taka)
  shippingFee: Number(env.SHIPPING_FEE || 60),
  freeShippingOver: Number(env.FREE_SHIPPING_OVER || 1500),

  // Dor-Dam (headline feature)
  dealHoldHours: Number(env.DEAL_HOLD_HOURS || 24),
  maxOfferRounds: Number(env.MAX_OFFER_ROUNDS || 3),

  // Security
  trustProxy: env.TRUST_PROXY === 'true' || env.TRUST_PROXY === '1',
  forceHttps: env.FORCE_HTTPS === 'true',
};

if (isProd && config.jwtSecret.startsWith('dev-only')) {
  console.error('JWT_SECRET must be set in production. Refusing to start.');
  process.exit(1);
}
