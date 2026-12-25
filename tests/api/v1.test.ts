import { describe, expect, it } from 'vitest';
import { app } from '../../functions/api/v1/[[route]]';

describe('Hono /api/v1 contract', () => {
  it('returns health status and capabilities', async () => {
    const healthRes = await app.request('http://localhost/api/v1/health');
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { ok: boolean; version: number };
    expect(health.ok).toBe(true);
    expect(health.version).toBe(2);

    const capRes = await app.request('http://localhost/api/v1/auth/capabilities');
    expect(capRes.status).toBe(200);
    const cap = (await capRes.json()) as { version: number; pushEnabled: boolean };
    expect(cap.version).toBe(2);
    expect(cap.pushEnabled).toBe(false);

    const keyRes = await app.request('http://localhost/api/v1/notifications/push/public-key');
    expect(keyRes.status).toBe(401);
  });

  it('rejects unauthenticated access to protected routes with 401 envelope', async () => {
    const res = await app.request('http://localhost/api/v1/habits');
    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: { code: string; requestId: string } };
    expect(body.error.code).toBe('UNAUTHORIZED');
    expect(body.error.requestId).toBeTruthy();
  });

  it('returns 404 unified envelope for unknown routes', async () => {
    const res = await app.request('http://localhost/api/v1/nonexistent');
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('NOT_FOUND');
  });

  it('rejects cross-origin mutating requests via CSRF middleware', async () => {
    const res = await app.request('http://localhost/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example',
      },
      body: JSON.stringify({ email: 'a@b.com', password: 'password123' }),
    });
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('CSRF_FORBIDDEN');
  });
});
