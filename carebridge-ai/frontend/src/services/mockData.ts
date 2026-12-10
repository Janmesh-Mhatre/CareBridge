// Synthetic demonstration data only. No real patient information.
import type { FollowUp, Instruction, Patient, Question, Summary } from '../types';

export const DEMO_TODAY = '2026-12-10';
export const DEMO_PATIENT_REF = 'P-1042';
export const doctor = { id: 'D-2001', name: 'Dr. A. Fernandes' };
export const owners = ['Dr. A. Fernandes', 'N. Rao (clinic desk)', 'S. Pinto (nurse)'];

export const patients: Patient[] = [
  { ref: 'P-1042', name: 'Riya Mehta', lastConsultation: '2026-12-08', nextFollowUp: '2026-12-15' },
  { ref: 'P-1057', name: 'Sameer Khan', lastConsultation: '2026-12-03', nextFollowUp: '2026-12-06' },
  { ref: 'P-1063', name: "Lena D'Souza", lastConsultation: '2026-11-28', nextFollowUp: '2026-12-04' },
  { ref: 'P-1071', name: 'Arjun Patil', lastConsultation: '2026-12-09', nextFollowUp: '2026-12-14' },
];

export const summaries: Summary[] = [
  {
    id: 'S-301', patientRef: 'P-1071', date: '2026-12-09', status: 'awaiting_approval',
    clinicalSummary: 'Review of increased thirst and fatigue over 3 weeks. No acute findings on examination. Fasting blood sugar ordered.',
    patientExplanation: 'You told us you have been feeling more thirsty and tired. Your check-up today did not show anything urgent. A fasting blood sugar test will help us understand the cause.',
    checklist: ['Complete fasting blood sugar test by 14 Dec', 'Book a return visit after the result'],
  },
  {
    id: 'S-298', patientRef: 'P-1057', date: '2026-12-03', status: 'draft',
    clinicalSummary: 'Routine review. Lipid panel requested. Continue current diet changes.',
    patientExplanation: 'Your visit was a routine review. We have asked for a blood test to check your cholesterol. Keep following the diet changes we discussed.',
    checklist: ['Complete lipid panel blood test', 'Continue diet changes'],
  },
  {
    id: 'S-295', patientRef: 'P-1042', date: '2026-12-08', status: 'published', approvedBy: 'Dr. A. Fernandes', approvedOn: '2026-12-08',
    clinicalSummary: 'Seasonal allergic rhinitis. Antihistamine started for 14 days. Nasal swab ordered to rule out infection.',
    patientExplanation: 'Your sneezing and blocked nose are caused by a seasonal allergy. Your doctor has started a daily allergy tablet for 14 days. A nasal swab test will check that there is no infection.',
    checklist: ['Complete nasal swab test by 12 Dec', 'Attend your follow-up visit on 15 Dec'],
  },
  {
    id: 'S-260', patientRef: 'P-1042', date: '2026-10-21', status: 'published', approvedBy: 'Dr. A. Fernandes', approvedOn: '2026-10-21',
    clinicalSummary: 'Annual check-up. Vitals normal. No changes to care.',
    patientExplanation: 'Your yearly check-up results were normal. No changes are needed to your care.',
    checklist: [],
  },
];

export const instructions: Instruction[] = [
  { id: 'I-1', patientRef: 'P-1042', text: 'Take the allergy tablet once a day at night for 14 days.', date: '8 to 22 Dec', approvedOn: '2026-12-08' },
  { id: 'I-2', patientRef: 'P-1042', text: 'Rinse your nose with saline spray twice a day.', approvedOn: '2026-12-08' },
  { id: 'I-3', patientRef: 'P-1042', text: 'Visit the clinic lab for a nasal swab test.', date: 'By 12 Dec', approvedOn: '2026-12-08' },
  { id: 'I-4', patientRef: 'P-1042', text: 'Come back for your follow-up visit.', date: '15 Dec', approvedOn: '2026-12-08' },
];

export const questions: Question[] = [
  { id: 'Q-88', patientRef: 'P-1042', text: 'Can I take the allergy tablet in the morning instead of at night?', category: 'Medication', received: '2026-12-09', status: 'under_review', owner: 'Dr. A. Fernandes' },
  { id: 'Q-85', patientRef: 'P-1057', text: 'My blood test report is ready. Do I need to book a new appointment?', category: 'Reports', received: '2026-12-05', status: 'received', owner: 'N. Rao (clinic desk)' },
  { id: 'Q-83', patientRef: 'P-1063', text: 'When should I expect my lab results?', category: 'Reports', received: '2026-12-01', status: 'received', owner: 'N. Rao (clinic desk)' },
  { id: 'Q-80', patientRef: 'P-1042', text: 'Is it fine to exercise outdoors?', category: 'General', received: '2026-10-23', status: 'answered', owner: 'Dr. A. Fernandes', response: 'Yes, light exercise is fine. Avoid dusty areas on high-pollen days.', respondedBy: 'Dr. A. Fernandes' },
];

export const followUps: FollowUp[] = [
  { id: 'F-41', patientRef: 'P-1057', action: 'Review lipid panel report', owner: 'Dr. A. Fernandes', due: '2026-12-06', status: 'overdue', patientFacing: false },
  { id: 'F-46', patientRef: 'P-1063', action: 'Call patient with lab results', owner: 'N. Rao (clinic desk)', due: '2026-12-04', status: 'overdue', patientFacing: false },
  { id: 'F-44', patientRef: 'P-1071', action: 'Fasting blood sugar test', owner: 'S. Pinto (nurse)', due: '2026-12-14', status: 'in_progress', patientFacing: true, patientLabel: 'Complete your blood sugar test' },
  { id: 'F-45', patientRef: 'P-1042', action: 'Nasal swab test', owner: 'S. Pinto (nurse)', due: '2026-12-12', status: 'pending', patientFacing: true, patientLabel: 'Complete your nasal swab test' },
  { id: 'F-42', patientRef: 'P-1042', action: 'Return visit', owner: 'Dr. A. Fernandes', due: '2026-12-15', status: 'pending', patientFacing: true, patientLabel: 'Attend your follow-up visit' },
  { id: 'F-43', patientRef: 'P-1042', action: 'Patient to review care instructions', owner: 'Dr. A. Fernandes', due: '2026-12-10', status: 'resolved', patientFacing: true, patientLabel: 'Read your care instructions' },
];

export const patientName = (ref: string) => patients.find(p => p.ref === ref)?.name ?? ref;
