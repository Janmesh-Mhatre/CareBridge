import { createContext, useContext, useState, type ReactNode } from 'react';
import type { Role } from '../types';

// UI-only session placeholder. The backend must verify the real role and permissions.
interface Session { role: Role; userId: string }
interface Auth { session: Session | null; signIn: (s: Session) => void; signOut: () => void }
const Ctx = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  return <Ctx.Provider value={{ session, signIn: setSession, signOut: () => setSession(null) }}>{children}</Ctx.Provider>;
}
export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}
