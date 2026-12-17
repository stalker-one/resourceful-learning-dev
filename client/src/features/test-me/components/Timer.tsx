import { useEffect, useRef, useState } from 'react';
import { IoTimeOutline } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import styles from './TestMe.module.css';

/**
 * Counts one question down. It is a nudge, not a punishment: at zero the answer in the box is
 * submitted as it stands. The last ten seconds turn amber so the pressure is visible, not sudden.
 */
export function Timer({
  seconds,
  running,
  onExpire,
}: {
  seconds: number;
  running: boolean;
  onExpire: () => void;
}) {
  const [left, setLeft] = useState(seconds);
  const expired = useRef(false);

  useEffect(() => {
    setLeft(seconds);
    expired.current = false;
  }, [seconds]);

  useEffect(() => {
    if (!running) return undefined;
    if (left <= 0) {
      if (!expired.current) {
        expired.current = true;
        onExpire();
      }
      return undefined;
    }
    const id = window.setTimeout(() => setLeft((current) => current - 1), 1000);
    return () => window.clearTimeout(id);
  }, [left, onExpire, running]);

  return (
    <p
      className={cx(styles.timer, left <= 10 && running && styles.timerLow)}
      role="timer"
      aria-live="off"
    >
      <IoTimeOutline aria-hidden />
      {`${left}s`}
    </p>
  );
}
