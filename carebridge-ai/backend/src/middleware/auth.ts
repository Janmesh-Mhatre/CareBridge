import type { NextFunction, Response } from 'express';
import { createSupabaseUserClient, supabaseAdmin } from '../config/supabase.js';
import type { AuthenticatedRequest, Profile } from '../types/index.js';
import { UnauthorizedError } from '../utils/errors.js';

function extractBearerToken(authHeader?: string): string | null {
  if (!authHeader) return null;
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1].trim()) {
    return null;
  }
  return parts[1].trim();
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return next(new UnauthorizedError('Missing or invalid Authorization header'));
    }

    const userClient = createSupabaseUserClient(token);
    const { data: userData, error: authError } = await userClient.auth.getUser(token);

    if (authError || !userData.user) {
      return next(new UnauthorizedError('Invalid or expired session token'));
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, carebridge_id, full_name, role')
      .eq('id', userData.user.id)
      .single<Pick<Profile, 'id' | 'carebridge_id' | 'full_name' | 'role'>>();

    if (profileError || !profile) {
      return next(new UnauthorizedError('User profile not found'));
    }

    req.accessToken = token;
    req.user = {
      id: profile.id,
      carebridgeId: profile.carebridge_id,
      role: profile.role,
      fullName: profile.full_name,
    };

    next();
  } catch (err) {
    next(err);
  }
}
