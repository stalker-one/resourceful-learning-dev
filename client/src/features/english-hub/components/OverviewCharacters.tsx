import { resolveAssetUrl } from '../../../utils/api';
import styles from './OverviewCharacters.module.css';
import { useTextWords } from '../content/wording';

export type CharacterCard = {
  id: string;
  name: string;
  role?: string;
  blurb?: string;
  imageUrl?: string;
};

type Props = {
  title: string;
  characters: CharacterCard[];
  bannerImageUrl?: string;
  bandTitle?: string;
  bandDescription?: string;
};

function CrownIcon() {
  return (
    <svg className={styles.crown} viewBox="0 0 16 16" aria-hidden>
      <path
        d="M2.2 12.6h11.6L12.4 6.4 8 9.1 3.6 6.4 2.2 12.6Zm1.1-8.2.9 2.4L8 4.2l3.8 2.6.9-2.4L8 6.1 3.3 4.4Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function OverviewCharacters({ title, characters, bannerImageUrl, bandTitle, bandDescription }: Props) {
  const words = useTextWords();
  const banner = resolveAssetUrl(bannerImageUrl || '');
  const heading = (bandTitle || '').trim() || 'Main characters';
  const lead =
    (bandDescription || '').trim() ||
    `Meet the key characters in ${title}. Explore their roles, relationships and how ${words.authorName} presents them throughout the ${words.work}.`;
  return (
    <section className={styles.wrap} aria-labelledby="overview-characters">
      <header className={banner ? styles.headWithArt : styles.head}>
        <div className={styles.headCopy}>
          <p className={styles.kicker}>01 | Overview</p>
          <h2 id="overview-characters">{heading}</h2>
          <p>{lead}</p>
        </div>
        {banner ? <img className={styles.headArt} src={banner} alt="" /> : null}
      </header>

      <ul className={styles.grid}>
        {characters.map((person) => {
          const image = resolveAssetUrl(person.imageUrl || '');
          return (
            <li key={person.id} className={styles.card}>
              {image ? (
                <img className={styles.portrait} src={image} alt="" />
              ) : (
                <div className={styles.portraitEmpty} aria-hidden />
              )}
              <div className={styles.copy}>
                <h3 className={styles.name}>
                  <CrownIcon />
                  {person.name}
                </h3>
                {person.role ? <p className={styles.role}>{person.role}</p> : null}
                {person.blurb ? <p className={styles.blurb}>{person.blurb}</p> : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
