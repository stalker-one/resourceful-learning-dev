vi.mock('../../../utils/api.js', () => ({
  authLogin: vi.fn().mockResolvedValue({ success: true }),
  authRegister: vi.fn().mockResolvedValue({ success: true }),
  adminLogin: vi.fn().mockResolvedValue({ success: true }),
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../../utils/api.js';
import { needsLearnerOnboarding, saveLearnerCurriculum } from '../../../utils/learnerCurriculum';
import {
  classifySignupError,
  errorMessage,
  loginWithCurrentApi,
  pendingSprint2,
  registerWithCurrentApi,
  validationFieldErrors,
} from '../api';

describe('current auth API wrappers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('posts learner login to /api/auth/login via authLogin and announces the change', async () => {
    const announced = vi.fn();
    window.addEventListener('auth:changed', announced);
    await loginWithCurrentApi('sam@example.com', 'secret', 'parent');
    expect(api.authLogin).toHaveBeenCalledWith('sam@example.com', 'secret', 'parent');
    expect(api.adminLogin).not.toHaveBeenCalled();
    expect(announced).toHaveBeenCalledTimes(1);
    window.removeEventListener('auth:changed', announced);
  });

  it('signs an administrator in through the same endpoint as everyone else', async () => {
    await loginWithCurrentApi('admin@example.com', 'secret', 'admin');
    // The role is the page the learner came from, not a claim: an admin account is recognised
    // from its record, so nothing is sent for it.
    expect(api.authLogin).toHaveBeenCalledWith('admin@example.com', 'secret', undefined);
    expect(api.adminLogin).not.toHaveBeenCalled();
  });

  it('registers individuals with the current payload only', async () => {
    await registerWithCurrentApi('Sam', 'sam@example.com', 'secret', 'student');
    expect(api.authRegister).toHaveBeenCalledWith('Sam', 'sam@example.com', 'secret', 'student', {});
  });

  it('clears leftover learner curriculum so a new student hits onboarding', async () => {
    saveLearnerCurriculum({
      keyStage: 'KS3',
      yearGroupName: 'Year 8',
      markOnboardingComplete: true,
    });
    expect(needsLearnerOnboarding()).toBe(false);
    await registerWithCurrentApi('Sam', 'sam@example.com', 'secret', 'student');
    expect(needsLearnerOnboarding()).toBe(true);
  });

  it('surfaces password validation issues instead of Request validation failed', () => {
    const err = Object.assign(new Error('Request validation failed'), {
      code: 'VALIDATION_ERROR',
      details: { issues: [{ path: 'body.password', message: 'Use at least 10 characters' }] },
    });
    expect(validationFieldErrors(err)).toEqual([{ field: 'password', message: 'Use at least 10 characters' }]);
    expect(errorMessage(err, 'Signup failed')).toBe('Use at least 10 characters');
    expect(classifySignupError(err)).toEqual({
      fields: [{ field: 'password', message: 'Use at least 10 characters' }],
      formError: '',
    });
  });

  it('keeps rate limits as account-level errors, not mystery field fixes', () => {
    const err = Object.assign(new Error('Too many accounts have been created from this network. Please try again in about an hour.'), {
      code: 'TOO_MANY_REQUESTS',
      status: 429,
    });
    expect(classifySignupError(err)).toEqual({
      fields: [],
      formError: 'Too many accounts have been created from this network. Please try again in about an hour.',
    });
  });

  it('highlights email and display name when those codes come back', () => {
    expect(
      classifySignupError(
        Object.assign(new Error('That email is already registered'), { code: 'EMAIL_IN_USE', status: 409 }),
      ),
    ).toEqual({ fields: [{ field: 'email', message: 'That email is already registered' }], formError: '' });
    expect(
      classifySignupError(
        Object.assign(new Error('That username is already taken.'), { code: 'DISPLAY_NAME_IN_USE', status: 409 }),
      ),
    ).toEqual({ fields: [{ field: 'displayName', message: 'That username is already taken.' }], formError: '' });
  });

  it('does not call current endpoints for Sprint 2 screens', () => {
    expect(pendingSprint2('school-signup')).toEqual({ pending: true });
    expect(pendingSprint2('google')).toEqual({ pending: true });
    expect(api.authRegister).not.toHaveBeenCalled();
    expect(api.authLogin).not.toHaveBeenCalled();
  });
});
