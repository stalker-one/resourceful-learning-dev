import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { announceAuthChange } from '../../../core/session';
import { confirmEmailVerification } from '../../../utils/api.js';
import AuthLayout from '../components/AuthLayout';
import { SuccessPanel } from '../components/AuthFields';
import styles from '../components/authForm.module.css';

type State = 'checking' | 'done' | 'failed' | 'no-token';

/**
 * `/verify-email?token=…` — the far end of the link in the email (#636).
 *
 * Confirms on arrival rather than asking for a click: the click already happened, in their mail
 * client. **Signed in or not** — the token is the proof, and somebody opening a link on their
 * phone very often is not signed in there.
 *
 * `announceAuthChange` afterwards so the session picks up `emailVerified` and the "Unverified"
 * badge disappears without a reload, in the tab that happens to be signed in.
 */
export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [state, setState] = useState<State>(token ? 'checking' : 'no-token');
  const [message, setMessage] = useState('');
  // React 18 mounts twice in development; a token is single-use, so the second attempt would
  // fail against a token the first one has already spent.
  const attempted = useRef(false);

  useEffect(() => {
    if (!token || attempted.current) return;
    attempted.current = true;

    /*
     * **No `cancelled` flag here, deliberately.**
     *
     * The obvious shape — set `cancelled` in the effect's cleanup and check it before updating
     * state — is wrong when combined with the ref guard above. StrictMode runs the effect, the
     * cleanup, then the effect again: the second run finds `attempted.current` already true and
     * returns early, so the only live closure is the first one, whose `cancelled` the cleanup
     * has just set. The confirmation then succeeds on the server and the screen sits on
     * "Confirming your address…" for ever. It did exactly that in the browser.
     *
     * A state update after unmount is a no-op in React 18, and the ref already guarantees the
     * single-use token is spent once, so there is nothing left for cancellation to protect.
     */
    confirmEmailVerification(token)
      .then(async () => {
        setState('done');
        await announceAuthChange();
      })
      .catch((err: unknown) => {
        setState('failed');
        setMessage(
          err instanceof Error && err.message
            ? err.message
            : 'That link is no longer valid. Ask for a new one.',
        );
      });
  }, [token]);

  return (
    <AuthLayout
      title="Confirm your email"
      subtitle={
        state === 'done'
          ? 'That is done — thank you.'
          : 'Opening the link from your email confirms the address.'
      }
      footer={
        <>
          Ready to learn? <Link to="/login">Sign in</Link>
        </>
      }
    >
      {state === 'checking' ? (
        <p className={styles.banner} role="status">
          Confirming your address…
        </p>
      ) : null}

      {state === 'done' ? (
        <SuccessPanel title="Your email is confirmed">
          You can register a company for the affiliate programme now, and we know our emails reach
          you. <Link to="/affiliates">Open the affiliate programme</Link>.
        </SuccessPanel>
      ) : null}

      {state === 'failed' ? (
        <p className={styles.error} role="alert">
          {message} Open <Link to="/affiliates">the affiliate programme</Link> or your account
          settings to send a fresh one.
        </p>
      ) : null}

      {state === 'no-token' ? (
        <SuccessPanel title="Check your inbox">
          This page confirms the link we email you. Ask for one from the affiliate programme page
          or the prompt after you sign in.
        </SuccessPanel>
      ) : null}
    </AuthLayout>
  );
}
