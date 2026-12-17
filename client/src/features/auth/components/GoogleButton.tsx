import { IoLogoGoogle } from 'react-icons/io5';
import { pendingSprint2 } from '../api';
import styles from './authForm.module.css';

export default function GoogleButton() {
  return (
    <button
      type="button"
      className={styles.secondary}
      disabled
      aria-disabled="true"
      title="Google sign-in will be available with unified auth"
      onClick={() => pendingSprint2('google')}
    >
      <IoLogoGoogle aria-hidden className="text-lg" />
      Continue with Google
    </button>
  );
}
