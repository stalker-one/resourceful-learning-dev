import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { IoArrowBackOutline, IoChevronForward } from 'react-icons/io5';
import { Avatar } from '../../../ui';
import { landingFor, useSession } from '../../../core/session';
import { settingsHubCopy } from '../catalogue';
import styles from '../Settings.module.css';

export function SettingsChrome({
  title,
  subtitle,
  showWho = false,
  children,
}: {
  title: string;
  subtitle: string;
  showWho?: boolean;
  children: ReactNode;
}) {
  const { user } = useSession();
  const copy = settingsHubCopy(user?.role);
  const name = user?.displayName || user?.name || 'You';

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <Link to={showWho ? landingFor(user?.role) : '/settings'} className={styles.back}>
          <IoArrowBackOutline aria-hidden />
          {showWho ? 'Back' : 'Back to Settings'}
        </Link>
        <header className={styles.hero}>
          <div>
            <h1 className={styles.title}>{title}</h1>
            <p className={styles.lede}>{subtitle}</p>
          </div>
          {showWho ? (
            <Link to={copy.whoTo} className={styles.who}>
              <Avatar name={name} size="md" />
              <span className={styles.whoText}>
                <span className={styles.whoName}>{name.split(' ')[0]}</span>
                <span className={styles.whoCaption}>{copy.whoCaption}</span>
              </span>
              <IoChevronForward className={styles.whoChevron} aria-hidden />
            </Link>
          ) : null}
        </header>
        {children}
      </div>
    </div>
  );
}
