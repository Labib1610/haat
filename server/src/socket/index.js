// Socket.io: authenticated real-time channel for chat, typing, presence, offers and order updates.
import { Server } from 'socket.io';
import { parseCookie } from 'cookie';
import { config } from '../config.js';
import { db } from '../db/index.js';
import { userFromToken } from '../middleware/auth.js';
import { setIO, emitToUser } from '../services/realtime.js';
import { getConversationFor, postMessage } from '../services/conversations.js';

const partnersQ = db.prepare(`SELECT CASE WHEN buyer_id = @me THEN seller_id ELSE buyer_id END AS id
                              FROM conversations WHERE buyer_id = @me OR seller_id = @me`);

function announcePresence(io, userId, online) {
  for (const { id } of partnersQ.all({ me: userId })) emitToUser(id, 'presence', { userId, online });
}

export function attachSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: config.clientUrl, credentials: true },
  });
  setIO(io);

  // Authenticate every connection with the same JWT cookie the REST API uses.
  io.use((socket, next) => {
    const cookies = parseCookie(socket.handshake.headers.cookie || '');
    const token = cookies[config.cookieName] || socket.handshake.auth?.token;
    const user = userFromToken(token);
    if (!user) return next(new Error('unauthorized'));
    socket.data.user = user;
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    const room = `user:${user.id}`;
    const wasOnline = (io.sockets.adapter.rooms.get(room)?.size || 0) > 0;
    socket.join(room);
    if (!wasOnline) announcePresence(io, user.id, true);

    socket.on('message:send', (data, ack) => {
      try {
        const conv = getConversationFor(user, Number(data?.conversationId));
        const body = String(data?.body || '').trim().slice(0, 2000);
        const message = postMessage({ conversationId: conv.id, senderId: user.id, body, productId: data.productId || null,
          attachment: data?.attachment || null });
        ack?.({ ok: true, message });
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    socket.on('typing', (data) => {
      try {
        const conv = getConversationFor(user, Number(data?.conversationId));
        const otherId = conv.buyer_id === user.id ? conv.seller_id : conv.buyer_id;
        emitToUser(otherId, 'conversation:typing', { conversationId: conv.id, userId: user.id, typing: !!data.typing });
      } catch { /* ignore */ }
    });

    socket.on('disconnect', () => {
      const stillOnline = (io.sockets.adapter.rooms.get(room)?.size || 0) > 0;
      if (!stillOnline) announcePresence(io, user.id, false);
    });
  });

  return io;
}
