import { FormEvent, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { classifySignupError, registerWithCurrentApi } from '../api';
import {
  ErrorSummary,
  PasswordField,
  SubmitButton,
  TextField,
} from '../components/AuthFields';
import GoogleButton from '../components/GoogleButton';
import { SignupLayout } from '../components/SignupLayout';
import { SignupRoleCards } from '../components/SignupRoleCards';
import styles from '../components/authForm.module.css';
import { loginDestination, parseSignupMode, withSearch } from '../redirect';
import { flattenFieldErrors, parseSignup } from '../schemas';
import { errorFor, type FieldError, type LearnerRole, type SignupMode } from '../types';

export default function SignupPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next') || '/';
  // A school's referral code, if they arrived through its link (#629). The server also reads the
  // cookie that /r/:code sets, so this only has to survive the hop from one tab to another.
  const ref = (params.get('ref') || '').trim().toUpperCase().slice(0, 16);
  // The affiliate programme's code, the same way (#808). Both carry over the hop from the tab
  // that followed the link to the tab that signs up; the cookie covers everything else.
  const aff = (params.get('aff') || '').trim().toUpperCase().slice(0, 16);
  /**
   * Read from the query every render, **not** held in state (#810).
   *
   * `useState` with a lazy initialiser runs once. Clicking "School / Tuition centre" is a
   * client-side navigation on the same route, so React never remounts this component and the
   * mode stayed on whatever it was at first paint — the address bar said `mode=school` while
   * the personal form was still on screen. The query is the source of truth here; there is no
   * setter, so there is nothing for state to hold.
   */
  const mode: SignupMode = parseSignupMode(params.get('mode'));
  const [role, setRole] = useState<LearnerRole>('student');
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [adminName, setAdminName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agree, setAgree] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldError[]>([]);
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);

  const schoolMode = mode === 'school';

  /**
   * The referral codes travel with every link out of this page (#810).
   *
   * Switching between the personal and school forms rebuilt the query from `mode` and `next`
   * alone, which silently dropped the code somebody arrived with — follow an affiliate link,
   * click **School**, and the affiliate loses the sign-up they earned. The cookie usually saves
   * it, but "usually" is not good enough for the one number the programme exists to produce,
   * and a visitor who blocks cookies loses it outright.
   */
  const carried = { ...(ref ? { ref } : {}), ...(aff ? { aff } : {}) };
  const loginHref = withSearch('/login', `?${new URLSearchParams({ next, ...carried }).toString()}`);
  const schoolHref = withSearch(
    '/signup',
    `?${new URLSearchParams({ mode: 'school', next, ...carried }).toString()}`,
  );
  const personalHref = withSearch('/signup', `?${new URLSearchParams({ next, ...carried }).toString()}`);

  const summaryErrors = useMemo(() => {
    const extra = formError ? [{ field: '', message: formError }] : [];
    return [...fieldErrors, ...extra];
  }, [fieldErrors, formError]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError('');
    const parsed = parseSignup(
      mode,
      schoolMode
        ? { schoolName, adminName, email, password, agree }
        : { name, displayName, email, password, role, agree },
    );
    if (!parsed.success) {
      const nextErrors = flattenFieldErrors(parsed.error);
      setFieldErrors(nextErrors);
      focusField(nextErrors[0]?.field);
      return;
    }
    setFieldErrors([]);

    setLoading(true);
    try {
      if (schoolMode) {
        const data = parsed.data as { schoolName: string; adminName: string; email: string; password: string };
        await registerWithCurrentApi(data.adminName, data.email, data.password, 'school_admin', {
          schoolName: data.schoolName,
          ...(ref ? { ref } : {}),
          ...(aff ? { aff } : {}),
        });
        navigate(loginDestination('school_admin', next), { replace: true });
        return;
      }
      const data = parsed.data as { name: string; displayName?: string; email: string; password: string; role: LearnerRole };
      await registerWithCurrentApi(data.name, data.email, data.password, data.role, {
        displayName: data.displayName,
        ...(ref ? { ref } : {}),
        ...(aff ? { aff } : {}),
      });
      navigate(loginDestination(data.role, next), { replace: true });
    } catch (err) {
      const classified = classifySignupError(err);
      setFieldErrors(classified.fields);
      setFormError(classified.formError);
      focusField(classified.fields[0]?.field);
    } finally {
      setLoading(false);
    }
  };

  function focusField(field?: string) {
    if (!field || typeof document === 'undefined') return;
    window.requestAnimationFrame(() => {
      document.getElementById(field)?.focus();
    });
  }

  return (
    <SignupLayout
      schoolMode={schoolMode}
      schoolHref={schoolHref}
      personalHref={personalHref}
      title={schoolMode ? 'Register your school' : 'Create your account'}
      subtitle={
        schoolMode
          ? 'School administrators manage Pro Teacher licences and teacher access.'
          : 'Join the fun and start learning.'
      }
      footer={
        <>
          Already have an account? <Link to={loginHref}>Log in</Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className={styles.compact}>
        {schoolMode ? (
          <>
            <TextField
              id="schoolName"
              label="School or tuition centre name"
              value={schoolName}
              onChange={setSchoolName}
              placeholder="Enter your organisation name"
              autoComplete="organization"
              required
              error={errorFor(fieldErrors, 'schoolName')}
            />
            <TextField
              id="adminName"
              label="Administrator full name"
              value={adminName}
              onChange={setAdminName}
              placeholder="Enter your full name"
              autoComplete="name"
              required
              error={errorFor(fieldErrors, 'adminName')}
            />
          </>
        ) : (
          <>
            <SignupRoleCards value={role} onChange={setRole} />
            <TextField
              id="name"
              label="Full name"
              value={name}
              onChange={setName}
              placeholder="Enter your full name"
              autoComplete="name"
              error={errorFor(fieldErrors, 'name')}
            />
            {role === 'student' ? (
              <TextField
                id="displayName"
                label="Display name"
                value={displayName}
                onChange={setDisplayName}
                autoComplete="username"
                error={errorFor(fieldErrors, 'displayName')}
              />
            ) : null}
          </>
        )}
        <TextField
          id="email"
          label="Email address"
          type="email"
          value={email}
          onChange={setEmail}
          placeholder="Enter your email address"
          autoComplete="email"
          required
          error={errorFor(fieldErrors, 'email')}
        />
        <PasswordField
          id="password"
          label="Password"
          value={password}
          onChange={setPassword}
          placeholder="Create a password"
          autoComplete="new-password"
          required
          error={errorFor(fieldErrors, 'password')}
        />
        <p
          className={
            errorFor(fieldErrors, 'password')
              ? `${styles.passwordHint} ${styles.passwordHintHidden}`
              : styles.passwordHint
          }
        >
          In the password box above: type at least 10 characters. Include letters, numbers, and a
          symbol (for example ! @ # $) — do not use your name or email.
        </p>
        <label className={styles.check}>
          <input
            id="agree"
            type="checkbox"
            checked={agree}
            onChange={(event) => setAgree(event.target.checked)}
          />
          <span>
            I agree to the{' '}
            <Link to="/terms" className="font-semibold text-primary hover:underline">
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link to="/privacy" className="font-semibold text-primary hover:underline">
              Privacy Policy
            </Link>
          </span>
        </label>
        {errorFor(fieldErrors, 'agree') ? <p className={styles.hint}>{errorFor(fieldErrors, 'agree')}</p> : null}
        <ErrorSummary errors={summaryErrors} />
        <SubmitButton loading={loading} disabled={!agree} gradient>
          {schoolMode ? 'Create school account' : 'Create account'}
        </SubmitButton>
        <GoogleButton />
      </form>
    </SignupLayout>
  );
}
