import type { ReactNode } from 'react';
import styles from './ComingSoonHero.module.css';

export const COMING_SOON_BANNER_SRC = '/images/coming-soon-banner-new.png';

type BannerProps = {
  className?: string;
};

export function ComingSoonBannerImage({ className }: BannerProps) {
  return (
    <img
      src={COMING_SOON_BANNER_SRC}
      alt=""
      className={className}
      width={1554}
      height={1012}
      decoding="async"
    />
  );
}

type Props = {
  heading?: string;
  description?: ReactNode;
  actions?: ReactNode;
  compact?: boolean;
  className?: string;
};

/** Shared coming-soon hero with the site banner art and optional copy/actions. */
export function ComingSoonHero({
  heading = 'Coming Soon',
  description,
  actions,
  compact = false,
  className = '',
}: Props) {
  const sectionClass = [styles.section, compact ? styles.compact : '', className]
    .filter(Boolean)
    .join(' ');

  return (
    <section className={sectionClass} aria-labelledby="coming-soon-heading">
      <div className={styles.inner}>
        <ComingSoonBannerImage className={styles.banner} />
        <h1 id="coming-soon-heading" className="sr-only">
          {heading}
        </h1>
        {description ? <p className={styles.description}>{description}</p> : null}
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
    </section>
  );
}
