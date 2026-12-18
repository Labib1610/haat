// Messaging service: conversations between a buyer and a seller (or Haat Support).
import { db } from '../db/index.js';
import { emitToUser } from './realtime.js';
import { notFound, forbidden, badRequest } from '../utils/index.js';

const q = {
  find: db.prepare('SELECT * FROM conversations WHERE buyer_id = ? AND seller_id = ?'),
  byId: db.prepare('SELECT * FROM conversations WHERE id = ?'),
  insert: db.prepare('INSERT INTO conversations (buyer_id, seller_id, kind) VALUES (?, ?, ?)'),
  insertMsg: db.prepare(`INSERT INTO messages (conversation_id, sender_id, type, body, product_id, offer_id, attachment_url, attachment_type)
                         VALUES (@conversation_id, @sender_id, @type, @body, @product_id, @offer_id, @attachment_url, @attachment_type)`),
  touch: db.prepare("UPDATE conversations SET last_message_at = datetime('now') WHERE id = ?"),
  msg: db.prepare(`SELECT m.*, u.name AS sender_name,
                          p.title AS product_title, p.slug AS product_slug, p.image_url AS product_image, p.price AS product_price
                   FROM messages m
                   LEFT JOIN users u ON u.id = m.sender_id
                   LEFT JOIN products p ON p.id = m.product_id
                   WHERE m.id = ?`),
  offer: db.prepare('SELECT * FROM offers WHERE id = ?'),
  admin: db.prepare("SELECT id FROM users WHERE role = 'admin' AND is_active = 1 ORDER BY id LIMIT 1"),
};

export function getOrCreateConversation(buyerId, sellerId, kind = 'seller') {
  if (buyerId === sellerId) throw badRequest('You cannot message yourself.');
  let conv = q.find.get(buyerId, sellerId);
  if (!conv) {
    const info = q.insert.run(buyerId, sellerId, kind);
    conv = q.byId.get(info.lastInsertRowid);
  }
  return conv;
}

export function supportAgentId() {
  return q.admin.get()?.id;
}

export function getConversationFor(user, id) {
  const conv = q.byId.get(id);
  if (!conv) throw notFound('Conversation');
  const isParticipant = conv.buyer_id === user.id || conv.seller_id === user.id;
  // Any admin can step into support conversations
  const isSupportAdmin = conv.kind === 'support' && user.role === 'admin';
  if (!isParticipant && !isSupportAdmin) throw forbidden();
  return conv;
}

/** Load one message with joined product + offer data, ready for the client. */
export function hydrateMessage(id) {
  const m = q.msg.get(id);
  if (!m) return null;
  if (m.offer_id) {
    const o = q.offer.get(m.offer_id);
    if (o) m.offer = { id: o.id, status: o.status, amount: o.amount, list_price: o.list_price,
      quantity: o.quantity, proposed_by: o.proposed_by, rounds: o.rounds, expires_at: o.expires_at };
  }
  return m;
}

/** Only files our own upload endpoint created may be attached (no arbitrary external URLs). */
export function checkAttachment(attachment) {
  if (!attachment) return null;
  const { url, kind } = attachment;
  if (!['image', 'audio'].includes(kind)) throw badRequest('Attachment must be a photo or an audio clip.');
  if (typeof url !== 'string' || !/^\/uploads\/(media|seed)\/[\w.-]+$/.test(url)) throw badRequest('Upload the file first, then send it.');
  return { url, kind };
}

/** Insert a message and push it in real time to both participants. */
export function postMessage({ conversationId, senderId = null, type = 'text', body = '', productId = null, offerId = null, attachment = null }) {
  const conv = q.byId.get(conversationId);
  if (!conv) throw notFound('Conversation');
  const file = checkAttachment(attachment);
  if (!String(body).trim() && !file) throw badRequest('Write a message or attach a photo or voice note.');
  const info = q.insertMsg.run({
    conversation_id: conversationId, sender_id: senderId, type, body: String(body).trim(),
    product_id: productId, offer_id: offerId, attachment_url: file?.url ?? null, attachment_type: file?.kind ?? null,
  });
  q.touch.run(conversationId);
  const message = hydrateMessage(info.lastInsertRowid);
  for (const uid of [conv.buyer_id, conv.seller_id]) {
    emitToUser(uid, 'message:new', { conversationId, message });
  }
  return message;
}
