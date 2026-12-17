import { describe, expect, it } from 'vitest';
import { flattenFieldErrors, forgotPasswordSchema, loginSchema, parseSignup, resetPasswordSchema } from '../schemas';

describe('auth validation', () => {
  it('accepts the current learner login payload', () => {
    const parsed = loginSchema.safeParse({
      email: 'sam@example.com',
      password: 'secret',
      role: 'student',
    });
    expect(parsed.success).toBe(true);
  });

  it('accepts admin login on the same schema', () => {
    const parsed = loginSchema.safeParse({
      email: 'admin@example.com',
      password: 'secret',
      role: 'admin',
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects an invalid login email', () => {
    const parsed = loginSchema.safeParse({ email: 'not-an-email', password: 'x', role: 'parent' });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(flattenFieldErrors(parsed.error).some((error) => error.field === 'email')).toBe(true);
    }
  });

  it('keeps individual signup compatible with the current register body', () => {
    const parsed = parseSignup('individual', {
      name: '',
      email: 'sam@example.com',
      password: 'any-password',
      role: 'teacher',
      agree: true,
    });
    expect(parsed.success).toBe(true);
  });

  it('requires the disclaimer on individual signup', () => {
    const parsed = parseSignup('individual', {
      name: 'Sam',
      email: 'sam@example.com',
      password: 'any-password',
      role: 'student',
      agree: false,
    });
    expect(parsed.success).toBe(false);
  });

  it('asks for a longer password before the request is sent', () => {
    const parsed = parseSignup('individual', {
      name: 'Sam',
      email: 'sam@example.com',
      password: 'short1!',
      role: 'student',
      agree: true,
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(flattenFieldErrors(parsed.error).some((error) => error.field === 'password')).toBe(true);
    }
  });

  it('validates school mode without calling an API', () => {
    const parsed = parseSignup('school', {
      schoolName: 'Riverside Academy',
      adminName: 'Emma',
      email: 'emma@school.example',
      password: 'any-password',
      agree: true,
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects school mode when the school name is missing', () => {
    const parsed = parseSignup('school', {
      schoolName: '  ',
      adminName: 'Emma',
      email: 'emma@school.example',
      password: 'any-password',
      agree: true,
    });
    expect(parsed.success).toBe(false);
  });

  it('validates forgot and reset forms', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'sam@example.com' }).success).toBe(true);
    expect(resetPasswordSchema.safeParse({ password: 'one', confirmPassword: 'one' }).success).toBe(true);
    expect(resetPasswordSchema.safeParse({ password: 'one', confirmPassword: 'two' }).success).toBe(false);
  });
});
