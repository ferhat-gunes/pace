import { z } from 'zod';

export const emailSchema = z.string().trim().toLowerCase().email('Geçerli bir e-posta adresi gir.');

export const passwordSchema = z
  .string()
  .min(8, 'Şifre en az 8 karakter olmalıdır.')
  .max(128, 'Şifre en fazla 128 karakter olabilir.');

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Şifreni gir.'),
});

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const recoverPasswordSchema = z.object({
  email: emailSchema,
  recoveryCode: z.string().trim().min(6, 'Kurtarma kodu geçersiz.'),
  newPassword: passwordSchema,
});

export const otpPurposeSchema = z.enum(['login', 'delete_account']);

export const otpRequestSchema = z.object({
  email: emailSchema,
  purpose: otpPurposeSchema.default('login'),
});

export const otpVerifySchema = z.object({
  email: emailSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, '6 haneli doğrulama kodunu gir.'),
});

export const setPasswordSchema = z.object({
  newPassword: passwordSchema,
  currentPassword: z.string().optional(),
  otpCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, '6 haneli doğrulama kodunu gir.')
    .optional(),
});

export const deleteAccountSchema = z
  .object({
    password: z.string().optional(),
    otpCode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, '6 haneli doğrulama kodunu gir.')
      .optional(),
  })
  .refine((v) => Boolean(v.password || v.otpCode), {
    message: 'Şifre veya doğrulama kodu gerekli.',
  });

export interface AuthUser {
  id: string;
  email: string;
  username: string | null;
  usernameChangedAt: string | null;
  hasPassword: boolean;
  displayName: string;
  weekStart: 0 | 1;
  timezone: string;
}

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type RecoverPasswordInput = z.infer<typeof recoverPasswordSchema>;
