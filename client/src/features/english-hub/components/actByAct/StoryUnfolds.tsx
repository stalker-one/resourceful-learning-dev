import { forwardRef } from 'react';
import { IoBookOutline, IoCheckmark, IoChevronDown, IoChevronForward } from 'react-icons/io5';
import { cx } from '../../../../ui/cx';
import type { Act } from '../../types';
import { ArtImage } from '../ArtImage';
import { SceneDetail } from './SceneDetail';
import styles from './StoryUnfolds.module.css';

type Props = {
  act: Act;
  selectedIndex: number;
  visited: ReadonlySet<number>;
  onSelect: (index: number) => void;
  /** Detail beside the list (wide) or opened under the chosen scene (narrow). */
  detailBeside: boolean;
  fullTextHref: (sceneKey: string, mode?: 'analyse') => string;
};

export const StoryUnfolds = forwardRef<HTMLElement, Props>(function StoryUnfolds(
  { act, selectedIndex, visited, onSelect, detailBeside, fullTextHref },
  ref,
) {
  const scenes = act.scenes;
  const selected = scenes[selectedIndex];

  const detail = selected ? (
    <SceneDetail
      scene={selected}
      actLabel={act.label}
      fullTextHref={fullTextHref}
      onPrev={selectedIndex > 0 ? () => onSelect(selectedIndex - 1) : null}
      onNext={selectedIndex < scenes.length - 1 ? () => onSelect(selectedIndex + 1) : null}
    />
  ) : null;

  return (
    <section ref={ref} className={styles.section} aria-labelledby="story-heading" tabIndex={-1}>
      <header className={styles.head}>
        <div>
          <h2 id="story-heading" className={styles.heading}>
            <IoBookOutline aria-hidden />
            The Story Unfolds
          </h2>
          <p className={styles.lead}>Follow the key scenes in {act.label} and see how the story builds.</p>
        </div>
        <div className={styles.count}>
          <span>
            {act.label}: {scenes.length} Scenes
          </span>
          <span className={styles.dots} aria-hidden>
            {scenes.map((s, i) => (
              <span key={s.sceneKey} className={cx(styles.dot, i <= selectedIndex && styles.dotOn)} />
            ))}
          </span>
        </div>
      </header>

      <div className={detailBeside ? styles.columns : undefined}>
        <ol className={styles.list}>
          {scenes.map((scene, i) => {
            const isSelected = i === selectedIndex;
            const seen = visited.has(i) && !isSelected;
            return (
              <li key={scene.sceneKey} className={styles.item}>
                <span
                  className={cx(styles.marker, isSelected && styles.markerOn, seen && styles.markerSeen)}
                  aria-hidden
                >
                  {seen ? <IoCheckmark /> : null}
                </span>
                <button
                  type="button"
                  className={cx(styles.row, isSelected && styles.rowOn)}
                  aria-pressed={isSelected}
                  aria-expanded={detailBeside ? undefined : isSelected}
                  onClick={() => onSelect(i)}
                >
                  <span className={styles.thumb}>
                    <ArtImage src={scene.imageUrl} />
                  </span>
                  <span className={styles.rowText}>
                    <span className={styles.rowTitle}>
                      <strong>{scene.label}</strong> {scene.title}
                    </span>
                    <span className={styles.rowBlurb}>{scene.blurb}</span>
                  </span>
                  {detailBeside ? (
                    <IoChevronForward aria-hidden className={styles.chev} />
                  ) : (
                    <IoChevronDown aria-hidden className={cx(styles.chev, isSelected && styles.chevOpen)} />
                  )}
                </button>
                {!detailBeside && isSelected ? <div className={styles.inline}>{detail}</div> : null}
              </li>
            );
          })}
        </ol>
        {detailBeside ? <div className={styles.panel}>{detail}</div> : null}
      </div>
    </section>
  );
});
