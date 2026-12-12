import { DEMO_TODAY } from './mockData';

export const fmtDate = (iso?: string | null) => {
  if (!iso) return 'Not set';
  const normalized = iso.includes('T') ? iso : `${iso}T00:00:00`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const fmtDateTime = (iso?: string | null) => {
  if (!iso) return 'Not set';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const elapsedLabel = (iso?: string | null) => {
  if (!iso) return '';
  const diffMs = Date.now() - Date.parse(iso);
  if (Number.isNaN(diffMs) || diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? '1 day ago' : `${days} days ago`;
};

export const daysSince = (iso: string) =>
  Math.round((Date.parse(DEMO_TODAY) - Date.parse(iso)) / 86400000);

export const ageLabel = (iso: string) => {
  const d = daysSince(iso);
  return d <= 0 ? 'Today' : d === 1 ? '1 day' : `${d} days`;
};
