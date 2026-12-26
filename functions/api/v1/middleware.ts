import { zValidator } from '@hono/zod-validator';
import { and, eq, gt } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import type { Context, MiddlewareHandler } from 'hono';
import type { ZodType } from 'zod';
import { sessions, users } from '../../db/schema';
import { type AppBindings, apiError } from './types';

const encoder = new TextEncoder();
const ALLOWED_MOBILE_ORIGINS = new Set(['capacitor://localhost', 'ionic://localhost']);

export function isLocalRequest(request: Request): boolean {
  try {
    const { hostname } = new URL(request.url);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return false;
  }
}

export function getAuthSecret(env: AppBindings['Bindings'], request?: Request): string {
  const configured = env.AUTH_SECRET || env.SESSION_SECRET;
  if (configured) return configured;
  if (!request || isLocalRequest(request)) {
    return 'pace-dev-fallback-secret';
  }
  throw new Error('AUTH_SECRET is not configured in production environment');
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function validateJson<T extends ZodType>(schema: T) {
  return zValidator('json', schema, (result, c) => {
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      return c.json(
        apiError(
          'VALIDATION_ERROR',
          firstIssue?.message ?? 'Geçersiz istek verisi.',
          result.error.flatten(),
        ),
        400,
      );
    }
    return undefined;
  });
}

export async function sha256Hex(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hmacHex(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomTokenHex(bytes = 32): string {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(data, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateRecoveryCode(): string {
  const raw = randomTokenHex(24).toUpperCase();
  const parts = raw.match(/.{1,8}/g);
  return parts ? parts.join('-') : raw;
}

export async function hashRecoveryCode(
  secret: string,
  email: string,
  code: string,
): Promise<string> {
  const normalized = code.replace(/[^a-f0-9]/gi, '').toLowerCase();
  return hmacHex(secret, `recovery:${email.toLowerCase()}:${normalized}`);
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function derivePasswordHash(
  password: string,
  salt: string,
  iterations = 100_000,
): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: encoder.encode(salt), iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function checkRateLimit(
  c: Context<AppBindings>,
  key: string,
  maxCount: number,
): Promise<boolean> {
  if (!c.env?.DB) return true;
  const keyHash = await hmacHex(getAuthSecret(c.env, c.req.raw), `rl:${key}`);
  const windowStart = Math.floor(Date.now() / 900_000);

  const row = await c.env.DB.prepare(
    `INSERT INTO rate_limits (key_hash, window_start, count)
     VALUES (?, ?, 1)
     ON CONFLICT(key_hash) DO UPDATE SET
       count = CASE WHEN rate_limits.window_start = excluded.window_start THEN rate_limits.count + 1 ELSE 1 END,
       window_start = excluded.window_start
     RETURNING count`,
  )
    .bind(keyHash, windowStart)
    .first<{ count: number }>();

  return (row?.count ?? 1) <= maxCount;
}

export function clientIpKey(c: Context<AppBindings>): string {
  const cfIp = c.req.header('CF-Connecting-IP');
  if (cfIp) return cfIp;
  const xff = c.req.header('X-Forwarded-For')?.split(',')[0]?.trim();
  if (xff) return xff;
  return `ua:${(c.req.header('User-Agent') || 'anon').slice(0, 32)}`;
}

function readCookie(request: Request, name: string): string | null {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const trimmed = part.trim();
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    if (trimmed.slice(0, eqIdx) === name) {
      return trimmed.slice(eqIdx + 1);
    }
  }
  return null;
}

export function readSessionToken(request: Request): string | null {
  const auth = request.headers.get('Authorization') || '';
  if (auth.startsWith('Bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer) return bearer;
  }
  const hostCookie = readCookie(request, '__Host-pace_session');
  if (hostCookie) return hostCookie;
  const devCookie = readCookie(request, 'pace_session');
  if (devCookie) return devCookie;
  return null;
}

export function buildSessionCookie(request: Request, token: string): string {
  const isHttps = request.url.startsWith('https://');
  const maxAge = 60 * 60 * 24 * 30;
  if (isHttps) {
    return `__Host-pace_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
  }
  return `pace_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

export function buildClearSessionCookie(request: Request): string {
  const isHttps = request.url.startsWith('https://');
  if (isHttps) {
    return '__Host-pace_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
  }
  return 'pace_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
}

export const csrfMiddleware: MiddlewareHandler<AppBindings> = async (c, next) => {
  const method = c.req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return next();
  }

  const hasCookie = Boolean(c.req.header('Cookie'));
  const authHeader = c.req.header('Authorization') || '';
  if (authHeader.startsWith('Bearer ') && !hasCookie) {
    return next();
  }

  const targetOrigin = new URL(c.req.url).origin;
  const origin = c.req.header('Origin');
  if (origin) {
    try {
      const parsed = new URL(origin).origin;
      if (
        parsed === targetOrigin ||
        ALLOWED_MOBILE_ORIGINS.has(parsed) ||
        (isLocalRequest(c.req.raw) && parsed === 'http://localhost')
      ) {
        return next();
      }
      return c.json(apiError('CSRF_FORBIDDEN', 'Geçersiz istek kaynağı.'), 403);
    } catch {
      return c.json(apiError('CSRF_FORBIDDEN', 'Geçersiz istek kaynağı.'), 403);
    }
  }

  const secFetch = c.req.header('Sec-Fetch-Site');
  if (secFetch === 'same-origin' || secFetch === 'none') {
    return next();
  }

  const referer = c.req.header('Referer');
  if (referer) {
    try {
      if (new URL(referer).origin === targetOrigin) {
        return next();
      }
    } catch {
      return c.json(apiError('CSRF_FORBIDDEN', 'Geçersiz istek kaynağı.'), 403);
    }
  }

  if (!hasCookie) {
    return next();
  }

  return c.json(apiError('CSRF_FORBIDDEN', 'İstek kaynağı doğrulanamadı.'), 403);
};

export const sessionMiddleware: MiddlewareHandler<AppBindings> = async (c, next) => {
  c.set('user', null);
  if (!c.env?.DB) {
    return next();
  }

  const token = readSessionToken(c.req.raw);
  if (!token) {
    return next();
  }

  const tokenHash = await sha256Hex(token);
  const now = new Date().toISOString();
  const db = drizzle(c.env.DB);
  const row = await db
    .select({
      id: users.id,
      email: users.email,
      username: users.username,
      usernameChangedAt: users.usernameChangedAt,
      hasPassword: users.hasPassword,
      displayName: users.displayName,
      weekStart: users.weekStart,
      timezone: users.timezone,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
    .get();

  if (row) {
    c.set('user', {
      id: row.id,
      email: row.email,
      username: row.username ?? null,
      usernameChangedAt: row.usernameChangedAt ?? null,
      hasPassword: Boolean(row.hasPassword),
      displayName: row.displayName ?? '',
      weekStart: row.weekStart === 0 ? 0 : 1,
      timezone: row.timezone || 'Europe/Istanbul',
    });
  }

  return next();
};

export const requireAuth: MiddlewareHandler<AppBindings> = async (c, next) => {
  if (!c.get('user')) {
    return c.json(apiError('UNAUTHORIZED', 'Bu işlem için oturum açmalısın.'), 401);
  }
  return next();
};
