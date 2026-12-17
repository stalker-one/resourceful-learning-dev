import { FormEvent, useMemo, useState } from 'react';
import { IoArrowForward, IoLockClosedOutline, IoMailOutline } from 'react-icons/io5';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { errorMessage, loginWithCurrentApi } from '../api';
import AuthLayout from '../components/AuthLayout';
import {
  ErrorSummary,
  PasswordField,
  RoleSelector,
  SubmitButton,
  TextField,
} from '../components/AuthFields';
import SocialSignIn from '../components/SocialSignIn';
import styles from '../components/authForm.module.css';
import { loginRoleQueryValue, persistLoginRole, readPersistedLoginRole } from '../loginRole';
import { loginDestination, withSearch } from '../redirect';
import { flattenFieldErrors, loginSchema } from '../schemas';
import { errorFor, type FieldError, type LoginRole } from '../types';

export default function LoginPage() {
  const navigate = useNavigate();
  const [params, setSearchParams] = useSearchParams();
  const next = params.get('next') || '/';
  const [role, setRole] = useState<LoginRole>(() => readPersistedLoginRole(params.get('role')));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldError[]>([]);
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);

  const selectRole = (nextRole: LoginRole) => {
    setRole(nextRole);
    persistLoginRole(nextRole);
    const roleParam = loginRoleQueryValue(nextRole);
    const merged = new URLSearchParams(params);
    if (roleParam) merged.set('role', roleParam);
    else merged.delete('role');
    setSearchParams(merged, { replace: true });
  };

  const adminMode = role === 'admin';
  const signupHref = withSearch('/signup', `?${new URLSearchParams({ next }).toString()}`);

  const title = adminMode ? 'Admin sign in' : 'Sign in';
  const subtitle = adminMode
    ? 'Use your administrator account to open the dashboard.'
    : 'Continue your learning journey.';

  const summaryErrors = useMemo(() => {
    const extra = formError ? [{ field: '', message: formError }] : [];
    return [...fieldErrors, ...extra];
  }, [fieldErrors, formError]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError('');
    const parsed = loginSchema.safeParse({ email, password, role });
    if (!parsed.success) {
      setFieldErrors(flattenFieldErrors(parsed.error));
      return;
    }
    setFieldErrors([]);
    setLoading(true);
    try {
      await loginWithCurrentApi(parsed.data.email, parsed.data.password, parsed.data.role);
      navigate(loginDestination(parsed.data.role, next), { replace: true });
    } catch (err) {
      setFormError(errorMessage(err, 'Login failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      eyebrow={adminMode ? undefined : 'Welcome back 👋'}
      toolbar={adminMode ? undefined : (
        <span className={styles.locale}>
          <svg className={styles.localeFlag} viewBox="0 0 60 30" aria-hidden="true">
            <clipPath id="uk-flag"><rect width="60" height="30" /></clipPath>
            <g clipPath="url(#uk-flag)">
              <path d="M0,0 h60 v30 h-60 z" fill="#012169" />
              <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
              <path d="M0,0 L60,30 M60,0 L0,30" stroke="#C8102E" strokeWidth="4" />
              <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
              <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
            </g>
          </svg>
          UK
        </span>
      )}
      title={title}
      subtitle={subtitle}
      note={adminMode ? undefined : <>Learn today,<br />build tomorrow.</>}
      footer={
        adminMode ? (
          <>
            Not an admin?{' '}
            <button type="button" className="font-bold text-primary" onClick={() => selectRole('student')}>
              Student, parent or teacher sign in
            </button>
          </>
        ) : (
          <>
            New here? <Link to={signupHref}>Create an account</Link>
          </>
        )
      }
    >
      <form onSubmit={submit} noValidate className={adminMode ? undefined : styles.compact}>
        {!adminMode ? (
          <div className={styles.roleTabs}>
            <RoleSelector
              variant="tiles"
              includeSchool
              value={role}
              onChange={(nextRole) => selectRole(nextRole)}
            />
          </div>
        ) : null}
        <input type="hidden" name="loginRole" value={role} readOnly />
        <TextField
          id="email"
          label="Email"
          type="email"
          value={email}
          onChange={setEmail}
          autoComplete="email"
          placeholder="Enter your email address"
          leading={<IoMailOutline />}
          required
          error={errorFor(fieldErrors, 'email')}
        />
        <PasswordField
          id="password"
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          placeholder="Enter your password"
          leading={<IoLockClosedOutline />}
          required
          error={errorFor(fieldErrors, 'password')}
        />
        {!adminMode ? (
          <p className={styles.forgot}>
            <Link to="/forgot-password">Forgot password?</Link>
          </p>
        ) : null}
        <ErrorSummary errors={summaryErrors} />
        <SubmitButton gradient loading={loading}>
          {adminMode ? 'Sign in to dashboard' : <>Sign in <IoArrowForward aria-hidden /></>}
        </SubmitButton>
        {!adminMode ? <SocialSignIn /> : null}
      </form>
    </AuthLayout>
  );
}
