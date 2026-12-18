import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [config, setConfig] = useState({ paymentMethods: ['demo'], maxOfferRounds: 3, dealHoldHours: 24 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.get('/auth/me'), api.get('/config')])
      .then(([me, cfg]) => { setUser(me.user); setConfig(cfg); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email, password) => {
    const { user } = await api.post('/auth/login', { email, password });
    setUser(user);
    return user;
  }, []);

  const register = useCallback(async (payload) => {
    const { user } = await api.post('/auth/register', payload);
    setUser(user);
    return user;
  }, []);

  const logout = useCallback(async () => {
    await api.post('/auth/logout');
    setUser(null);
  }, []);

  const updateProfile = useCallback(async (patch) => {
    const { user } = await api.patch('/auth/me', patch);
    setUser(user);
    return user;
  }, []);

  return (
    <AuthContext.Provider value={{ user, config, loading, login, register, logout, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
