import { useState } from 'react';
import { IoCopyOutline, IoCheckmarkOutline } from 'react-icons/io5';
import { Button, Modal } from '../../../ui';
import { firstName } from '../format';
import styles from './ParentHub.module.css';

type ConfirmResetProps = {
  open: boolean;
  mode: 'confirm-reset';
  childName: string;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

type RevealProps = {
  open: boolean;
  mode: 'reveal' | 'created';
  childName: string;
  temporaryPassword: string;
  onClose: () => void;
};

export type ShareCredentialsDialogProps = ConfirmResetProps | RevealProps;

/** One-time password share / reset confirmation for a child's account. */
export function ShareCredentialsDialog(props: ShareCredentialsDialogProps) {
  const name = firstName(props.childName);

  if (props.mode === 'confirm-reset') {
    return (
      <Modal
        open={props.open}
        onClose={props.onClose}
        title={`Reset ${name}'s password?`}
        description="We'll create a new temporary password. Their current one will stop working straight away."
        size="sm"
      >
        <div className={styles.credentialsActions}>
          <Button type="button" variant="ghost" onClick={props.onClose}>Cancel</Button>
          <Button type="button" loading={props.loading} onClick={props.onConfirm}>
            Reset password
          </Button>
        </div>
      </Modal>
    );
  }

  const title = props.mode === 'created' ? `${name}'s account is ready` : `New password for ${name}`;
  const description =
    props.mode === 'created'
      ? 'They do not need an email. Sign in as you, pick their name, then enter this password.'
      : 'Share this password with them now. For security, we only show it once.';

  return (
    <RevealCredentials
      open={props.open}
      title={title}
      description={description}
      profileName={name}
      temporaryPassword={props.temporaryPassword}
      onClose={props.onClose}
    />
  );
}

function RevealCredentials({
  open,
  title,
  description,
  profileName,
  temporaryPassword,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  profileName: string;
  temporaryPassword: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState<'name' | 'pass' | 'both' | null>(null);

  const copy = async (which: 'name' | 'pass' | 'both') => {
    const text =
      which === 'name'
        ? profileName
        : which === 'pass'
          ? temporaryPassword
          : `Profile: ${profileName}\nPassword: ${temporaryPassword}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
    } catch {
      setCopied(null);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={title} description={description} size="sm">
      <div className={styles.credentials}>
        <div className={styles.credentialRow}>
          <div>
            <p className={styles.credentialLabel}>Profile name</p>
            <p className={styles.credentialValue}>{profileName}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            leadingIcon={copied === 'name' ? <IoCheckmarkOutline aria-hidden /> : <IoCopyOutline aria-hidden />}
            onClick={() => void copy('name')}
          >
            {copied === 'name' ? 'Copied' : 'Copy'}
          </Button>
        </div>
        <div className={styles.credentialRow}>
          <div>
            <p className={styles.credentialLabel}>Password</p>
            <p className={styles.credentialValue}>{temporaryPassword}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            leadingIcon={copied === 'pass' ? <IoCheckmarkOutline aria-hidden /> : <IoCopyOutline aria-hidden />}
            onClick={() => void copy('pass')}
          >
            {copied === 'pass' ? 'Copied' : 'Copy'}
          </Button>
        </div>
      </div>
      <div className={styles.credentialsActions}>
        <Button
          type="button"
          variant="secondary"
          leadingIcon={copied === 'both' ? <IoCheckmarkOutline aria-hidden /> : <IoCopyOutline aria-hidden />}
          onClick={() => void copy('both')}
        >
          {copied === 'both' ? 'Copied' : 'Copy both'}
        </Button>
        <Button type="button" onClick={onClose}>Done</Button>
      </div>
    </Modal>
  );
}
