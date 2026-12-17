import { z } from 'zod';
import type { FieldError, SignupMode } from './types';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
  role: z.enum(['student', 'teacher', 'parent', 'admin', 'school_admin']),
});

/** Matches server `MIN_PASSWORD_LENGTH` — full common-password checks still come from the API. */
const signupPassword = z
  .string()
  .min(1, 'Enter a password in this field')
  .min(
    10,
    'Password is too short — use at least 10 characters in this field (letters, numbers, and a symbol like ! @ # help)',
  );

export const individualSignupSchema = z.object({
  name: z.string(),
  displayName: z.string().optional(),
  email: z.string().trim().email('Enter a valid email'),
  password: signupPassword,
  role: z.enum(['student', 'teacher', 'parent']),
  agree: z.boolean().refine((value) => value === true, {
    message: 'Please accept the disclaimer to continue',
  }),
});

export const schoolSignupSchema = z.object({
  schoolName: z.string().trim().min(1, 'School name is required'),
  adminName: z.string().trim().min(1, 'Admin name is required'),
  email: z.string().trim().email('Enter a valid email'),
  password: signupPassword,
  agree: z.boolean().refine((value) => value === true, {
    message: 'Please accept the disclaimer to continue',
  }),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email'),
});

export const resetPasswordSchema = z
  .object({
    password: z.string().min(1, 'Password is required'),
    confirmPassword: z.string().min(1, 'Confirm your password'),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export function flattenFieldErrors(error: z.ZodError): FieldError[] {
  return error.issues.map((issue) => ({
    field: String(issue.path[0] ?? ''),
    message: issue.message,
  }));
}

export function parseSignup(mode: SignupMode, data: unknown) {
  return mode === 'school' ? schoolSignupSchema.safeParse(data) : individualSignupSchema.safeParse(data);
}
