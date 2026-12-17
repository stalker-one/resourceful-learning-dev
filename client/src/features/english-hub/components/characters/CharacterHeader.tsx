import { IoCheckmarkCircle } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { resolveAssetUrl } from '../../../../utils/api';
import { cx } from '../../../../ui/cx';
import type { Character, CharacterSummary } from '../../types';
import { ArtImage } from '../ArtImage';
import styles from '../study/StudyHeader.module.css';
import { shortLine } from './shortLine';
import { CHARACTER_TABS, type CharacterTab } from './tabs';

type Props = {
  articleTitle: string;
  bannerUrl: string;
  characters: CharacterSummary[];
  completedKeys: string[];
  character: Pick<Character, 'key' | 'name' | 'role' | 'tagline' | 'imageUrl'>;
  tab: CharacterTab;
  hrefFor: (characterKey: string, tab?: CharacterTab) => string;
};

/** The Analysis and Exam tabs retitle the hero, as in the references. */
function heroCopy(tab: CharacterTab, name: string, role: string, tagline: string) {
  if (tab === 'analysis') {
    return { sub: 'Deeper Analysis', text: `Understand how the writer presents ${name}, the methods used and key interpretations.` };
  }
  if (tab === 'exam') {
    return { sub: 'Exam Focus & Practice', text: 'Apply your knowledge, build stronger analysis and practise GCSE-style questions.' };
  }
  // Without a role the tagline moves up, rather than leaving a blank line over it.
  return role.trim() ? { sub: role, text: tagline } : { sub: tagline, text: '' };
}

export function CharacterHeader({ articleTitle, bannerUrl, characters, completedKeys, character, tab, hrefFor }: Props) {
  const banner = resolveAssetUrl(character.imageUrl || bannerUrl);
  const copy = heroCopy(tab, character.name, character.role, character.tagline);

  return (
    <>
      <nav className={styles.chips} aria-label="Characters">
        {characters.map((c) => {
          const active = c.key === character.key;
          const done = completedKeys.includes(c.key);
          return (
            <Link
              key={c.key}
              to={hrefFor(c.key)}
              className={cx(styles.chip, active && styles.chipActive)}
              aria-current={active ? 'page' : undefined}
            >
              <span className={styles.avatar}>
                <ArtImage src={c.imageUrl} />
              </span>
              <span className={styles.chipText}>
                <span className={styles.chipName}>{c.name}</span>
                <span className={styles.chipRole}>{shortLine(c)}</span>
              </span>
              {done ? (
                <>
                  <IoCheckmarkCircle aria-hidden className={styles.done} />
                  <span className={styles.srOnly}>(completed)</span>
                </>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <header className={styles.hero}>
        {banner ? <img className={styles.image} src={banner} alt="" aria-hidden /> : null}
        <div className={styles.scrim} aria-hidden />
        <div className={styles.inner}>
          <div className={styles.copy}>
            <p className={styles.eyebrow}>
              {articleTitle} <span aria-hidden>|</span> Character Study
            </p>
            <h1 className={styles.name}>{character.name}</h1>
            <p className={styles.role}>{copy.sub}</p>
          </div>
          {copy.text ? <p className={styles.tagline}>{copy.text}</p> : null}
        </div>
      </header>

      <nav className={styles.tabs} aria-label={`${character.name} study`}>
        {CHARACTER_TABS.map((t) => {
          const active = t.key === tab;
          return (
            <Link
              key={t.key}
              to={hrefFor(character.key, t.key)}
              className={cx(styles.tab, active && styles.tabActive)}
              aria-current={active ? 'page' : undefined}
            >
              {t.icon}
              {t.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
