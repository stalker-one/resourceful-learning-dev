import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { requestPasswordReset } from '../../../utils/api.js';
import { errorMessage } from '../api';
import AuthLayout from '../components/AuthLayout';
import { ErrorSummary, SubmitButton, SuccessPanel, TextField } from '../components/AuthFields';
import { flattenFieldErrors, forgotPasswordSchema } from '../schemas';
import { errorFor, type FieldError } from '../types';

/**
 * Ask for a reset link (#883).
 *
 * **The same screen whether or not the address has an account**, because the server answers the
 * same either way: telling somebody "no account here" would turn this page into a way of asking
 * whether a given person has signed up. So the panel says *if* an account exists, and means it.
 *
 * The one failure worth showing is the server refusing outright — a mailer that is switched off
 * answers 503, and sending somebody to watch an inbox for a message nobody will send is worse
 * than telling them to try later.
 */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldError[]>([]);
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldErrors(flattenFieldErrors(parsed.error));
      return;
    }
    setFieldErrors([]);
    setFormError('');
    setSending(true);
    try {
      await requestPasswordReset(parsed.data.email);
      setSent(true);
    } catch (err) {
      setFormError(errorMessage(err, 'We could not send the link just now. Please try again.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthLayout
      title="Forgot password"
      subtitle="Enter the email on your account and we will send you a link."
      footer={
        <>
          Remembered it? <Link to="/login">Sign in</Link>
        </>
      }
    >
      {sent ? (
        <SuccessPanel title="Check your inbox">
          If an account exists for that email, a link to choose a new password is on its way. It
          works for one hour and can be used once. Nothing changes until you follow it.
        </SuccessPanel>
      ) : (
        <form onSubmit={(event) => void submit(event)} noValidate>
          <TextField
            id="email"
            label="Email"
            type="email"
            value={email}
            onChange={setEmail}
            autoComplete="email"
            required
            error={errorFor(fieldErrors, 'email')}
          />
          <ErrorSummary errors={fieldErrors} />
          {formError ? (
            <p role="alert" className="text-sm text-danger">
              {formError}
            </p>
          ) : null}
          <SubmitButton loading={sending}>Send reset link</SubmitButton>
        </form>
      )}
    </AuthLayout>
  );
}
