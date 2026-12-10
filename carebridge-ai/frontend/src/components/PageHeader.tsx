import type { ReactNode } from 'react';
export default function PageHeader({ title, meta, actions }: { title: string; meta?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div><h1>{title}</h1>{meta && <p className="hint">{meta}</p>}</div>
      {actions && <div className="row">{actions}</div>}
    </header>
  );
}
