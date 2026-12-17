import { useState } from 'react';
import { cx } from '../cx';
import styles from './Avatar.module.css';

export type AvatarProps = {
  name: string;
  src?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
};

export function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts.slice(0, 2).map((part) => part[0]!.toUpperCase()).join('');
}

/** Image avatar with an initials fallback (also used when the image fails to load). */
export function Avatar({ name, src, size = 'md', className }: AvatarProps) {
  const [broken, setBroken] = useState(false);
  const showImage = Boolean(src) && !broken;
  return (
    <span className={cx(styles.avatar, styles[size], className)} role="img" aria-label={name}>
      {showImage ? (
        <img src={src ?? undefined} alt="" className={styles.image} onError={() => setBroken(true)} />
      ) : (
        <span className={styles.initials} aria-hidden>{initialsFor(name)}</span>
      )}
    </span>
  );
}
