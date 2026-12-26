import type { D1Database } from '@cloudflare/workers-types';
import type { AuthUser } from '@shared/schemas';

export type { AuthUser };

export interface CloudflareSendEmailBinding {
  send(message: {
    to: string | string[];
    from: string | { email: string; name?: string };
    subject: string;
    text?: string;
    html?: string;
  }): Promise<{ messageId?: string }>;
}

export interface Env {
  DB: D1Database;
  AUTH_SECRET?: string;
  SESSION_SECRET?: string;
  ALLOW_DEV_OTP?: string;
  EMAIL?: CloudflareSendEmailBinding;
  CF_ACCOUNT_ID?: string;
  CF_EMAIL_API_TOKEN?: string;
  MAIL_FROM?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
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
