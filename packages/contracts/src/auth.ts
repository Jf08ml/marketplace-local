import { z } from 'zod';
import { LEGAL_DOCUMENTS, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './auth-rules.js';

export { LEGAL_DOCUMENTS, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH };

export const CONSENT_DOCUMENT_TYPES = ['TERMS', 'PRIVACY', 'MARKETING'] as const;
export const CONSENT_ACTIONS = ['ACCEPTED', 'REVOKED'] as const;
export const VERIFICATION_PURPOSES = ['EMAIL_VERIFICATION', 'PASSWORD_RESET'] as const;

const email = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email())
  .transform((value) => value.toLowerCase());
const password = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const code = z.string().regex(/^\d{6}$/);

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email,
  password,
  acceptTerms: z.literal(true),
  acceptPrivacy: z.literal(true),
});
export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});
export const emailSchema = z.object({ email });
export const tokenSchema = z.object({ token });
export const resetPasswordSchema = z.object({ token, password });
export const twoFactorCodeSchema = z.object({ code });
export const twoFactorVerifySchema = z.union([
  z.object({ code }),
  z.object({ backupCode: z.string().regex(/^[a-z0-9]{5}-[a-z0-9]{5}$/) }),
]);

export type RegisterInput = z.infer<typeof registerSchema>;
