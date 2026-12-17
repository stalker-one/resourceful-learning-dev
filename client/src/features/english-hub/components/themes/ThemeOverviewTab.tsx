import type { ReactNode } from 'react';
import {
  IoArrowForward,
  IoBookOutline,
  IoGlobeOutline,
  IoHelpCircleOutline,
  IoLayersOutline,
  IoLinkOutline,
  IoPeopleOutline,
  IoPlayCircleOutline,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { isLiveSection } from '../../liveSections';
import type { Theme } from '../../types';
import { ArtImage } from '../ArtImage';
import shared from '../study/shared.module.css';
import type { ThemeLinks } from './Themes';
import styles from './ThemeOverviewTab.module.css';

type QuickLink = { key: string; icon: ReactNode; title: string; detail: string; href: string | null };

export function ThemeOverviewTab({ theme, links }: { theme: Theme; links: ThemeLinks }) {
  const { overview, evidence, keyScenes, title } = theme;
  const ideas = overview.bigIdeas;

  const quickLinks: QuickLink[] = [];
  if (evidence.characters.length > 0) {
    quickLinks.push({
      key: 'characters',
      icon: <IoPeopleOutline aria-hidden />,
      title: 'Key Characters',
      detail: evidence.characters.map((c) => c.name).join(', '),
      href: links.character(evidence.characters[0].characterKey),
    });
  }
  if (evidence.relatedThemes.length > 0) {
    quickLinks.push({
      key: 'themes',
      icon: <IoLayersOutline aria-hidden />,
      title: 'Related Themes',
      detail: evidence.relatedThemes
        .slice(0, 3)
        .map((t) => t.title)
        .join(', '),
      href: links.theme(evidence.relatedThemes[0].themeKey),
    });
  }
  if (evidence.context) {
    quickLinks.push({
      key: 'context',
      icon: <IoGlobeOutline aria-hidden />,
      title: 'Context',
      detail: 'Beliefs of the time',
      href: isLiveSection('context') ? links.section('context') : null,
    });
  }
  if (keyScenes.length > 0) {
    quickLinks.push({
      key: 'scenes',
      icon: <IoPlayCircleOutline aria-hidden />,
      title: 'Key Scenes',
      detail: keyScenes.map((s) => s.label).join(', '),
      href: links.scene(keyScenes[0].sceneKey),
    });
  }

  return (
    <div className={styles.stack}>
      <div className={styles.grid}>
        <section className={`${shared.card} ${styles.what}`} aria-labelledby="theme-what-heading">
          <h2 id="theme-what-heading" className={shared.title}>
            <IoBookOutline aria-hidden />
            What Is {title}?
          </h2>
          <p className={shared.body}>{overview.whatIs}</p>
          <div className={styles.whatArt}>
            <ArtImage src={overview.imageUrl} />
          </div>
        </section>

        {ideas.length > 0 ? (
          <section className={shared.card} aria-labelledby="theme-ideas-heading">
            <h2 id="theme-ideas-heading" className={shared.title}>
              <IoLayersOutline aria-hidden />
              {ideas.length === 3 ? 'Three' : ideas.length} Big Ideas: The Journey of {title}
            </h2>
            <ol className={styles.ideas}>
              {ideas.map((idea, i) => (
                <li key={idea.title} className={styles.idea}>
                  <p className={styles.ideaTitle}>
                    <span className={styles.ideaNumber}>{i + 1}</span>
                    {idea.title}
                  </p>
                  <p className={styles.ideaText}>{idea.text}</p>
                  <div className={styles.ideaArt}>
                    <ArtImage src={idea.imageUrl} />
                  </div>
                  {i < ideas.length - 1 ? <IoArrowForward aria-hidden className={styles.ideaArrow} /> : null}
                </li>
              ))}
            </ol>
            {overview.bigQuestion ? (
              <div className={styles.question}>
                <p className={styles.questionLabel}>
                  <IoHelpCircleOutline aria-hidden />
                  The Big Question
                </p>
                <p className={styles.questionText}>{overview.bigQuestion}</p>
              </div>
            ) : null}
          </section>
        ) : null}
      </div>

      {quickLinks.length > 0 ? (
        <section className={`${shared.card} ${styles.links}`} aria-labelledby="theme-links-heading">
          <div className={styles.linksLead}>
            <h2 id="theme-links-heading" className={shared.title}>
              <IoLinkOutline aria-hidden />
              Quick Links
            </h2>
            <p className={shared.lead}>Explore related areas to build a stronger understanding.</p>
          </div>
          <ul className={styles.linkList}>
            {quickLinks.map((item) => {
              const inner = (
                <>
                  <span className={styles.linkIcon}>{item.icon}</span>
                  <span className={styles.linkText}>
                    <span className={styles.linkTitle}>{item.title}</span>
                    <span className={styles.linkDetail}>({item.detail})</span>
                  </span>
                  {item.href ? null : <span className={styles.soon}>Soon</span>}
                </>
              );
              return (
                <li key={item.key}>
                  {item.href ? (
                    <Link to={item.href} className={styles.link}>
                      {inner}
                    </Link>
                  ) : (
                    <span className={`${styles.link} ${styles.linkOff}`}>{inner}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

    </div>
  );
}
