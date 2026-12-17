import { useState, type FormEvent } from 'react';
import { IoCheckmark, IoDesktopOutline, IoEyeOffOutline, IoEyeOutline, IoPeopleOutline } from 'react-icons/io5';
import { Avatar, Button, IconButton, Input, Modal, Toggle, useToast } from '../../../ui';
import { isValidOptionalEmail } from '../account';
import { firstName } from '../format';
import { useResetChildPassword, useUpdateChild } from '../hooks';
import type { ChildSummary } from '../types';
import styles from './ParentHub.module.css';

const MIN_PASSWORD = 4;

/**
 * Manage Login Access (#119): how a child gets into their account.
 *
 * - **Through the parent account**, always on: the parent picks the child and enters the password.
 * - **Directly**, with their own email and the same password, from the normal sign-in page. The
 *   server makes a real email the child's sign-in address; clearing it switches direct login off
 *   (the account goes back to its internal family address).
 */
export function ManageLoginDialog({ child, onClose }: { child: ChildSummary | null; onClose: () => void }) {
  return (
    <Modal
      open={Boolean(child)}
      onClose={onClose}
      title="Manage Login Access"
      description={child ? `Set how ${firstName(child.name)} can access their account.` : undefined}
      size="md"
    >
      {child ? <LoginForm key={child.id} child={child} onClose={onClose} /> : null}
    </Modal>
  );
}

function LoginForm({ child, onClose }: { child: ChildSummary; onClose: () => void }) {
  const name = firstName(child.name);
  const update = useUpdateChild(child.id);
  const reset = useResetChildPassword(child.id);
  const toast = useToast();
  const [direct, setDirect] = useState(Boolean(child.email));
  const [email, setEmail] = useState(child.email ?? '');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [touched, setTouched] = useState(false);

  const emailError =
    touched && direct && (!email.trim() || !isValidOptionalEmail(email)) ? 'Enter the email they will sign in with.' : undefined;
  const passwordError =
    touched && password && password.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters.` : undefined;
  const busy = update.isPending || reset.isPending;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if ((direct && (!email.trim() || !isValidOptionalEmail(email))) || (password && password.length < MIN_PASSWORD)) return;
    try {
      const nextEmail = direct ? email.trim().toLowerCase() : null;
      if (nextEmail !== (child.email ?? null)) await update.mutateAsync({ email: nextEmail });
      if (password) await reset.mutateAsync(password);
      toast.success(
        direct
          ? `${name} can sign in with ${nextEmail} or through your account.`
          : `${name} signs in through your account only.`,
      );
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the login settings. Try again.');
    }
  };

  const passwordField = (
    <Input
      label={direct ? 'Password' : 'New password (optional)'}
      type={show ? 'text' : 'password'}
      value={password}
      autoComplete="new-password"
      placeholder="Leave blank to keep the current one"
      error={passwordError}
      onChange={(event) => setPassword(event.target.value)}
      endAdornment={
        <IconButton
          type="button"
          label={show ? 'Hide password' : 'Show password'}
          icon={show ? <IoEyeOffOutline aria-hidden /> : <IoEyeOutline aria-hidden />}
          size="sm"
          onClick={() => setShow((v) => !v)}
        />
      }
    />
  );

  return (
    <form className={styles.loginForm} onSubmit={(event) => void submit(event)} noValidate>
      <div className={styles.loginWho}>
        <Avatar name={child.name} src={child.avatarUrl} size="lg" />
        <div>
          <p className={styles.loginWhoName}>{child.name}</p>
          <p className={styles.meta}>{child.yearGroup}</p>
        </div>
      </div>

      <section className={styles.loginOption} aria-labelledby="login-parent">
        <span className={styles.loginIcon} aria-hidden>
          <IoPeopleOutline />
        </span>
        <div className={styles.loginOptionBody}>
          <div className={styles.loginOptionHead}>
            <h3 id="login-parent" className={styles.loginOptionTitle}>
              Login via Parent Account
            </h3>
            <span className={styles.alwaysOn}>Always On</span>
          </div>
          <p className={styles.loginOptionText}>
            {name} opens their account from your dashboard and enters their password.
          </p>
          {direct ? null : passwordField}
        </div>
      </section>

      <section className={styles.loginOption} aria-labelledby="login-direct">
        <span className={styles.loginIcon} aria-hidden>
          <IoDesktopOutline />
        </span>
        <div className={styles.loginOptionBody}>
          <div className={styles.loginOptionHead}>
            <h3 id="login-direct" className={styles.loginOptionTitle}>
              Direct Student Login
            </h3>
          </div>
          <Toggle
            label={`Allow ${name} to log in with their own email and password`}
            hint="Recommended for KS3 and older. The same password works both ways."
            checked={direct}
            onChange={setDirect}
          />
          {direct ? (
            <div className={styles.loginFields}>
              <Input
                label="Student email"
                type="email"
                value={email}
                autoComplete="off"
                error={emailError}
                onChange={(event) => setEmail(event.target.value)}
              />
              {passwordField}
            </div>
          ) : null}
        </div>
      </section>

      <Button type="submit" block loading={busy} leadingIcon={<IoCheckmark aria-hidden />}>
        Save Changes
      </Button>
    </form>
  );
}
