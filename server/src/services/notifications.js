// Notification centre: persisted (bell icon) + pushed live over Socket.io.
import { db } from '../db/index.js';
import { emitToUser } from './realtime.js';

const insert = db.prepare('INSERT INTO notifications (user_id, kind, title, body, link) VALUES (?, ?, ?, ?, ?)');
const byId = db.prepare('SELECT * FROM notifications WHERE id = ?');

/** notify(userId, { kind, title, body?, link? }) */
export function notify(userId, { kind = 'system', title, body = null, link = null }) {
  if (!userId) return null;
  const { lastInsertRowid } = insert.run(userId, kind, title, body, link);
  const n = byId.get(lastInsertRowid);
  emitToUser(userId, 'notification:new', { notification: n });
  return n;
}

export function notifyMany(userIds, payload) {
  for (const id of new Set(userIds)) notify(id, payload);
}
