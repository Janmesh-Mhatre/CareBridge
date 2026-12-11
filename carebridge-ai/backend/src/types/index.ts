import type { Request } from 'express';

export type Role = 'doctor' | 'patient';

export type RelationshipStatus = 'active' | 'inactive' | 'pending';

export type ConsultationStatus = 'scheduled' | 'completed' | 'cancelled';

export type FollowUpStatus = 'pending' | 'in_progress' | 'overdue' | 'resolved';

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
