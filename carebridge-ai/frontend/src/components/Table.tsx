import type { ReactNode } from 'react';
export interface Column<T> { label: string; render: (row: T) => ReactNode }
export default function Table<T extends { id?: string; ref?: string }>({ columns, rows, empty }: { columns: Column<T>[]; rows: T[]; empty: string }) {
  if (!rows.length) return <p className="empty">{empty}</p>;
  return (
    <table className="table">
      <thead><tr>{columns.map(c => <th key={c.label}>{c.label}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.id ?? r.ref ?? i}>{columns.map(c => <td key={c.label} data-label={c.label}>{c.render(r)}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}
