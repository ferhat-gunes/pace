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

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type RecoverPasswordInput = z.infer<typeof recoverPasswordSchema>;
