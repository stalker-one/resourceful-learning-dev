import { useState, type FormEvent } from 'react';
import { IoEyeOffOutline, IoEyeOutline, IoPlayCircle } from 'react-icons/io5';
import { Button, IconButton, Input, Modal, useToast, type ButtonVariant } from '../../../ui';
import { firstName } from '../format';
import { useSwitchToChild } from '../hooks';
import type { ChildSummary } from '../types';
import styles from './ParentHub.module.css';

/** "Start Mia's session" for supervised children, "Log in as Mia" for independent ones. */
export function SwitchButton({
  child,
  variant = 'secondary',
  size = 'sm',
  className,
}: {
  child: ChildSummary;
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const switcher = useSwitchToChild();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState(false);
  const name = firstName(child.name);
  // Every card says the same short thing; the accessible name says whose account it opens.
  const label = 'Open My Account';
  const accessibleName = `Open ${name}'s account`;
  const passwordError = touched && !password ? 'Enter their password.' : undefined;

  const close = () => {
    setOpen(false);
    setPassword('');
    setShowPassword(false);
    setTouched(false);
    switcher.reset();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (!password) return;
    switcher.mutate(
      { id: child.id, password },
      {
        onError: (err) => toast.error(err instanceof Error ? err.message : `Could not switch to ${name}'s account. Try again.`),
      },
    );
  };

  return (
    <>
      <Button
        variant={variant}
        size={size}
        className={className}
        leadingIcon={<IoPlayCircle aria-hidden="true" />}
        aria-label={accessibleName}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>

      <Modal
        open={open}
        onClose={close}
        title={`Open ${name}'s account`}
        description="They pick their name on your account, then enter the password you set for them."
        size="sm"
      >
        <form className={styles.form} onSubmit={submit} noValidate>
          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            value={password}
            autoComplete="current-password"
            error={passwordError ?? (switcher.isError ? switcher.error.message : undefined)}
            onChange={(event) => setPassword(event.target.value)}
            endAdornment={(
              <IconButton
                type="button"
                label={showPassword ? 'Hide password' : 'Show password'}
                icon={showPassword ? <IoEyeOffOutline aria-hidden="true" /> : <IoEyeOutline aria-hidden="true" />}
                size="sm"
                onClick={() => setShowPassword((current) => !current)}
              />
            )}
          />
          <div className={styles.formActions}>
            <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
            <Button type="submit" loading={switcher.isPending}>Continue</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
