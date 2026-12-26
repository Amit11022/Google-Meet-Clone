import React, { createContext, useContext, useState } from 'react';

export interface AuthUser {
  id: string;
  name: string;
  email?: string;
  role: 'user' | 'guest';
}

interface AuthContextValue {
  user: AuthUser | null;
  signInDemo: (name: string, email: string) => void;
  joinAsGuest: (name: string) => void;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const STORAGE_KEY = 'meeting-point-mock-user';

/**
 * Phase 2 client-side auth state.
 * In Phase 3 this context will connect to `/api/auth/login`, `/api/auth/register`,
 * and `/api/auth/guest` backed by MongoDB and signed JWTs.
 */
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
      return null;
    }
  });

  const persist = (next: AuthUser | null) => {
    setUser(next);
    try {
      if (next) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      else sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore sessionStorage errors
    }
  };

  const signInDemo = (name: string, email: string) => {
    persist({
      id: `user-${Date.now()}`,
      name: name.trim() || email.split('@')[0] || 'Member',
      email: email.trim(),
      role: 'user',
    });
  };

  const joinAsGuest = (name: string) => {
    persist({
      id: `guest-${Date.now()}`,
      name: name.trim() || 'Guest',
      role: 'guest',
    });
  };

  const signOut = () => persist(null);

  return (
    <AuthContext.Provider value={{ user, signInDemo, joinAsGuest, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
