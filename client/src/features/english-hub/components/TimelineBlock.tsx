import { Link } from 'react-router-dom';
import { IoArrowForward } from 'react-icons/io5';
import { resolveAssetUrl } from '../../../utils/api';
import { cx } from '../../../ui/cx';
import { isOverviewBandHref } from '../overviewBands';
import type { EnglishHubBlock } from '../types';
import styles from './TimelineBlock.module.css';

type Props = {
  block: EnglishHubBlock;
  isLast?: boolean;
};

function formatMarker(marker: string) {
  const n = Number.parseInt(marker, 10);
  if (Number.isInteger(n) && n >= 0) return String(n).padStart(2, '0');
  return marker || '•';
}

function displayLabel(label: string) {
  return label.replace(/\s*→\s*$/, '').trim();
}

function rowCta(block: EnglishHubBlock) {
  if (block.primaryLabel) {
    return {
      label: displayLabel(block.primaryLabel),
      href: isOverviewBandHref(block.primaryHref) ? '' : block.primaryHref,
    };
  }
  if (block.secondaryLabel) {
    return {
      label: displayLabel(block.secondaryLabel),
      href: isOverviewBandHref(block.secondaryHref) ? '' : block.secondaryHref,
    };
  }
  return null;
}

export function TimelineBlock({ block, isLast }: Props) {
  const image = resolveAssetUrl(block.imageUrl);
  const cta = rowCta(block);
  const ctaIsInternal = Boolean(cta?.href.startsWith('/'));

  const ctaInner = cta ? (
    <>
      <span>{cta.label}</span>
      <IoArrowForward aria-hidden />
    </>
  ) : null;

  return (
    <li className={cx(styles.row, isLast && styles.last)}>
      <span className={cx(styles.marker, styles[block.markerTone] || styles.violet)}>
        {formatMarker(block.marker)}
      </span>

      <div className={styles.copy}>
        {block.eyebrow ? <p className={styles.eyebrow}>{block.eyebrow}</p> : null}
        <h3 className={styles.title}>{block.title}</h3>
        {block.description ? <p className={styles.description}>{block.description}</p> : null}
      </div>

      <div className={styles.thumbWrap}>
        {image ? (
          <img src={image} alt="" className={styles.thumb} />
        ) : (
          <div className={styles.thumbEmpty} aria-hidden />
        )}
      </div>

      {cta ? (
        cta.href ? (
          ctaIsInternal ? (
            <Link className={styles.cta} to={cta.href}>{ctaInner}</Link>
          ) : (
            <a className={styles.cta} href={cta.href}>{ctaInner}</a>
          )
        ) : (
          <span className={styles.ctaMuted}>{ctaInner}</span>
        )
      ) : (
        <span className={styles.ctaSlot} aria-hidden />
      )}
    </li>
  );
}
