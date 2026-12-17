import { FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { resetPassword } from '../../../utils/api.js';
import { errorMessage, validationFieldErrors } from '../api';
import AuthLayout from '../components/AuthLayout';
import { ErrorSummary, PasswordField, SubmitButton, SuccessPanel } from '../components/AuthFields';
import PasswordStrength from '../components/PasswordStrength';
import { flattenFieldErrors, resetPasswordSchema } from '../schemas';
import { errorFor, type FieldError } from '../types';

/**
 * The far end of the reset link (#883).
 *
 * The token in the query string is the whole proof — somebody who has lost their password is by
 * definition not signed in, often on a different device from the one they lost it on.
 *
 * The server checks the password rules a second time, with the account's own email in hand, so a
 * password built out of their address is refused there even though this page cannot see it. Those
 * come back as field errors and land on the field, like any other.
 */
export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldError[]>([]);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      setFieldErrors(flattenFieldErrors(parsed.error));
      return;
    }
    setFieldErrors([]);
    setFormError('');
    setSaving(true);
    try {
      await resetPassword(token, parsed.data.password);
      setDone(true);
    } catch (err) {
      const fields = validationFieldErrors(err);
      if (fields.length) setFieldErrors(fields);
      else setFormError(errorMessage(err, 'We could not update your password. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Pick something you have not used here before."
      footer={
        <>
          Back to <Link to="/login">sign in</Link>
        </>
      }
    >
      {!token ? (
        <SuccessPanel title="Reset link required">
          This page needs the link we email you. <Link to="/forgot-password">Ask for one</Link> and
          open it from your inbox.
        </SuccessPanel>
      ) : done ? (
        <SuccessPanel title="Your password is changed">
          Every device that was signed in to this account has been signed out, including whoever
          else was there. <Link to="/login">Sign in</Link> with your new password.
        </SuccessPanel>
      ) : (
        <form onSubmit={(event) => void submit(event)} noValidate>
          <PasswordField
            id="password"
            label="New password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            required
            error={errorFor(fieldErrors, 'password')}
          />
          <PasswordStrength password={password} />
          <PasswordField
            id="confirmPassword"
            label="Confirm password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            autoComplete="new-password"
            required
            error={errorFor(fieldErrors, 'confirmPassword')}
          />
          <ErrorSummary errors={fieldErrors} />
          {formError ? (
            <p role="alert" className="text-sm text-danger">
              {formError}
            </p>
          ) : null}
          <SubmitButton loading={saving}>Update password</SubmitButton>
        </form>
      )}
    </AuthLayout>
  );
}
