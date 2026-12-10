import { timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { createSupabaseUserClient, supabaseAdmin } from '../config/supabase.js';
import type { Profile, Role } from '../types/index.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
} from '../utils/errors.js';
import type { LoginInput, RegisterInput } from '../validators/auth.js';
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

  // Create user via Supabase Auth admin API so email confirmation and role metadata
  // are controlled server-side.
  const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: {
      full_name: input.full_name,
      role: assignedRole,
    },
  });

  if (createError || !created.user) {
    const msg = createError?.message?.toLowerCase() ?? '';
    if (msg.includes('already') || msg.includes('exists') || msg.includes('registered')) {
      throw new ConflictError('An account with this email already exists', 'EMAIL_EXISTS');
    }
    throw new BadRequestError(createError?.message || 'Unable to register user');
  }

  const userId = created.user.id;

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .insert({
      id: userId,
      full_name: input.full_name,
      email: input.email.toLowerCase(),
      role: assignedRole,
    })
    .select('id, full_name, email, role, created_at, updated_at')
    .single<Profile>();

  if (profileError || !profile) {
    // Roll back auth user to avoid orphaned accounts
    await supabaseAdmin.auth.admin.deleteUser(userId);
    throw new BadRequestError('Failed to initialize user profile');
  }

  await recordAuditLog({
    actorId: profile.id,
    action: 'user.register',
    resourceType: 'profile',
    resourceId: profile.id,
  });

  // Sign in to return a valid session token
  const userClient = createSupabaseUserClient();
  const { data: signInData, error: signInError } = await userClient.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });

  if (signInError || !signInData.session) {
    return {
      user: {
        id: profile.id,
        email: profile.email,
        full_name: profile.full_name,
        role: profile.role,
      },
      session: null,
    };
  }

  return {
    user: {
      id: profile.id,
      email: profile.email,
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
  const userClient = createSupabaseUserClient();
  const { data, error } = await userClient.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });

  if (error || !data.user || !data.session) {
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, email, role, created_at, updated_at')
    .eq('id', data.user.id)
    .single<Profile>();

  if (profileError || !profile) {
    throw new UnauthorizedError('User profile not found', 'PROFILE_NOT_FOUND');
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
      email: profile.email,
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
