import type { Tone } from '../types';

const MAP: Record<string, [string, Tone]> = {
  draft: ['Draft', 'neutral'],
  awaiting_approval: ['Awaiting approval', 'attention'],
  approved: ['Approved, not published', 'neutral'],
  published: ['Approved and published', 'done'],
  rejected: ['Rejected', 'error'],
  new: ['New', 'attention'],
  received: ['Received', 'neutral'],
  under_review: ['Under review', 'attention'],
  answered: ['Answered', 'done'],
  pending: ['Pending', 'attention'],
  in_progress: ['In progress', 'neutral'],
  overdue: ['Overdue', 'error'],
  resolved: ['Resolved', 'done'],
};

export default function StatusBadge({ status, label }: { status: string; label?: string }) {
  const [text, tone] = MAP[status] ?? [status, 'neutral'];
  return <span className={`badge ${tone}`}>{label ?? text}</span>;
}
