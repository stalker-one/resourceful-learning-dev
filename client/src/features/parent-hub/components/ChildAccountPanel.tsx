import { useState } from 'react';
import { IoInformationCircleOutline } from 'react-icons/io5';
import { Button, Input, useToast } from '../../../ui';
import { isValidOptionalEmail, isValidUsername, lastSignInLabel } from '../account';
import { useResetChildPassword } from '../hooks';
import type { ChildSummary } from '../types';
import styles from './ParentHub.module.css';
import { ShareCredentialsDialog } from './ShareCredentialsDialog';

export type AccountDraft = {
  username: string;
  /** Optional recovery email for older children; leave blank for young kids. */
  email: string;
};

type Props = {
  child: ChildSummary;
  value: AccountDraft;
  onChange: (next: AccountDraft) => void;
  now?: Date;
};

/** Account & Login tab: username, optional email, set/reset password, login status. */
export function ChildAccountPanel({ child, value, onChange, now = new Date() }: Props) {
  const [editingUser, setEditingUser] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [temporaryPassword, setTemporaryPassword] = useState<string | null>(null);
  const reset = useResetChildPassword(child.id);
  const toast = useToast();

  const usernameError =
    editingUser && value.username.trim() && !isValidUsername(value.username)
      ? 'Use 2–32 letters, numbers, dots or hyphens.'
      : undefined;
  const emailError = editingEmail && value.email.trim() && !isValidOptionalEmail(value.email)
    ? 'Enter a valid email.'
    : undefined;
  const setPasswordError =
    newPassword && newPassword.length < 4
      ? 'Use at least 4 characters.'
      : newPassword && confirmPassword && newPassword !== confirmPassword
        ? 'Passwords do not match.'
        : undefined;

  const runReset = () => {
    reset.mutate(undefined, {
      onSuccess: ({ temporaryPassword: next }) => {
        setConfirmReset(false);
        setTemporaryPassword(next);
      },
      onError: (err) => {
        toast.error(err instanceof Error ? err.message : 'Could not reset the password. Try again.');
        setConfirmReset(false);
      },
    });
  };

  const runSetPassword = () => {
    if (!newPassword || newPassword.length < 4 || newPassword !== confirmPassword) return;
    reset.mutate(newPassword, {
      onSuccess: ({ temporaryPassword: next }) => {
        setNewPassword('');
        setConfirmPassword('');
        setTemporaryPassword(next);
        toast.success('Password updated.');
      },
      onError: (err) => {
        toast.error(err instanceof Error ? err.message : 'Could not set the password. Try again.');
      },
    });
  };

  return (
    <div className={styles.accountPanel}>
      <div className={styles.accountRow}>
        <Input
          label="Username"
          value={value.username}
          readOnly={!editingUser}
          autoComplete="off"
          spellCheck={false}
          error={usernameError}
          hint={editingUser ? 'Shown on their profile card — they pick their name, not this slug.' : undefined}
          onChange={(event) => onChange({ ...value, username: event.target.value })}
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={styles.accountAction}
          onClick={() => setEditingUser((open) => !open)}
        >
          {editingUser ? 'Done' : 'Change'}
        </Button>
      </div>

      <div className={styles.accountRow}>
        <Input
          label="Email (optional)"
          type="email"
          value={value.email}
          readOnly={!editingEmail}
          autoComplete="off"
          error={emailError}
          hint={editingEmail ? 'Only needed for older children who already have an email. Leave blank otherwise.' : undefined}
          onChange={(event) => onChange({ ...value, email: event.target.value })}
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={styles.accountAction}
          onClick={() => setEditingEmail((open) => !open)}
        >
          {editingEmail ? 'Done' : 'Change'}
        </Button>
      </div>

      <div className={styles.accountSetPassword}>
        <Input
          label="Set a new password"
          type="password"
          value={newPassword}
          autoComplete="new-password"
          error={setPasswordError}
          hint="They enter this after picking their name on your account."
          onChange={(event) => setNewPassword(event.target.value)}
        />
        <Input
          label="Confirm new password"
          type="password"
          value={confirmPassword}
          autoComplete="new-password"
          onChange={(event) => setConfirmPassword(event.target.value)}
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={!newPassword || Boolean(setPasswordError) || newPassword !== confirmPassword}
          loading={reset.isPending && !confirmReset}
          onClick={runSetPassword}
        >
          Save password
        </Button>
      </div>

      <div className={styles.accountRow}>
        <p className={styles.accountResetHint}>Forgotten? Generate a temporary password instead.</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={styles.accountAction}
          onClick={() => setConfirmReset(true)}
        >
          Reset Password
        </Button>
      </div>

      <div className={styles.loginStatus} role="status">
        <span className={styles.loginDot} aria-hidden />
        <div>
          <p className={styles.loginStatusTitle}>Active</p>
          <p className={styles.loginStatusMeta}>{lastSignInLabel(child.lastActiveAt, now)}</p>
        </div>
        <IoInformationCircleOutline className={styles.loginInfo} aria-hidden />
      </div>

      {confirmReset && (
        <ShareCredentialsDialog
          open
          mode="confirm-reset"
          childName={child.name}
          loading={reset.isPending}
          onConfirm={runReset}
          onClose={() => setConfirmReset(false)}
        />
      )}

      {temporaryPassword && (
        <ShareCredentialsDialog
          open
          mode="reveal"
          childName={child.name}
          temporaryPassword={temporaryPassword}
          onClose={() => setTemporaryPassword(null)}
        />
      )}
    </div>
  );
}

export function accountDraftErrors(value: AccountDraft): string | undefined {
  if (value.email.trim() && !isValidOptionalEmail(value.email)) {
    return 'Enter a valid email.';
  }
  if (value.username.trim() && !isValidUsername(value.username)) {
    return 'Use 2–32 letters, numbers, dots or hyphens.';
  }
  return undefined;
}
