import { useEffect, useState } from 'react';
import { IoCheckmarkCircle, IoChevronDown, IoChevronForward, IoEllipseOutline, IoLibraryOutline, IoRadioButtonOn } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { cx } from '../../../../ui/cx';
import type { FullTextPart } from '../../types';
import styles from './SceneContents.module.css';

type Props = {
  parts: FullTextPart[];
  currentKey: string | null;
  readSceneKeys: string[];
  /** Builds the link for a scene (keeps the article route, swaps `?scene=`). */
  hrefFor: (sceneKey: string) => string;
  onNavigate?: () => void;
  /** Card chrome for the desktop column; the drawer renders it bare. */
  variant?: 'card' | 'plain';
};

export function SceneContents({ parts, currentKey, readSceneKeys, hrefFor, onNavigate, variant = 'card' }: Props) {
  const currentPart = parts.find((p) => p.scenes.some((s) => s.key === currentKey))?.key ?? parts[0]?.key;
  const [open, setOpen] = useState<Set<string>>(() => new Set(currentPart ? [currentPart] : []));

  // Moving into another act (Next Scene across a boundary) opens it so the current row stays in view.
  useEffect(() => {
    if (!currentPart) return;
    setOpen((prev) => (prev.has(currentPart) ? prev : new Set(prev).add(currentPart)));
  }, [currentPart]);

  function toggle(key: string) {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const read = new Set(readSceneKeys);

  return (
    <nav className={cx(styles.contents, variant === 'card' && styles.card)} aria-label="Contents">
      <h2 className={styles.heading}>
        <IoLibraryOutline aria-hidden className={styles.headingIcon} />
        Contents
      </h2>
      <ul className={styles.parts}>
        {parts.map((part) => {
          const expanded = open.has(part.key);
          const done = part.scenes.filter((s) => read.has(s.key)).length;
          const listId = `contents-${part.key}`;
          return (
            <li key={part.key} className={styles.part}>
              <button
                type="button"
                className={styles.partToggle}
                aria-expanded={expanded}
                aria-controls={listId}
                onClick={() => toggle(part.key)}
              >
                {expanded ? <IoChevronDown aria-hidden /> : <IoChevronForward aria-hidden />}
                <span className={styles.partLabel}>{part.label}</span>
                <span className={styles.partCount}>
                  {done}/{part.scenes.length}
                </span>
              </button>
              {expanded ? (
                <ul id={listId} className={styles.scenes}>
                  {part.scenes.map((scene) => {
                    const current = scene.key === currentKey;
                    const isRead = read.has(scene.key);
                    return (
                      <li key={scene.key}>
                        <Link
                          to={hrefFor(scene.key)}
                          className={cx(styles.scene, current && styles.sceneCurrent)}
                          aria-current={current ? 'page' : undefined}
                          onClick={onNavigate}
                        >
                          <span className={cx(styles.marker, current && styles.markerCurrent, isRead && styles.markerRead)} aria-hidden>
                            {current ? <IoRadioButtonOn /> : isRead ? <IoCheckmarkCircle /> : <IoEllipseOutline />}
                          </span>
                          <span className={styles.sceneText}>
                            <span className={styles.sceneLabel}>{scene.label}</span>
                            <span className={styles.sceneTitle}>{scene.title}</span>
                          </span>
                          {isRead && !current ? <span className={styles.srOnly}>(read)</span> : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
