// One Socket.io connection per logged-in user, shared by the whole app.
import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { useLocation } from 'react-router-dom';
import { connectSocket } from '../lib/socket';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';

const RealtimeContext = createContext(null);
const ICONS = { offer: '🤝', order: '📦', group: '👥', follow: '✨', price: '🏷️', system: '🔔' };

export function RealtimeProvider({ children }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [unread, setUnread] = useState(0);
  const [notes, setNotes] = useState({ items: [], unread: 0 });
  const location = useLocation();
  const pathRef = useRef(location.pathname);
  pathRef.current = location.pathname;

  const refreshUnread = useCallback(() => {
    if (!user) return setUnread(0);
    api.get('/conversations').then((d) => setUnread(d.conversations.reduce((s, c) => s + c.unread, 0))).catch(() => {});
  }, [user]);

  const refreshNotes = useCallback(() => {
    if (!user) return setNotes({ items: [], unread: 0 });
    api.get('/notifications').then(setNotes).catch(() => {});
  }, [user]);

  const markAllRead = useCallback(async () => {
    await api.post('/notifications/read-all');
    setNotes((n) => ({ unread: 0, items: n.items.map((i) => ({ ...i, read_at: i.read_at || 'now' })) }));
  }, []);

  useEffect(() => {
    if (!user) { setSocket(null); setUnread(0); setNotes({ items: [], unread: 0 }); return undefined; }
    const s = connectSocket();
    setSocket(s);
    refreshUnread();
    refreshNotes();

    s.on('message:new', ({ message }) => {
      if (message.sender_id === user.id) return;
      refreshUnread();
      // Offer and system messages are announced by "offer:update" below, so only toast plain chat.
      if (message.type === 'text' && !pathRef.current.startsWith('/messages')) {
        toast(`${message.sender_name || 'Dor-Dam'}: ${message.body.slice(0, 80)}`, { icon: '💬' });
      }
    });
    // Everything important (offers, orders, groups, follows, price drops) arrives as a notification.
    s.on('notification:new', ({ notification }) => {
      setNotes((n) => ({ unread: n.unread + 1, items: [notification, ...n.items].slice(0, 30) }));
      toast(notification.title, { icon: ICONS[notification.kind] || '🔔' });
    });
    return () => { s.disconnect(); };
  }, [user, refreshUnread, refreshNotes]);

  return (
    <RealtimeContext.Provider value={{ socket, unread, refreshUnread, notes, refreshNotes, markAllRead }}>
      {children}
    </RealtimeContext.Provider>
  );
}

export const useRealtime = () => useContext(RealtimeContext);

/** Subscribe to a socket event for the lifetime of a component. */
export function useSocketEvent(event, handler) {
  const { socket } = useRealtime();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!socket) return undefined;
    const fn = (payload) => ref.current(payload);
    socket.on(event, fn);
    return () => socket.off(event, fn);
  }, [socket, event]);
}
