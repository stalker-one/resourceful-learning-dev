import { useMemo, useState } from 'react';
import {
  IoApps,
  IoBook,
  IoCheckmark,
  IoFlask,
  IoLockClosed,
  IoRibbon,
  IoSparkles,
  IoStar,
  IoTrophy,
} from 'react-icons/io5';
import type { IconType } from 'react-icons';
import { Modal } from '../../../ui';
import { cx } from '../../../ui/cx';
import { resolveAssetUrl } from '../../../utils/api.js';
import { nextTrophy, sortGallery, type GallerySort, type GalleryTrophy, type TrophySubject } from '../trophyGallery';
import styles from './Gallery.module.css';
import look from './Profile.module.css';

/** π, drawn: Ionicons has no maths symbol. */
function PiIcon() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
      <path d="M4 7h16M9 7v11M15 7v8c0 2 1 3 3 3" />
    </svg>
  );
}

const FILTERS: { id: 'all' | TrophySubject; label: string; Icon: IconType | typeof PiIcon }[] = [
  { id: 'all', label: 'All Trophies', Icon: IoApps },
  { id: 'maths', label: 'Maths', Icon: PiIcon },
  { id: 'english', label: 'English', Icon: IoBook },
  { id: 'science', label: 'Science', Icon: IoFlask },
  { id: 'other', label: 'Other', Icon: IoStar },
];

const SUBJECT_ICON: Record<TrophySubject, IconType | typeof PiIcon> = {
  maths: PiIcon,
  english: IoBook,
  science: IoFlask,
  other: IoStar,
};

const BADGE_TONE: Record<string, string> = {
  gold: look.badgeGold,
  silver: look.badgeBlue,
  bronze: look.badgeViolet,
};

export function TrophyArt({ trophy, size = 'lg' }: { trophy: GalleryTrophy; size?: 'lg' | 'sm' }) {
  // A picture that does not load (a removed upload, a bad path) falls back to the badge rather
  // than leaving a broken-image box on a learner's profile.
  const [failed, setFailed] = useState<string | null>(null);
  if (trophy.image && failed !== trophy.image) {
    return (
      <img
        className={size === 'lg' ? styles.art : undefined}
        src={resolveAssetUrl(trophy.image)}
        alt=""
        loading="lazy"
        onError={() => setFailed(trophy.image)}
      />
    );
  }
  return (
    <span className={cx(look.trophyBadge, BADGE_TONE[trophy.badgeTone ?? ''] ?? look.badgeGreen, size === 'lg' && styles.badgeLg)} aria-hidden>
      {trophy.badgeTone === 'gold' ? <IoTrophy /> : <IoRibbon />}
    </span>
  );
}

/**
 * The Trophy Gallery (#1069): every trophy the student has earned, and the ones still locked, by
 * subject — with how many are unlocked and what the next one takes.
 */
export function TrophyGallery({ open, onClose, trophies }: { open: boolean; onClose: () => void; trophies: GalleryTrophy[] }) {
  const [filter, setFilter] = useState<'all' | TrophySubject>('all');
  const [sort, setSort] = useState<GallerySort>('latest');
  const unlocked = trophies.filter((t) => t.unlocked).length;
  const next = useMemo(() => nextTrophy(trophies), [trophies]);
  const shown = useMemo(
    () => sortGallery(trophies.filter((t) => filter === 'all' || t.subject === filter), sort),
    [trophies, filter, sort],
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      className={styles.modal}
      title={
        <span className={styles.titleRow}>
          <span className={cx(look.iconTile, look.iconTileLg, look.toneAmber)} aria-hidden>
            <IoTrophy />
          </span>
          <span>
            <span className={styles.title}>
              Trophy Gallery <IoSparkles className={styles.spark} aria-hidden />
            </span>
            <span className={styles.subtitle}>Unlock unique trophies as you learn and complete units.</span>
          </span>
        </span>
      }
    >
      <div className={styles.toolbar}>
        <div className={styles.filters} role="group" aria-label="Subject">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              className={cx(styles.filter, styles[`filter-${f.id}`], filter === f.id && styles.filterOn)}
              onClick={() => setFilter(f.id)}
            >
              <f.Icon aria-hidden /> {f.label}
            </button>
          ))}
        </div>
        <label className={styles.sort}>
          <span className={styles.srOnly}>Sort trophies</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as GallerySort)}>
            <option value="latest">Latest Unlocked</option>
            <option value="locked">Closest to unlocking</option>
            <option value="az">A to Z</option>
          </select>
        </label>
      </div>

      <div className={styles.summary}>
        <div className={styles.summaryPart}>
          <span className={cx(look.iconTile, look.iconTileLg, look.toneViolet, look.iconTileWhite)} aria-hidden>
            <IoTrophy />
          </span>
          <div className={styles.summaryCopy}>
            <span className={styles.summaryLabel}>Trophies Unlocked</span>
            <strong className={styles.summaryValue}>
              {unlocked} <small>/ {trophies.length}</small>
            </strong>
            <progress
              className={cx(look.bar, look.barViolet)}
              value={trophies.length ? Math.round((unlocked / trophies.length) * 100) : 0}
              max={100}
              aria-label={`${unlocked} of ${trophies.length} trophies unlocked`}
            />
          </div>
        </div>
        <div className={cx(styles.summaryPart, styles.summaryNext)}>
          <span className={cx(look.iconTile, look.iconTileLg, look.iconTileWhite, styles.lockTile)} aria-hidden>
            <IoLockClosed />
          </span>
          <div className={styles.summaryCopy}>
            <span className={styles.summaryLabel}>Next Trophy</span>
            <span className={styles.nextText}>{next ? next.text : unlocked ? 'You have unlocked every trophy so far!' : 'Start a Skills Quest unit to earn your first trophy!'}</span>
          </div>
          <IoTrophy className={styles.ghostTrophy} aria-hidden />
        </div>
      </div>

      {shown.length === 0 ? (
        <p className={styles.empty}>
          {trophies.length ? 'No trophies in this subject yet.' : 'Start a Skills Quest unit and your trophies will appear here.'}
        </p>
      ) : (
        <ul className={styles.grid}>
          {shown.map((t) => {
            const SubjectIcon = SUBJECT_ICON[t.subject];
            return (
              <li key={t.id} className={cx(styles.card, !t.unlocked && styles.cardLocked)}>
                {t.unlocked ? (
                  <span className={styles.check} aria-label="Unlocked">
                    <IoCheckmark aria-hidden />
                  </span>
                ) : null}
                <span className={styles.artWrap}>
                  <TrophyArt trophy={t} />
                  {!t.unlocked ? (
                    <span className={styles.lock} aria-label="Locked">
                      <IoLockClosed aria-hidden />
                    </span>
                  ) : null}
                </span>
                <strong className={styles.name}>{t.name}</strong>
                <span className={cx(styles.chip, styles[`chip-${t.subject}`])}>
                  <SubjectIcon aria-hidden /> {t.label}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
