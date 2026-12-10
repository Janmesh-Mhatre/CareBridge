import { createSupabaseUserClient } from '../config/supabase.js';
import type { Profile } from '../types/index.js';
import { NotFoundError } from '../utils/errors.js';
import type { UpdateProfileInput } from '../validators/profile.js';
import { recordAuditLog } from './auditService.js';

export async function getMyProfile(userId: string, accessToken: string): Promise<Profile> {
  const client = createSupabaseUserClient(accessToken);
  const { data, error } = await client
    .from('profiles')
    .select('id, carebridge_id, full_name, role, created_at, updated_at')
    .eq('id', userId)
    .single<Profile>();

  if (error || !data) {
    throw new NotFoundError('Profile not found');
  }

  return data;
}

export async function updateMyProfile(
  userId: string,
  accessToken: string,
  input: UpdateProfileInput
): Promise<Profile> {
  const client = createSupabaseUserClient(accessToken);
  const { data, error } = await client
    .from('profiles')
    .update({ full_name: input.full_name })
    .eq('id', userId)
    .select('id, carebridge_id, full_name, role, created_at, updated_at')
    .single<Profile>();

  if (error || !data) {
    throw new NotFoundError('Unable to update profile');
  }

  await recordAuditLog({
    actorId: userId,
    action: 'profile.update',
    resourceType: 'profile',
    resourceId: userId,
  });

  return data;
}
