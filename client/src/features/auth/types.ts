export type LearnerRole = 'student' | 'teacher' | 'parent';

export type LoginRole = LearnerRole | 'admin' | 'school_admin';

export type SignupMode = 'individual' | 'school';

export type FieldError = {
  field: string;
  message: string;
};

export function errorFor(errors: FieldError[], field: string): string | undefined {
  return errors.find((error) => error.field === field)?.message;
}
