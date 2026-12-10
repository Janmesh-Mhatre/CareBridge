// Detects workflow gaps for human review. No clinical judgement.
import { followUps, questions, summaries, patientName } from './mockData';
import { ageLabel, daysSince } from './format';

export type GapKind = 'question' | 'followup' | 'approval';
export interface Gap { id: string; kind: GapKind; title: string; patient: string; status: string; age: string; days: number; action: string; to: string }

export function buildGaps(): Gap[] {
  const q: Gap[] = questions.filter(x => x.status !== 'answered').map(x => ({
    id: x.id, kind: 'question', title: x.text, patient: `${patientName(x.patientRef)} (${x.patientRef})`,
    status: x.status, age: ageLabel(x.received), days: daysSince(x.received), action: 'Respond', to: '/doctor/inbox',
  }));
  const f: Gap[] = followUps.filter(x => x.status === 'overdue').map(x => ({
    id: x.id, kind: 'followup', title: x.action, patient: `${patientName(x.patientRef)} (${x.patientRef})`,
    status: x.status, age: `${daysSince(x.due)} days overdue`, days: daysSince(x.due), action: 'Update follow-up', to: '/doctor/follow-ups',
  }));
  const s: Gap[] = summaries.filter(x => x.status === 'awaiting_approval' || x.status === 'draft').map(x => ({
    id: x.id, kind: 'approval', title: 'Consultation summary', patient: `${patientName(x.patientRef)} (${x.patientRef})`,
    status: x.status, age: ageLabel(x.date), days: daysSince(x.date), action: 'Review summary', to: '/doctor/summaries',
  }));
  return [...q, ...f, ...s].sort((a, b) => b.days - a.days);
}
