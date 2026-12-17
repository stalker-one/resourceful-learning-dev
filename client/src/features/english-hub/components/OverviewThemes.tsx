import { Link } from 'react-router-dom';
import {
  IoEyeOutline,
  IoFlashOutline,
  IoMaleFemaleOutline,
  IoMoonOutline,
  IoRibbonOutline,
  IoSparklesOutline,
  IoWaterOutline,
} from 'react-icons/io5';
import { resolveAssetUrl } from '../../../utils/api';
import { isOverviewBandHref } from '../overviewBands';
import type { EnglishHubBlock } from '../types';
import styles from './OverviewThemes.module.css';

export type ThemeCard = {
  id: string;
  title: string;
  blurb?: string;
  imageUrl?: string;
  label?: string;
  href?: string;
};

type Props = {
  title: string;
  themes: ThemeCard[];
  bannerImageUrl?: string;
  bandTitle?: string;
  bandDescription?: string;
};

function themeIcon(title: string) {
  const key = title.toLowerCase();
  if (key.includes('guilt') || key.includes('conscience')) return IoWaterOutline;
  if (key.includes('supernatural') || key.includes('witch')) return IoMoonOutline;
  if (key.includes('appearance') || key.includes('reality')) return IoEyeOutline;
  if (key.includes('fate') || key.includes('free')) return IoSparklesOutline;
  if (key.includes('violence') || key.includes('disorder')) return IoFlashOutline;
  if (key.includes('masculin') || key.includes('gender')) return IoMaleFemaleOutline;
  return IoRibbonOutline;
}

function displayLabel(label: string) {
  return label.replace(/\s*→\s*$/, '').trim();
}

export function themeCardFromBlock(block: EnglishHubBlock): ThemeCard {
  const href = [block.primaryHref, block.secondaryHref].find(
    (value) => value && !isOverviewBandHref(value),
  ) || '';
  return {
    id: block.id,
    title: block.title,
    blurb: block.description,
    imageUrl: block.imageUrl,
    label: displayLabel(block.primaryLabel || 'View details'),
    href,
  };
}

export function OverviewThemes({ title, themes, bannerImageUrl, bandTitle, bandDescription }: Props) {
  const banner = resolveAssetUrl(bannerImageUrl || '');
  const heading = (bandTitle || '').trim() || 'Key themes';
  const lead =
    (bandDescription || '').trim() ||
    `Explore the central themes in ${title}. These ideas run through the play and are key to understanding the writer’s message and scoring highly in your exams.`;
  return (
    <section className={styles.wrap} aria-labelledby="overview-themes">
      <header className={banner ? styles.headWithArt : styles.head}>
        <div className={styles.headCopy}>
          <p className={styles.kicker}>01 | Overview</p>
          <h2 id="overview-themes">{heading}</h2>
          <p>{lead}</p>
        </div>
        {banner ? <img className={styles.headArt} src={banner} alt="" /> : null}
      </header>

      <ul className={styles.grid}>
        {themes.map((theme) => {
          const image = resolveAssetUrl(theme.imageUrl || '');
          const Icon = themeIcon(theme.title);
          const label = theme.label || 'View details';
          const href = theme.href || '';
          const inner = (
            <>
              <span>{label}</span>
              <span aria-hidden>→</span>
            </>
          );

          return (
            <li key={theme.id} className={styles.card}>
              {image ? (
                <img className={styles.art} src={image} alt="" />
              ) : (
                <div className={styles.artEmpty} aria-hidden />
              )}
              <div className={styles.copy}>
                <h3 className={styles.title}>
                  <Icon aria-hidden />
                  {theme.title}
                </h3>
                {theme.blurb ? <p className={styles.blurb}>{theme.blurb}</p> : null}
              </div>
              {href ? (
                href.startsWith('/') ? (
                  <Link className={styles.cta} to={href}>{inner}</Link>
                ) : (
                  <a className={styles.cta} href={href}>{inner}</a>
                )
              ) : (
                <span className={styles.ctaMuted}>{inner}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
