import type { D1Database } from '@cloudflare/workers-types';

export interface Env {
  DB: D1Database;
  AUTH_SECRET?: string;
  SESSION_SECRET?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  username: string | null;
  displayName: string;
  weekStart: 0 | 1;
  timezone: string;
}

export interface AppBindings {
  Bindings: Env;
  Variables: {
    user: AuthUser | null;
  };
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId: string;
  };
}

export function apiError(code: string, message: string, details?: unknown): ApiErrorBody {
  return {
    error: {
      code,
      message,
      details,
      requestId: crypto.randomUUID(),
    },
  };
}
