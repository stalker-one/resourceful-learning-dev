import type { ReactNode } from 'react';
import { IoArrowBackOutline } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { cx } from '../cx';
import styles from './ToolBanner.module.css';

export type ToolBannerProps = {
  /** Where the back link goes, and what it says. Omit the link to leave the row out. */
  backTo?: string;
  backLabel?: string;
  /** Small kicker above the title — "Your learning toolkit". */
  eyebrow?: ReactNode;
  /** The plain part of the tool's name — "Revision", "My", "Test Me in". */
  title: ReactNode;
  /** The part that takes the brand colour, stacked under the title — "Roulette", "Worksheets", "5". */
  accent?: ReactNode;
  /** One line about the tool. Sits under the title on the artwork. */
  subtitle?: ReactNode;
  /** The middle slot: a step bar, a wheel, a row of facts. */
  middle?: ReactNode;
  /**
   * Give the middle slot a panel to sit on.
   *
   * A step bar is a row of small grey words joined by thin rules; over artwork it disappears. A
   * page whose middle reads like that asks for this.
   */
  middleCard?: boolean;
  /** Decoration, to the left of the action. Give it a `src`, not a node, so it cannot take focus. */
  art?: string;
  /**
   * The tool's own artwork. Laid in at its own height so the picture is not cropped.
   * The title and subtitle sit on top of it.
   */
  image?: string;
  /**
   * Skip the left-to-right copy wash when the artwork already leaves a clear panel for type
   * (e.g. the new Revision Roulette banner — #469).
   */
  clearCopy?: boolean;
  /** What the visitor came to do. */
  action?: ReactNode;
  /** Reasons to use the tool, a row of facts — under the banner with the description. */
  footer?: ReactNode;
  className?: string;
};

/**
 * The band a tool page opens with.
 *
 * Four tools had four different headers for the same job. This is the one shape: the way back,
 * a short stacked name and a line of copy on the artwork, and the thing you came to do. The art
 * is decorative — it takes an empty `alt`, because the heading beside it already says what the
 * page is.
 */
export function ToolBanner({
  backTo,
  backLabel = 'Back to Tools & Games',
  eyebrow,
  title,
  accent,
  subtitle,
  middle,
  middleCard = false,
  art,
  image,
  clearCopy = false,
  action,
  footer,
  className,
}: ToolBannerProps) {
  return (
    <div className={cx(styles.band, className)}>
      <header className={cx(styles.banner, image && styles.pictured, image && clearCopy && styles.clearCopy)}>
        {image && <img className={styles.hero} src={image} alt="" aria-hidden />}
        <div className={styles.inner}>
          {backTo && (
            <Link to={backTo} className={styles.back}>
              <IoArrowBackOutline aria-hidden />
              {backLabel}
            </Link>
          )}

          <div className={styles.row}>
            <div className={styles.heading}>
              <div className={styles.copy}>
                {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
                <h1 className={cx(styles.title, accent && styles.titleStack)}>
                  <span>{title}</span>
                  {accent && (
                    <>
                      {' '}
                      <span className={styles.accent}>{accent}</span>
                    </>
                  )}
                </h1>
                {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
              </div>
            </div>

            {middle && (
              <div className={cx(styles.middle, middleCard && styles.middleCard)}>{middle}</div>
            )}

            {(art || action) && (
              <div className={styles.end}>
                {art && <img className={styles.art} src={art} alt="" aria-hidden />}
                {action}
              </div>
            )}
          </div>
        </div>
      </header>

      {footer && (
        <div className={styles.about}>
          <div className={styles.footer}>{footer}</div>
        </div>
      )}
    </div>
  );
}
