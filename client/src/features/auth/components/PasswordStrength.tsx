import { passwordStrength } from '../passwordStrength';
import styles from './authForm.module.css';

export default function PasswordStrength({ password }: { password: string }) {
  const result = passwordStrength(password);
  return (
    <div className={styles.meter} aria-live="polite">
      <div className={styles.meterTrack}>
        <div className={styles.meterFill} data-score={result.score} />
      </div>
      <p className={styles.meterLabel}>{result.label}</p>
    </div>
  );
}
