import { timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { createSupabaseUserClient, supabaseAdmin } from '../config/supabase.js';
import type { Profile, Role } from '../types/index.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/errors.js';
import type { AtlassianMappingInput, LoginInput, RegisterInput } from '../validators/auth.js';
import { recordAuditLog } from './auditService.js';

function verifyDoctorProvisionSecret(providedSecret?: string): boolean {
  if (!env.DOCTOR_PROVISION_SECRET || !providedSecret) {
    return false;
  }
  const expected = Buffer.from(env.DOCTOR_PROVISION_SECRET, 'utf8');
  const received = Buffer.from(providedSecret, 'utf8');
  if (expected.length !== received.length) {
    return false;
  }
  return timingSafeEqual(expected, received);
}

export function toInternalAuthEmail(carebridgeId: string): string {
  return `${carebridgeId.toLowerCase()}@auth.carebridge.local`;
}

export async function generateNextCareBridgeId(role: Role): Promise<string> {
  const prefix = role === 'doctor' ? 'CB-DOC-' : 'CB-PAT-';
  const baseNumber = role === 'doctor' ? 1001 : 2001;

  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('carebridge_id')
    .eq('role', role)
    .order('carebridge_id', { ascending: false })
    .limit(1);

  if (error || !data || data.length === 0) {
    return `${prefix}${baseNumber}`;
  }

  const latest = String(data[0].carebridge_id ?? '');
  const match = latest.match(/(\d+)$/);
  const nextNumber = match ? Math.max(baseNumber, Number.parseInt(match[1], 10) + 1) : baseNumber;
  return `${prefix}${nextNumber}`;
}

export async function registerUser(
  input: RegisterInput,
  doctorProvisionSecret?: string
) {
  let assignedRole: Role = 'patient';

  if (input.role === 'doctor') {
    if (!verifyDoctorProvisionSecret(doctorProvisionSecret)) {
      throw new ForbiddenError(
        'Doctor accounts must be provisioned by an authorized administrator.',
        'DOCTOR_PROVISION_REQUIRED'
      );
    }
    assignedRole = 'doctor';
  }

  const carebridgeId = await generateNextCareBridgeId(assignedRole);
  const internalEmail = toInternalAuthEmail(carebridgeId);

  const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
    email: internalEmail,
    password: input.password,
    email_confirm: true,
    user_metadata: {
      carebridge_id: carebridgeId,
      full_name: input.full_name,
      role: assignedRole,
    },
  });

  if (createError || !created.user) {
    throw new BadRequestError(createError?.message || 'Unable to register user');
  }

  const userId = created.user.id;

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .insert({
      id: userId,
      carebridge_id: carebridgeId,
      full_name: input.full_name,
      email: internalEmail,
      role: assignedRole,
    })
    .select('id, carebridge_id, full_name, role, created_at, updated_at')
    .single<Omit<Profile, 'email'>>();

  if (profileError || !profile) {
    await supabaseAdmin.auth.admin.deleteUser(userId);
    throw new BadRequestError('Failed to initialize user profile');
  }

  await recordAuditLog({
    actorId: profile.id,
    action: 'user.register',
    resourceType: 'profile',
    resourceId: profile.id,
  });

  const userClient = createSupabaseUserClient();
  const { data: signInData, error: signInError } = await userClient.auth.signInWithPassword({
    email: internalEmail,
    password: input.password,
  });

  if (signInError || !signInData.session) {
    return {
      user: {
        id: profile.id,
        carebridge_id: profile.carebridge_id,
        full_name: profile.full_name,
        role: profile.role,
      },
      session: null,
    };
  }

  return {
    user: {
      id: profile.id,
      carebridge_id: profile.carebridge_id,
      full_name: profile.full_name,
      role: profile.role,
    },
    session: {
      access_token: signInData.session.access_token,
      refresh_token: signInData.session.refresh_token,
      expires_at: signInData.session.expires_at,
    },
  };
}

export async function loginUser(input: LoginInput) {
  const normalizedId = input.carebridge_id.trim().toUpperCase();

  // Server-side mapping: CareBridge ID -> internal Supabase Auth email
  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('id, carebridge_id, full_name, email, role')
    .eq('carebridge_id', normalizedId)
    .maybeSingle<Pick<Profile, 'id' | 'carebridge_id' | 'full_name' | 'role'> & { email: string }>();

  // Never reveal whether a particular CareBridge ID exists
  if (profileError || !profile?.email) {
    throw new UnauthorizedError('Invalid CareBridge ID or password', 'INVALID_CREDENTIALS');
  }

  const userClient = createSupabaseUserClient();
  const { data, error } = await userClient.auth.signInWithPassword({
    email: profile.email,
    password: input.password,
  });

  if (error || !data.user || !data.session) {
    throw new UnauthorizedError('Invalid CareBridge ID or password', 'INVALID_CREDENTIALS');
  }

  await recordAuditLog({
    actorId: profile.id,
    action: 'user.login',
    resourceType: 'session',
    resourceId: profile.id,
  });

  return {
    user: {
      id: profile.id,
      carebridge_id: profile.carebridge_id,
      full_name: profile.full_name,
      role: profile.role,
    },
    session: {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at,
    },
  };
}

export async function logoutUser(userId: string, accessToken: string): Promise<void> {
  const userClient = createSupabaseUserClient(accessToken);
  await userClient.auth.signOut();

  await recordAuditLog({
    actorId: userId,
    action: 'user.logout',
    resourceType: 'session',
    resourceId: userId,
  });
}

export async function setDoctorAtlassianMapping(
  input: AtlassianMappingInput,
  provisionSecret?: string
): Promise<{ carebridge_id: string; atlassian_account_id: string | null }> {
  if (!verifyDoctorProvisionSecret(provisionSecret)) {
    throw new ForbiddenError(
      'Only an authorized administrator can manage Atlassian account mappings',
      'DOCTOR_PROVISION_REQUIRED'
    );
  }

  const { data: profile, error: lookupErr } = await supabaseAdmin
    .from('profiles')
    .select('id, carebridge_id, role')
    .eq('carebridge_id', input.carebridge_id)
    .maybeSingle<{ id: string; carebridge_id: string; role: Role }>();

  if (lookupErr || !profile) {
    throw new NotFoundError('Doctor profile not found');
  }
  if (profile.role !== 'doctor') {
    throw new ForbiddenError('Atlassian account mapping is restricted to doctor accounts');
  }

  const { error: updateErr } = await supabaseAdmin
    .from('profiles')
    .update({ atlassian_account_id: input.atlassian_account_id })
    .eq('id', profile.id);

  if (updateErr) {
    if (updateErr.code === '23505') {
      throw new ConflictError('This Atlassian account ID is already mapped to another doctor');
    }
    throw new BadRequestError('Unable to update Atlassian account mapping');
  }

  await recordAuditLog({
    actorId: profile.id,
    action: 'profile.atlassian_mapping.update',
    resourceType: 'profile',
    resourceId: profile.id,
  });

  return {
    carebridge_id: profile.carebridge_id,
    atlassian_account_id: input.atlassian_account_id,
  };
}
