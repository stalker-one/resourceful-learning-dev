import { useState } from 'react';
import { IoMailOutline, IoShieldCheckmarkOutline } from 'react-icons/io5';
import { Button, Checkbox, Modal } from '../../../ui';
import { requestEmailVerification } from '../../../utils/api.js';
import { skipVerifyPrompt } from '../verifyPrompt';
import styles from './authForm.module.css';

/**
 * The nudge after signing in (#814).
 *
 * Deliberately **skippable**. Nothing in the product is withheld behind it except registering an
 * affiliate company, so a modal that could not be dismissed would be a wall in front of a learner
 * who only wants to open a quiz. "Skip for now" is a first-class answer, and "Do not ask me
 * again" is the honest version of it for somebody who means it — a prompt that reappears every
 * session after being dismissed is how people learn to dismiss prompts without reading them.
 *
 * It never appears for an account that is already verified, and it asks once per session
 * otherwise, so a reload is not punished.
 */
export function VerifyEmailPrompt({
  open,
  email,
  onClose,
}: {
  open: boolean;
  email?: string;
  onClose: () => void;
}) {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [never, setNever] = useState(false);

  const close = () => {
    // The checkbox is honoured whichever way they leave: ticking it and then pressing Escape
    // means the same thing as ticking it and pressing Skip.
    if (never) skipVerifyPrompt('forever');
    else skipVerifyPrompt('session');
    onClose();
  };

  const send = async () => {
    setSending(true);
    setError('');
    try {
      await requestEmailVerification();
      setSent(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'We could not send the email just now. Please try again.',
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={sent ? 'Check your inbox' : 'Confirm your email address'}
      description={
        sent
          ? undefined
          : 'It takes a moment and unlocks a few things — including registering a company for the affiliate programme.'
      }
      size="sm"
      footer={
        sent ? (
          <div className={styles.promptActions}>
            <Button type="button" onClick={close}>
              Done
            </Button>
          </div>
        ) : (
          <div className={styles.promptActions}>
            <Checkbox
              label="Do not ask me again"
              checked={never}
              onChange={(event) => setNever(event.target.checked)}
            />
            <div className={styles.promptButtons}>
              <Button type="button" variant="secondary" onClick={close} disabled={sending}>
                Skip for now
              </Button>
              <Button
                type="button"
                loading={sending}
                leadingIcon={<IoMailOutline aria-hidden />}
                onClick={() => void send()}
              >
                Send me the link
              </Button>
            </div>
          </div>
        )
      }
    >
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {sent ? (
        <p>
          We have sent a link to <strong>{email || 'your email address'}</strong>. Open it within 48
          hours to confirm. You can carry on using the site in the meantime.
        </p>
      ) : (
        <ul className={styles.promptList}>
          <li>
            <IoShieldCheckmarkOutline aria-hidden /> Recover your account if you lose your password
          </li>
          <li>
            <IoShieldCheckmarkOutline aria-hidden /> Register a company for the affiliate programme
          </li>
          <li>
            <IoShieldCheckmarkOutline aria-hidden /> Make sure progress reports reach you
          </li>
        </ul>
      )}
    </Modal>
  );
}
