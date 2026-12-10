import { Navigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '../context/AuthContext';
import type { Role } from '../types';
import Notice from './Notice';

export default function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { session, loading } = useAuth();
  if (loading) {
    return <div className="center-page"><p className="hint">Verifying session…</p></div>;
  }
  if (!session) return <Navigate to="/" replace />;
  if (session.role !== role) {
    return (
      <div className="center-page">
        <Notice kind="denied">You do not have permission to view this page.</Notice>
        <a href="/">Return to sign in</a>
      </div>
    );
  }
  return <>{children}</>;
}
