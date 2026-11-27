import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, registerLogoutCallback, setAccessToken } from '../api/client';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: Record<string, unknown>) => Promise<{ user: User; message: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const handleForcedLogout = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    registerLogoutCallback(handleForcedLogout);
  }, [handleForcedLogout]);

  // Silent session restoration via HttpOnly refresh cookie
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.get('/auth/session');
        const token = res.data?.data?.accessToken as string | null | undefined;
        const restoredUser = res.data?.data?.user as User | null | undefined;
        if (active && token && restoredUser) {
          setAccessToken(token);
          setUser(restoredUser);
        }
      } catch {
        // Not signed in yet
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const res = await api.post('/auth/login', { email, password });
    const token = res.data.data.accessToken as string;
    const loggedInUser = res.data.data.user as User;
    setAccessToken(token);
    setUser(loggedInUser);
    return loggedInUser;
  }, []);

  const register = useCallback(async (payload: Record<string, unknown>) => {
    const res = await api.post('/auth/register', payload);
    const token = res.data.data.accessToken as string;
    const createdUser = res.data.data.user as User;
    setAccessToken(token);
    setUser(createdUser);
    return { user: createdUser, message: res.data.message as string };
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    setAccessToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.get('/auth/me');
      if (res.data?.data?.user) {
        setUser(res.data.data.user);
      }
    } catch {
      // ignore
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
