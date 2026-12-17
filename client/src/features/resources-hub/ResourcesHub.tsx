import { useMemo, useState } from 'react';
import {
  IoBookOutline,
  IoCalendarOutline,
  IoCreateOutline,
  IoLibraryOutline,
  IoRefreshOutline,
  IoSearchOutline,
  IoStarOutline,
} from 'react-icons/io5';
import { cx } from '../../ui';
import {
  FALLBACK_STAGES,
  HUB_CHIPS,
  hubCardCopy,
  type HubChipId,
  type HubKeyStage,
} from './copy';
import styles from './ResourcesHub.module.css';
import { StageArt } from './stageArt';

const CHIP_ICONS: Record<HubChipId, typeof IoStarOutline> = {
  popular: IoStarOutline,
  practice: IoCreateOutline,
  homework: IoBookOutline,
  revision: IoRefreshOutline,
  subject: IoLibraryOutline,
  year: IoCalendarOutline,
};

export type ResourcesHubProps = {
  keyStages: HubKeyStage[];
  searchTerm: string;
  onSearch: (value: string) => void;
  onSelectStage: (id: string, stage: HubKeyStage) => void;
};

export function ResourcesHub({
  keyStages,
  searchTerm,
  onSearch,
  onSelectStage,
}: ResourcesHubProps) {
  const [chip, setChip] = useState<HubChipId>('popular');
  const cards = useMemo(() => {
    const list = Array.isArray(keyStages) && keyStages.length ? keyStages : FALLBACK_STAGES;
    return list.map((stage) => ({
      stage,
      copy: hubCardCopy(stage),
    }));
  }, [keyStages]);

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <img
          className={styles.heroBg}
          src="/images/resources-panda.jpg"
          alt=""
        />
        <h1 className={styles.title}>
          Explore Learning <span className={styles.accent}>Resources</span>
        </h1>
        <p className={styles.lead}>Everything you need to learn, practise and revise.</p>
        <p className={styles.caption}>
          Curriculum-aligned books, worksheets, quizzes and more for every key stage.
        </p>
        <label className={styles.search}>
          <IoSearchOutline aria-hidden />
          <span className="sr-only">Search for a topic or resource</span>
          <input
            className={styles.searchInput}
            type="search"
            value={searchTerm}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Search for a topic or resource..."
          />
        </label>
        <ul className={styles.chips}>
          {HUB_CHIPS.map((item) => {
            const Icon = CHIP_ICONS[item.id];
            const active = chip === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className={cx(styles.chip, active && styles.chipActive)}
                  aria-pressed={active}
                  onClick={() => setChip(item.id)}
                >
                  <Icon aria-hidden />
                  {item.label}
                </button>
              </li>
            );
          })}
        </ul>
      </header>

      <section className={styles.section} aria-labelledby="resources-start">
        <h2 id="resources-start" className={styles.sectionTitle}>
          Where would you like to start?
        </h2>
        <p className={styles.sectionLead}>
          Choose a key stage to explore books for this age group.
        </p>
        <div className={styles.grid}>
          {cards.map(({ stage, copy }) => (
            <button
              key={copy.id || copy.title}
              type="button"
              className={cx(styles.card, styles[copy.kind])}
              onClick={() => onSelectStage(copy.id, stage)}
            >
              {copy.comingSoon && <span className={styles.soon}>Coming soon</span>}
              <div className={styles.body}>
                <h3 className={styles.cardTitle}>{copy.title}</h3>
                <p className={styles.meta}>{copy.meta}</p>
                <p className={styles.blurb}>{copy.blurb}</p>
                <span className={cx(styles.cta, copy.comingSoon && styles.ctaSoon)}>
                  {copy.comingSoon ? 'Coming soon' : 'Explore resources'}
                </span>
              </div>
              <StageArt kind={copy.kind} />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
