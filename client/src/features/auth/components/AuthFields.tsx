import type { ReactNode } from 'react';
import { useState } from 'react';
import { IoBusinessOutline, IoEyeOffOutline, IoEyeOutline, IoPeopleOutline, IoPersonOutline, IoSchoolOutline } from 'react-icons/io5';
import type { FieldError, LearnerRole, LoginRole } from '../types';
import styles from './authForm.module.css';

type TextFieldProps = {
  id: string;
  label: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  required?: boolean;
  error?: string;
  placeholder?: string;
  leading?: ReactNode;
};

export function TextField({
  id,
  label,
  type = 'text',
  value,
  onChange,
  autoComplete,
  required,
  error,
  placeholder,
  leading,
}: TextFieldProps) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <div className={leading ? styles.iconField : undefined}>
        {leading ? <span className={styles.leading} aria-hidden="true">{leading}</span> : null}
        <input
          id={id}
          type={type}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`${styles.input} ${leading ? styles.inputIcon : ''} ${error ? styles.inputInvalid : ''}`}
        />
      </div>
      {error ? (
        <p id={`${id}-error`} className={styles.hint}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

type PasswordFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  required?: boolean;
  error?: string;
  placeholder?: string;
  leading?: ReactNode;
};

export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete = 'current-password',
  required,
  error,
  placeholder,
  leading,
}: PasswordFieldProps) {
  const [show, setShow] = useState(false);
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <div className={styles.passwordWrap}>
        {leading ? <span className={styles.leading} aria-hidden="true">{leading}</span> : null}
        <input
          id={id}
          type={show ? 'text' : 'password'}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`${styles.input} ${leading ? styles.inputIcon : ''} ${error ? styles.inputInvalid : ''}`}
        />
        <button
          type="button"
          className={styles.toggle}
          onClick={() => setShow((value) => !value)}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
        >
          {show ? <IoEyeOffOutline className="w-5 h-5" aria-hidden /> : <IoEyeOutline className="w-5 h-5" aria-hidden />}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} className={styles.hint}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

const LEARNER_ROLES: { value: LearnerRole; label: string; icon: ReactNode }[] = [
  { value: 'student', label: 'Student', icon: <IoSchoolOutline aria-hidden /> },
  { value: 'parent', label: 'Parent', icon: <IoPeopleOutline aria-hidden /> },
  { value: 'teacher', label: 'Teacher', icon: <IoPersonOutline aria-hidden /> },
];

const LOGIN_ROLES: { value: Exclude<LoginRole, 'admin'>; label: string; icon: ReactNode }[] = [
  ...LEARNER_ROLES,
  { value: 'school_admin', label: 'School', icon: <IoBusinessOutline aria-hidden /> },
];

type RoleSelectorProps = {
  value: LearnerRole | 'school_admin';
  onChange: (role: LearnerRole | 'school_admin') => void;
  /** `tiles` is the login row: icon and label, no "I am a" caption. */
  variant?: 'labeled' | 'tiles';
  /** Login includes School / Tuition Centre; signup keeps that on its own tab. */
  includeSchool?: boolean;
};

export function RoleSelector({ value, onChange, variant = 'labeled', includeSchool = false }: RoleSelectorProps) {
  const tiles = variant === 'tiles';
  const options = includeSchool ? LOGIN_ROLES : LEARNER_ROLES;
  return (
    <div className={styles.field}>
      {tiles ? null : (
        <span className={styles.label} id="role-label">
          I am a
        </span>
      )}
      <div className={tiles ? `${styles.tiles} ${includeSchool ? styles.tilesFour : ''}` : styles.roles} role="radiogroup" aria-label={tiles ? 'I am a' : undefined} aria-labelledby={tiles ? undefined : 'role-label'}>
        {options.map((role) => (
          <button
            key={role.value}
            type="button"
            role="radio"
            aria-checked={value === role.value}
            className={tiles
              ? `${styles.tile} ${value === role.value ? styles.tileActive : ''}`
              : `${styles.role} ${value === role.value ? styles.roleActive : ''}`}
            onClick={() => onChange(role.value)}
          >
            {tiles ? <span className={styles.tileIcon}>{role.icon}</span> : null}
            {role.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SubmitButton({
  children,
  loading,
  disabled,
  gradient,
}: {
  children: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  gradient?: boolean;
}) {
  return (
    <button type="submit" className={gradient ? `${styles.submit} ${styles.submitGradient}` : styles.submit} disabled={disabled || loading}>
      {loading ? 'Please wait…' : children}
    </button>
  );
}

export function ErrorSummary({ errors, title }: { errors: FieldError[]; title?: string }) {
  if (errors.length === 0) return null;
  const hasField = errors.some((error) => Boolean(error.field));
  const heading =
    title ||
    (hasField ? 'Please fix the highlighted fields:' : "Couldn't create your account");
  return (
    <div className={styles.summary} role="alert" aria-live="assertive">
      <p className="font-bold">{heading}</p>
      <ul className={styles.summaryList}>
        {errors.map((error) => (
          <li key={`${error.field}-${error.message}`}>
            {error.field ? <a href={`#${error.field}`}>{error.message}</a> : error.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SuccessPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={styles.success} role="status">
      <p className="font-bold">{title}</p>
      <div className="mt-2 text-sm">{children}</div>
    </div>
  );
}

