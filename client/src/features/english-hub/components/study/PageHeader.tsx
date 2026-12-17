import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { resolveAssetUrl } from '../../../../utils/api';
import { cx } from '../../../../ui/cx';
import styles from './PageHeader.module.css';

export type PageTab = { key: string; label: string; icon: ReactNode; href: string };

type Props = {
  /** Small caps line above the title, e.g. "Macbeth | Context". */
  eyebrow: string;
  /** Plain words before the gold accent word. */
  title: string;
  accent?: string;
  lead: string;
  bannerUrl: string;
  icon?: ReactNode;
  tabs?: PageTab[];
  activeTab?: string;
  tabsLabel?: string;
  /** Extra content on the right of the hero, e.g. a progress badge. */
  aside?: ReactNode;
};

/**
 * Hero and tab bar for the Context, Key Quotations, Essay Plans and Final Quiz pages
 * (#926): dark banner, a gold italic accent word, and pill tabs that scroll sideways on phones.
 */
export function PageHeader({ eyebrow, title, accent, lead, bannerUrl, icon, tabs, activeTab, tabsLabel, aside }: Props) {
  const banner = resolveAssetUrl(bannerUrl);
  return (
    <>
      <header className={styles.hero}>
        {banner ? <img className={styles.image} src={banner} alt="" aria-hidden /> : null}
        <div className={styles.scrim} aria-hidden />
        <div className={styles.inner}>
          <div className={styles.copy}>
            <p className={styles.eyebrow}>{eyebrow}</p>
            <h1 className={styles.title}>
              {icon ? (
                <span className={styles.titleIcon} aria-hidden>
                  {icon}
                </span>
              ) : null}
              <span>
                {title}
                {accent ? (
                  <>
                    {' '}
                    <em className={styles.accent}>{accent}</em>
                  </>
                ) : null}
              </span>
            </h1>
            <p className={styles.lead}>{lead}</p>
          </div>
          {aside ? <div className={styles.aside}>{aside}</div> : null}
        </div>
      </header>

      {tabs && tabs.length > 0 ? (
        <nav className={styles.tabs} aria-label={tabsLabel}>
          {tabs.map((tab) => {
            const active = tab.key === activeTab;
            return (
              <Link
                key={tab.key}
                to={tab.href}
                className={cx(styles.tab, active && styles.tabActive)}
                aria-current={active ? 'page' : undefined}
              >
                {tab.icon}
                {tab.label}
              </Link>
            );
          })}
        </nav>
      ) : null}
    </>
  );
}
