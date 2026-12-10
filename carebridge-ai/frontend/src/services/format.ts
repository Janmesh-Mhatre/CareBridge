import { DEMO_TODAY } from './mockData';
export const fmtDate = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export const daysSince = (iso: string) =>
  Math.round((Date.parse(DEMO_TODAY) - Date.parse(iso)) / 86400000);
export const ageLabel = (iso: string) => {
  const d = daysSince(iso);
  return d <= 0 ? 'Today' : d === 1 ? '1 day' : `${d} days`;
};
