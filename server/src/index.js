// Entry point: HTTP server + Socket.io + housekeeping timers.
import http from 'node:http';
import { app } from './app.js';
import { config } from './config.js';
import { db } from './db/index.js';
import { attachSocket } from './socket/index.js';
import { expireStaleOffers } from './services/offers.js';
import { sweepAbandonedCheckouts } from './services/checkout.js';
import { expireGroups } from './services/groups.js';
import { runBackup } from '../scripts/backup.js';

const server = http.createServer(app);
attachSocket(server);

let empty = db.prepare('SELECT COUNT(*) n FROM users').get().n === 0;
// Hosted demos (e.g. Render): AUTO_SEED=true loads demo data only when the database is empty.
if (empty && process.env.AUTO_SEED === 'true') {
  await import('./db/seed.js');
  empty = false;
}

server.listen(config.port, () => {
  console.log(`\n  Haat API ready on http://localhost:${config.port}`);
  console.log(`  Payments: demo${config.stripeSecretKey ? ' + Stripe (test mode)' : ' (set STRIPE_SECRET_KEY to enable Stripe)'}`);
  if (empty) console.log('  Database is empty. Run "npm run seed" to load demo data.\n');
});

// Housekeeping every minute: expire Dor-Dam deals and groups, release abandoned checkouts.
const housekeeping = setInterval(() => {
  try { expireStaleOffers(); sweepAbandonedCheckouts(); expireGroups(); } catch (e) { console.error('[housekeeping]', e); }
}, 60_000);

// Optional automatic backups (BACKUP_INTERVAL_HOURS in .env)
let backupTimer;
if (config.backupIntervalHours > 0) {
  backupTimer = setInterval(() => runBackup().catch((e) => console.error('[backup]', e)), config.backupIntervalHours * 3600_000);
  console.log(`  Automatic backups every ${config.backupIntervalHours}h`);
}

// Graceful shutdown: finish in-flight requests, close the DB cleanly.
function shutdown(signal) {
  console.log(`\n${signal} received, shutting down…`);
  clearInterval(housekeeping);
  clearInterval(backupTimer);
  server.close(() => { db.close(); process.exit(0); });
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
