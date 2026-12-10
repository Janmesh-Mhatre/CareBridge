import type { Role } from '../types';

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') ||
  'http://localhost:5000/api';

export interface AuthUser {
  id: string;
  carebridge_id?: string;
  carebridgeId?: string;
  full_name?: string;
  fullName?: string;
  role: Role;
}

export interface AuthResponse {
  user: AuthUser;
  session: {
    access_token: string;
    refresh_token: string;
    expires_at?: number;
  } | null;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError('Unable to reach the CareBridge backend server.', 0, 'NETWORK_ERROR');
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message = data?.error?.message || `Request failed (${res.status})`;
    const code = data?.error?.code || 'API_ERROR';
    throw new ApiError(message, res.status, code);
  }

  return data as T;
}

export const authApi = {
  login(carebridge_id: string, password: string) {
    return request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ carebridge_id, password }),
    });
  },

  register(full_name: string, password: string) {
    return request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ full_name, password, role: 'patient' }),
    });
  },

  me(token: string) {
    return request<{ user: AuthUser }>('/auth/me', { method: 'GET' }, token);
  },

  logout(token: string) {
    return request<{ message: string }>('/auth/logout', { method: 'POST' }, token);
  },
};

export const profileApi = {
  getMe(token: string) {
    return request<{ profile: AuthUser }>('/profiles/me', { method: 'GET' }, token);
  },
};
