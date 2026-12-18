// Real-time messaging: REST for history, Socket.io (socket/index.js) for live delivery.
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { emitToUser, isOnline } from '../services/realtime.js';
import { getOrCreateConversation, getConversationFor, postMessage, supportAgentId, hydrateMessage } from '../services/conversations.js';
import { badRequest, notFound } from '../utils/index.js';

const r = Router();
r.use(requireAuth);

r.get('/', (req, res) => {
  const u = req.user;
  const rows = db.prepare(`
    SELECT c.*,
      b.name AS buyer_name, s.name AS seller_name, s.shop_name,
      (SELECT CASE WHEN body != '' THEN body WHEN attachment_type = 'image' THEN '📷 Photo'
                   WHEN attachment_type = 'audio' THEN '🎤 Voice message' ELSE '' END
         FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_body,
      (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id AND read_at IS NULL
         AND (sender_id IS NULL OR sender_id != @me)) AS unread
    FROM conversations c JOIN users b ON b.id = c.buyer_id JOIN users s ON s.id = c.seller_id
    WHERE c.buyer_id = @me OR c.seller_id = @me ${u.role === 'admin' ? "OR c.kind = 'support'" : ''}
    ORDER BY c.last_message_at DESC`).all({ me: u.id });

  res.json({
    conversations: rows.map((c) => {
      const iAmBuyer = c.buyer_id === u.id;
      const otherId = iAmBuyer ? c.seller_id : c.buyer_id;
      const otherName = iAmBuyer
        ? (c.kind === 'support' ? 'Haat Support' : c.shop_name || c.seller_name)
        : c.buyer_name;
      return { id: c.id, kind: c.kind, buyer_id: c.buyer_id, seller_id: c.seller_id, other_id: otherId,
        other_name: otherName, online: isOnline(otherId), last_body: c.last_body, unread: c.unread,
        last_message_at: c.last_message_at };
    }),
  });
});

/** Start (or reopen) a chat with a seller, optionally about a product, or with Haat Support. */
const startSchema = z.object({
  sellerId: z.coerce.number().int().positive().optional(),
  productId: z.coerce.number().int().positive().optional(),
  support: z.boolean().optional(),
  body: z.string().trim().max(2000).optional(),
});

r.post('/', validate(startSchema), (req, res) => {
  const { sellerId, productId, support, body } = req.valid.body;
  let otherId = sellerId;
  let kind = 'seller';
  if (support) {
    otherId = supportAgentId();
    kind = 'support';
    if (!otherId) throw badRequest('Support is not available right now.');
  } else if (productId && !otherId) {
    otherId = db.prepare('SELECT seller_id FROM products WHERE id = ?').get(productId)?.seller_id;
  }
  if (!otherId) throw badRequest('Choose a seller or support.');
  const other = db.prepare("SELECT id, role FROM users WHERE id = ? AND is_active = 1").get(otherId);
  if (!other || (kind === 'seller' && !['seller', 'admin'].includes(other.role))) throw notFound('Seller');
  const conv = getOrCreateConversation(req.user.id, otherId, kind);
  if (body) postMessage({ conversationId: conv.id, senderId: req.user.id, body, productId: productId || null });
  res.status(201).json({ conversation: conv });
});

r.get('/:id/messages', (req, res) => {
  const conv = getConversationFor(req.user, Number(req.params.id));
  const before = Number(req.query.before) || Number.MAX_SAFE_INTEGER;
  const ids = db.prepare('SELECT id FROM messages WHERE conversation_id = ? AND id < ? ORDER BY id DESC LIMIT 60')
    .all(conv.id, before).map((m) => m.id).reverse();
  res.json({ conversation: conv, messages: ids.map(hydrateMessage) });
});

const attachmentSchema = z.object({ url: z.string().max(200), kind: z.enum(['image', 'audio']) });
const msgSchema = z.object({
  body: z.string().trim().max(2000).default(''),
  productId: z.coerce.number().int().positive().optional(),
  attachment: attachmentSchema.optional(),
});

r.post('/:id/messages', validate(msgSchema), (req, res) => {
  const conv = getConversationFor(req.user, Number(req.params.id));
  const { body, productId, attachment } = req.valid.body;
  const message = postMessage({ conversationId: conv.id, senderId: req.user.id, body, productId: productId || null, attachment });
  res.status(201).json({ message });
});

r.post('/:id/read', (req, res) => {
  const conv = getConversationFor(req.user, Number(req.params.id));
  db.prepare(`UPDATE messages SET read_at = datetime('now')
              WHERE conversation_id = ? AND read_at IS NULL AND (sender_id IS NULL OR sender_id != ?)`).run(conv.id, req.user.id);
  const otherId = conv.buyer_id === req.user.id ? conv.seller_id : conv.buyer_id;
  emitToUser(otherId, 'conversation:read', { conversationId: conv.id, by: req.user.id });
  res.json({ ok: true });
});

export default r;
