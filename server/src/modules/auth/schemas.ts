import { z } from 'zod';
import { passwordProblem } from '../../core/auth/passwordPolicy.js';

/** Sign-up roles a visitor may choose; platform admin is granted, never self-selected. */
export const SIGNUP_ROLES = ['student', 'parent', 'teacher', 'school_admin'] as const;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200),
  /** The role the sign-in page was opened for; a mismatch is refused. */
  role: z.enum(SIGNUP_ROLES).optional(),
});

export const registerSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    /** Length and the guessed-first list are `passwordProblem`'s to decide, below (#631). */
    password: z.string().min(1, 'Choose a password').max(200),
    name: z.string().trim().max(80).default(''),
    /** Public username. Students only; allocated from the real name when omitted. */
    displayName: z.string().trim().max(20).optional(),
    role: z.enum(SIGNUP_ROLES).default('student'),
    /** School / tuition centre name when `role` is `school_admin`. */
    schoolName: z.string().trim().max(120).optional(),
    /**
     * A school's referral code, when the visitor arrived through its link (#628).
     *
     * Declared here because `validate` replaces the body with what the schema parsed — an
     * undeclared field is silently dropped, which is how attribution can look wired up and
     * record nothing. Marketing copy, not a credential: never refuses the sign-up.
     */
    ref: z.string().trim().toUpperCase().max(16).optional(),
    // The affiliate programme's code (#808). Declared here or `validate` strips it before the
    // handler ever sees it, which is exactly how the school `ref` was lost once already.
    aff: z.string().trim().toUpperCase().max(16).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'school_admin' && !data.schoolName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['schoolName'],
        message: 'Enter a school or tuition centre name.',
      });
    }
    // Checked here rather than in the handler so a weak password fails like any other field,
    // on the field, with the rest of the form's errors (#631).
    const problem = passwordProblem(data.password, {
      email: data.email,
      name: data.name,
      displayName: data.displayName,
    });
    if (problem) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['password'], message: problem });
    }
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
});

/**
 * The reset itself (#883).
 *
 * The password rules are checked here for the basics so a weak one fails on the field like any
 * other, and checked again in the handler once the token has told us whose account this is —
 * only then can `passwordProblem` refuse a password built out of their own email address.
 */
export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16).max(200),
    password: z.string().min(1, 'Choose a password').max(200),
  })
  .superRefine((data, ctx) => {
    const problem = passwordProblem(data.password);
    if (problem) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['password'], message: problem });
    }
  });

export const profileSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
