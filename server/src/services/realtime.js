// Thin wrapper so services can push events without importing Socket.io directly.
let io = null;

export function setIO(instance) { io = instance; }

/** Every authenticated socket joins the room `user:<id>`. */
export function emitToUser(userId, event, payload) {
  if (io && userId) io.to(`user:${userId}`).emit(event, payload);
}

export function isOnline(userId) {
  if (!io) return false;
  const room = io.sockets.adapter.rooms.get(`user:${userId}`);
  return !!room && room.size > 0;
}
