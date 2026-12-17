import { IoBookOutline, IoClose, IoDocumentTextOutline, IoLayersOutline } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { cx } from '../../../../ui/cx';
import { isLiveSection } from '../../liveSections';
import type { EnglishHubNavItem, FullTextPart } from '../../types';
import { Overlay } from './Overlay';
import { SceneContents } from './SceneContents';
import styles from './ContentsDrawer.module.css';

type Props = {
  articleTitle: string;
  articleSlug: string;
  nav: EnglishHubNavItem[];
  activeSectionKey: string;
  parts: FullTextPart[];
  currentSceneKey: string | null;
  readSceneKeys: string[];
  hrefFor: (sceneKey: string) => string;
  onClose: () => void;
};

const NAV_ICON: Record<string, typeof IoDocumentTextOutline> = {
  overview: IoBookOutline,
  'full-text': IoDocumentTextOutline,
  'act-by-act': IoLayersOutline,
};

/** Phone navigation (mobile reference, third screen): article pages on top, Contents below. */
export function ContentsDrawer({
  articleTitle,
  articleSlug,
  nav,
  activeSectionKey,
  parts,
  currentSceneKey,
  readSceneKeys,
  hrefFor,
  onClose,
}: Props) {
  const pages = nav.filter((n) => n.navGroup === 'overview' || n.navGroup === 'the-text');

  return (
    <Overlay variant="drawer" labelledBy="contents-drawer-title" onClose={onClose}>
      <div className={styles.head}>
        <IoBookOutline aria-hidden className={styles.headIcon} />
        <h2 id="contents-drawer-title" className={styles.title}>
          {articleTitle}
        </h2>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close contents">
          <IoClose aria-hidden />
        </button>
      </div>
      <ul className={styles.pages}>
        {pages.map((item) => {
          const Icon = NAV_ICON[item.key] ?? IoDocumentTextOutline;
          const active = item.key === activeSectionKey;
          if (!isLiveSection(item.key)) {
            return (
              <li key={item.key}>
                <span className={cx(styles.page, styles.pageSoon)}>
                  <Icon aria-hidden />
                  <span className={styles.pageLabel}>{item.navLabel}</span>
                  <span className={styles.soon}>Coming soon</span>
                </span>
              </li>
            );
          }
          return (
            <li key={item.key}>
              <Link
                to={`/english-hub/${articleSlug}/${item.key}`}
                className={cx(styles.page, active && styles.pageActive)}
                aria-current={active ? 'page' : undefined}
                onClick={onClose}
              >
                <Icon aria-hidden />
                <span className={styles.pageLabel}>{item.navLabel}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <div className={styles.divider} />
      <SceneContents
        parts={parts}
        currentKey={currentSceneKey}
        readSceneKeys={readSceneKeys}
        hrefFor={hrefFor}
        onNavigate={onClose}
        variant="plain"
      />
    </Overlay>
  );
}
