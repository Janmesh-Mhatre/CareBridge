import { supabaseAdmin } from '../config/supabase.js';
import { logger } from '../utils/logger.js';

export interface AuditEntryInput {
  actorId: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
}

/**
 * Records a security/access audit event without storing sensitive medical content.
 */
export async function recordAuditLog(entry: AuditEntryInput): Promise<void> {
  const { error } = await supabaseAdmin.from('audit_logs').insert({
    actor_id: entry.actorId,
    action: entry.action,
    resource_type: entry.resourceType,
    resource_id: entry.resourceId ?? null,
  });

  if (error) {
    logger.warn('Failed to write audit log', {
      action: entry.action,
      resourceType: entry.resourceType,
      reason: error.message,
    });
  }
}
