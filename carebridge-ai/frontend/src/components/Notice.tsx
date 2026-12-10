import type { ReactNode } from 'react';
export type NoticeKind = 'info' | 'loading' | 'empty' | 'success' | 'validation' | 'error' | 'denied';
export default function Notice({ kind = 'info', children }: { kind?: NoticeKind; children: ReactNode }) {
  const live = kind === 'validation' || kind === 'error' || kind === 'denied';
  return <div className={`notice ${kind}`} role={live ? 'alert' : 'status'}>{children}</div>;
}
