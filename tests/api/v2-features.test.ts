import {
  deleteAccountSchema,
  otpRequestSchema,
  otpVerifySchema,
  setPasswordSchema,
} from '@shared/schemas';
import { describe, expect, it } from 'vitest';
import { app } from '../../functions/api/v1/[[route]]';

describe('API v2 auth OTP, username lock & progression contracts', () => {
  it('validates OTP and account deletion schemas', () => {
    expect(otpRequestSchema.safeParse({ email: 'ali@example.com' }).success).toBe(true);
    expect(otpVerifySchema.safeParse({ email: 'ali@example.com', code: '123456' }).success).toBe(
      true,
    );
    expect(otpVerifySchema.safeParse({ email: 'ali@example.com', code: '12ab' }).success).toBe(
      false,
    );
    expect(setPasswordSchema.safeParse({ newPassword: 'password123' }).success).toBe(true);
    expect(deleteAccountSchema.safeParse({}).success).toBe(false);
    expect(deleteAccountSchema.safeParse({ otpCode: '654321' }).success).toBe(true);
  });

  it('requires authentication for password set and biriken reset endpoints', async () => {
    const pwRes = await app.request('http://localhost/api/v1/auth/password/set', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPassword: 'password123' }),
    });
    expect(pwRes.status).toBe(401);

    const resetRes = await app.request('http://localhost/api/v1/habits/h1/biriken/reset', {
      method: 'POST',
    });
    expect(resetRes.status).toBe(401);
  });

  it('validates OTP request payload at /api/v1/auth/otp/request', async () => {
    const badRes = await app.request('http://localhost/api/v1/auth/otp/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email' }),
    });
    expect(badRes.status).toBe(400);
  });
});
