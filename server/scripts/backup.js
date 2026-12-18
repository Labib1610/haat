// Online SQLite backup (safe while the server is running).
// Usage: npm run backup        → server/backups/haat-YYYY-MM-DD_HH-MM-SS.db
// Keeps the newest BACKUP_KEEP files (default 7).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../src/config.js';
import { db } from '../src/db/index.js';

export async function runBackup() {
  fs.mkdirSync(config.backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace('T', '_').replace(/:/g, '-').slice(0, 19);
  const file = path.join(config.backupDir, `haat-${stamp}.db`);
  await db.backup(file);
  const old = fs.readdirSync(config.backupDir).filter((f) => f.endsWith('.db')).sort().reverse().slice(config.backupKeep);
  for (const f of old) fs.unlinkSync(path.join(config.backupDir, f));
  console.log(`Backup written: ${path.relative(process.cwd(), file)}`);
  return file;
}

// Run directly from the command line
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runBackup().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
}
