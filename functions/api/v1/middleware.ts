import { and, eq, gt } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import type { Context, MiddlewareHandler } from 'hono';
import { rateLimits, sessions, users } from '../../db/schema';
import { type AppBindings, apiError } from './types';

const encoder = new TextEncoder();
const ALLOWED_MOBILE_ORIGINS = new Set([
  'capacitor://localhost',
  'http://localhost',
  'ionic://localhost',
]);

export function getAuthSecret(env: AppBindings['Bindings']): string {
  return env.AUTH_SECRET || env.SESSION_SECRET || 'pace-dev-fallback-secret';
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
  const db = drizzle(c.env.DB);
  const keyHash = await hmacHex(getAuthSecret(c.env), `rl:${key}`);
  const windowStart = Math.floor(Date.now() / 900_000);
  const existing = await db.select().from(rateLimits).where(eq(rateLimits.keyHash, keyHash)).get();

  if (!existing) {
    await db.insert(rateLimits).values({ keyHash, windowStart, count: 1 });
    return true;
  }

  const nextCount = existing.windowStart === windowStart ? existing.count + 1 : 1;
  await db
    .update(rateLimits)
    .set({ windowStart, count: nextCount })
    .where(eq(rateLimits.keyHash, keyHash));
  return nextCount <= maxCount;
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
  const hostCookie = readCookie(request, '__Host-pace_session');
  if (hostCookie) return hostCookie;
  const devCookie = readCookie(request, 'pace_session');
  if (devCookie) return devCookie;
  const auth = request.headers.get('Authorization') || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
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

  const authHeader = c.req.header('Authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    return next();
  }

  const targetOrigin = new URL(c.req.url).origin;
  const origin = c.req.header('Origin');
  if (origin) {
    try {
      const parsed = new URL(origin).origin;
      if (parsed === targetOrigin || ALLOWED_MOBILE_ORIGINS.has(parsed)) {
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

  // Allow non-browser / test requests without Origin or Referer only when no cookie is attached
  if (!c.req.header('Cookie')) {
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
