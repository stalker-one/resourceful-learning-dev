import styles from './AppShell.module.css';

/** Keyboard users jump straight to `<main id="main">`; visible only while focused. */
export function SkipLink({ target = '#main' }: { target?: string }) {
  return <a href={target} className={styles.skipLink}>Skip to content</a>;
}
