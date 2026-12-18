import { io } from 'socket.io-client';

// Same origin in dev (Vite proxy) and production (Express serves the app).
export function connectSocket() {
  return io({ withCredentials: true, transports: ['websocket', 'polling'] });
}
