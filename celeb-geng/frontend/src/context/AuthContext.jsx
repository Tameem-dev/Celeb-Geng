import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getToken());

  useEffect(() => {
    if (!getToken()) return;
    api.get('/api/auth/me')
      .then((r) => setUser(r.user))
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  const accept = useCallback((r) => { setToken(r.token); setUser(r.user); return r.user; }, []);

  const value = useMemo(() => ({
    user, loading, isAdmin: user?.role === 'admin',
    login: async (email, password) => accept(await api.post('/api/auth/login', { email, password })),
    register: async (data) => accept(await api.post('/api/auth/register', data)),
    logout: () => { setToken(null); setUser(null); },
    setUser,
  }), [user, loading, accept]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
