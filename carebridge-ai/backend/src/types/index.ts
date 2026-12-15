import type { Request } from 'express';
import type { ProposedFollowUp } from '../validators/ai.js';

export type Role = 'doctor' | 'patient';

export type RelationshipStatus = 'active' | 'inactive' | 'pending';

export type ConsultationStatus = 'scheduled' | 'completed' | 'cancelled';

export type FollowUpStatus = 'pending' | 'in_progress' | 'overdue' | 'resolved';

export type AiApprovalStatus = 'draft' | 'approved' | 'rejected';

export type RequestStatus = 'new' | 'in_progress' | 'answered' | 'resolved';

export type RequestCategory =
  | 'Consultation clarification'
  | 'Instructions clarification'
  | 'Follow-up question'
  | 'Test/report-related question'
  | 'Other';

export type SyncStatus = 'pending' | 'synced' | 'failed';

export interface AtlassianSyncLink {
  id: string;
  resource_type: 'follow_up' | 'patient_request';
  resource_id: string;
  atlassian_product: 'jira' | 'jsm';
  external_id: string | null;
  external_key: string | null;
  sync_status: SyncStatus;
  retry_count: number;
  last_synced_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  carebridge_id: string;
  full_name: string;
  email?: string;
  role: Role;
  created_at: string;
  updated_at: string;
}

export interface DoctorPatientRelationship {
  id: string;
  doctor_id: string;
  patient_id: string;
  relationship_status: RelationshipStatus;
  created_at: string;
}

export interface Consultation {
  id: string;
  doctor_id: string;
  patient_id: string;
  consultation_date: string;
  reason_for_visit: string;
  consultation_notes: string;
  consultation_status: ConsultationStatus;
  patient_visible: boolean;
  created_at: string;
  updated_at: string;
}

export interface ConsultationAiDraft {
  id: string;
  consultation_id: string;
  doctor_id: string;
  patient_id: string;
  main_concern: string;
  consultation_summary: string;
  recorded_observations: string[];
  doctor_recorded_instructions: string[];
  patient_friendly_explanation: string;
  proposed_followups: ProposedFollowUp[];
  missing_information: string[];
  uncertainties: string[];
  ai_model: string;
  generated_at: string;
  last_edited_by: string | null;
  last_edited_at: string | null;
  approval_status: AiApprovalStatus;
  approved_by: string | null;
  approved_at: string | null;
  rejected_by: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface FollowUp {
  id: string;
  consultation_id: string | null;
  doctor_id: string;
  patient_id: string;
  title: string;
  instructions: string;
  due_date: string | null;
  status: FollowUpStatus;
  patient_visible: boolean;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  created_at: string;
}

export interface AuthenticatedUser {
  id: string;
  carebridgeId: string;
  role: Role;
  fullName: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  accessToken?: string;
}
