// SQLite connection (better-sqlite3 is synchronous and very fast for this workload).
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function open(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');   // concurrent readers while writing
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.pragma('synchronous = NORMAL');
  return db;
}

export const db = open(config.dbFile);

/** Create tables if they don't exist. Safe to run on every start. */
export function migrate() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  db.exec(sql);
  // Columns added after v1.0: upgrade older databases in place (no data loss).
  addColumn('products', 'dordam_mode', "TEXT NOT NULL DEFAULT 'auto'");
  addColumn('products', 'group_enabled', 'INTEGER NOT NULL DEFAULT 0');
  addColumn('products', 'group_size', 'INTEGER');
  addColumn('products', 'group_price', 'INTEGER');
  addColumn('products', 'image_credit', 'TEXT');
  addColumn('checkouts', 'stripe_payment_intent', 'TEXT');
  addColumn('messages', 'attachment_url', 'TEXT');
  addColumn('messages', 'attachment_type', 'TEXT');
}

function addColumn(table, column, ddl) {
  const exists = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
  if (!exists) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}

/** Run fn inside a transaction; rolls back automatically on throw. */
export const tx = (fn) => db.transaction(fn)();

migrate();
