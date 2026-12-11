import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { authApi, setUnauthorizedHandler, type AuthUser } from '../services/api';
import type { Role } from '../types';

const TOKEN_STORAGE_KEY = 'carebridge_access_token';

export interface Session {
  role: Role;
  userId: string;
  carebridgeId: string;
  fullName: string;
  accessToken: string;
}

interface Auth {
  session: Session | null;
  loading: boolean;
  signIn: (carebridgeId: string, password: string) => Promise<Session>;
  register: (fullName: string, password: string) => Promise<Session>;
  signOut: () => Promise<void>;
  updateFullName: (fullName: string) => void;
}

const Ctx = createContext<Auth | null>(null);

function toSession(user: AuthUser, accessToken: string): Session {
  const carebridgeId = user.carebridge_id || user.carebridgeId || '';
  return {
    role: user.role,
    userId: user.id,
    carebridgeId,
    fullName: user.full_name || user.fullName || carebridgeId,
    accessToken,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(sessionStorage.getItem(TOKEN_STORAGE_KEY)));

  useEffect(() => {
    const token = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    authApi
      .me(token)
      .then(({ user }) => {
        if (!cancelled) {
          setSession(toSession(user, token));
        }
      })
      .catch(() => {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
        if (!cancelled) {
          setSession(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (carebridgeId: string, password: string): Promise<Session> => {
    const res = await authApi.login(carebridgeId, password);
    if (!res.session?.access_token) {
      throw new Error('No access token returned from authentication service.');
    }
    const nextSession = toSession(res.user, res.session.access_token);
    sessionStorage.setItem(TOKEN_STORAGE_KEY, nextSession.accessToken);
    setSession(nextSession);
    return nextSession;
  }, []);

  const register = useCallback(async (fullName: string, password: string): Promise<Session> => {
    const res = await authApi.register(fullName, password);
    if (!res.session?.access_token) {
      throw new Error('Registration succeeded, but no active session was returned. Please sign in.');
    }
    const nextSession = toSession(res.user, res.session.access_token);
    sessionStorage.setItem(TOKEN_STORAGE_KEY, nextSession.accessToken);
    setSession(nextSession);
    return nextSession;
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    const token = session?.accessToken || sessionStorage.getItem(TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    setSession(null);
    if (token) {
      try {
        await authApi.logout(token);
      } catch {
        // Local session is already cleared
      }
    }
  }, [session?.accessToken]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      setSession(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const updateFullName = useCallback((fullName: string) => {
    setSession((prev) => (prev ? { ...prev, fullName } : prev));
  }, []);

  return (
    <Ctx.Provider value={{ session, loading, signIn, register, signOut, updateFullName }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}
