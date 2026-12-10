export type Role = 'doctor' | 'patient';
export type Tone = 'neutral' | 'attention' | 'done' | 'error';
export type SummaryStatus = 'draft' | 'awaiting_approval' | 'approved' | 'published';
export type QuestionStatus = 'received' | 'under_review' | 'answered';
export type FollowUpStatus = 'pending' | 'in_progress' | 'overdue' | 'resolved';

export interface Patient { ref: string; name: string; lastConsultation: string; nextFollowUp?: string }
export interface Summary {
  id: string; patientRef: string; date: string; status: SummaryStatus;
  clinicalSummary: string; patientExplanation: string; checklist: string[];
  approvedBy?: string; approvedOn?: string;
}
export interface Instruction { id: string; patientRef: string; text: string; date?: string; approvedOn: string }
export interface Question {
  id: string; patientRef: string; text: string; category: string; received: string;
  status: QuestionStatus; owner: string; response?: string; respondedBy?: string;
}
export interface FollowUp {
  id: string; patientRef: string; action: string; patientLabel?: string; owner: string;
  due: string; status: FollowUpStatus; patientFacing: boolean;
}
