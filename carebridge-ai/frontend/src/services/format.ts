import { DEMO_TODAY } from './mockData';

export const fmtDate = (iso?: string | null) => {
  if (!iso) return 'Not set';
  const normalized = iso.includes('T') ? iso : `${iso}T00:00:00`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const daysSince = (iso: string) =>
  Math.round((Date.parse(DEMO_TODAY) - Date.parse(iso)) / 86400000);

export const ageLabel = (iso: string) => {
  const d = daysSince(iso);
  return d <= 0 ? 'Today' : d === 1 ? '1 day' : `${d} days`;
};
