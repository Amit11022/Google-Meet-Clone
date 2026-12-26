import React, { createContext, useContext, useEffect, useState } from 'react';
import type { UserDTO } from '@meeting-point/shared';
import { api } from '../api/client';

export type AuthUser = UserDTO;

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  joinAsGuest: (name: string) => Promise<string>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const TOKEN_KEY = 'meeting-point-token';
const USER_KEY = 'meeting-point-user';

/**
 * Real JWT auth context connected to `/api/auth/*` (MongoDB-backed users + guest JWTs).
 * Session persists in `sessionStorage` so two browser tabs can sign in as different
 * participants independently during testing!
 */
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  });

  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const raw = sessionStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
      return null;
    }
  });

  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(token));

  const persist = (nextToken: string | null, nextUser: AuthUser | null) => {
    setToken(nextToken);
    setUser(nextUser);
    try {
      if (nextToken && nextUser) {
        sessionStorage.setItem(TOKEN_KEY, nextToken);
        sessionStorage.setItem(USER_KEY, JSON.stringify(nextUser));
      } else {
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(USER_KEY);
      }
    } catch {
      // Ignore storage quota / privacy errors
    }
  };

  // Validate saved JWT on load
  useEffect(() => {
    if (!token) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    api
      .me(token)
      .then((res) => {
        if (!cancelled) {
          persist(token, res.user);
        }
      })
      .catch(() => {
        if (!cancelled) {
          persist(null, null);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api.login({ email, password });
    persist(res.token, res.user);
  };

  const register = async (name: string, email: string, password: string) => {
    const res = await api.register({ name, email, password });
    persist(res.token, res.user);
  };

  const joinAsGuest = async (name: string): Promise<string> => {
    const res = await api.guest(name);
    persist(res.token, res.user);
    return res.token;
  };

  const signOut = () => persist(null, null);

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, register, joinAsGuest, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
