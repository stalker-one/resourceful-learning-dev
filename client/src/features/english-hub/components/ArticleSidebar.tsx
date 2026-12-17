import { useEffect, useState } from 'react';
import {
  IoArrowBack,
  IoBulbOutline,
  IoChatbubbleEllipsesOutline,
  IoCheckmarkCircleOutline,
  IoChevronBack,
  IoChevronForward,
  IoDocumentTextOutline,
  IoFilmOutline,
  IoPersonOutline,
  IoSearchOutline,
  IoShieldOutline,
  IoSparkles,
  IoTrophyOutline,
} from 'react-icons/io5';
import { Link, NavLink } from 'react-router-dom';
import { resolveAssetUrl } from '../../../utils/api';
import { cx } from '../../../ui/cx';
import { isLiveSection } from '../liveSections';
import type { EnglishHubArticle, EnglishHubNavItem, NavGroupId } from '../types';
import styles from './ArticleSidebar.module.css';

const GROUP_ORDER: NavGroupId[] = ['overview', 'the-text', 'explore', 'exam'];
const COLLAPSE_KEY = 'englishHubLearnerSidebarCollapsed';

const GROUP_TITLE: Record<NavGroupId, (title: string) => string> = {
  overview: () => '',
  'the-text': () => 'THE TEXT',
  explore: (title) => `EXPLORE ${title.toUpperCase()}`,
  exam: () => 'EXAM PREPARATION',
};

const ICONS: Record<string, typeof IoDocumentTextOutline> = {
  overview: IoDocumentTextOutline,
  document: IoDocumentTextOutline,
  person: IoPersonOutline,
  bulb: IoBulbOutline,
  shield: IoShieldOutline,
  quote: IoChatbubbleEllipsesOutline,
  checklist: IoCheckmarkCircleOutline,
  search: IoSearchOutline,
  trophy: IoTrophyOutline,
  video: IoFilmOutline,
};

/** Entries marked with a sparkle in the sidebar (#1001). */
const SPARKLE = new Set(['music-video']);

type Props = {
  article: EnglishHubArticle;
  nav: EnglishHubNavItem[];
  activeKey: string;
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
};

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
}

export function ArticleSidebar({
  article,
  nav,
  activeKey,
  collapsed: collapsedProp,
  onCollapsedChange,
}: Props) {
  const [internalCollapsed, setInternalCollapsed] = useState(readCollapsed);
  const collapsed = collapsedProp ?? internalCollapsed;
  const quoteImage = resolveAssetUrl(article.quoteImageUrl || article.imageUrl);

  useEffect(() => {
    if (collapsedProp !== undefined) return;
    try {
      window.localStorage.setItem(COLLAPSE_KEY, internalCollapsed ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [internalCollapsed, collapsedProp]);

  function toggle() {
    const next = !collapsed;
    if (onCollapsedChange) onCollapsedChange(next);
    else setInternalCollapsed(next);
  }

  return (
    <aside
      className={cx(styles.sidebar, collapsed && styles.sidebarCollapsed)}
      aria-label={`${article.title} navigation`}
      data-collapsed={collapsed ? 'true' : 'false'}
    >
      <div className={styles.topRow}>
        {!collapsed && (
          <Link className={styles.back} to="/english-hub">
            <IoArrowBack aria-hidden />
            Back to {article.title}
          </Link>
        )}
        <button
          type="button"
          className={styles.collapseBtn}
          onClick={toggle}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <IoChevronForward aria-hidden /> : <IoChevronBack aria-hidden />}
          <span className={styles.srOnly}>{collapsed ? 'Expand sidebar' : 'Collapse sidebar'}</span>
        </button>
      </div>

      {!collapsed && (
        <>
          <nav className={styles.nav} aria-label={`${article.title} sections`}>
            {GROUP_ORDER.map((group) => {
              const items = nav.filter((n) => n.navGroup === group);
              if (items.length === 0) return null;
              const heading = GROUP_TITLE[group](article.title);
              return (
                <div key={group} className={styles.group}>
                  {heading ? <p className={styles.groupTitle}>{heading}</p> : null}
                  <ul className={styles.list}>
                    {items.map((item) => {
                      const Icon = ICONS[item.icon] || IoDocumentTextOutline;
                      const active = item.key === activeKey;
                      const icon = group !== 'overview' ? (
                        <span className={styles.icon} aria-hidden>
                          <Icon />
                        </span>
                      ) : null;
                      if (!isLiveSection(item.key)) {
                        return (
                          <li key={item.key}>
                            <span className={styles.soon}>
                              {icon}
                              <span className={styles.soonLabel}>{item.navLabel}</span>
                              <span className={styles.soonNote}>Coming soon</span>
                            </span>
                          </li>
                        );
                      }
                      return (
                        <li key={item.key}>
                          <NavLink
                            to={`/english-hub/${article.slug}/${item.key}`}
                            className={cx(styles.link, active && styles.active)}
                            aria-current={active ? 'page' : undefined}
                          >
                            {icon}
                            {item.navLabel}
                            {SPARKLE.has(item.key) ? <IoSparkles className={styles.sparkle} aria-hidden /> : null}
                          </NavLink>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </nav>

          {(article.quoteText || quoteImage) && (
            <figure className={styles.quoteCard}>
              {quoteImage ? <img src={quoteImage} alt="" className={styles.quoteImage} /> : null}
              <figcaption className={styles.quoteCaption}>
                {article.quoteText ? <p className={styles.quoteText}>“{article.quoteText}”</p> : null}
                {article.quoteAttribution ? (
                  <p className={styles.quoteAttr}>— {article.quoteAttribution}</p>
                ) : null}
              </figcaption>
            </figure>
          )}
        </>
      )}
    </aside>
  );
}
