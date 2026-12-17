import type { ReactNode } from 'react';
import {
  IoArrowBack,
  IoArrowForward,
  IoBookOutline,
  IoBulbOutline,
  IoChevronBack,
  IoChevronForward,
  IoListOutline,
  IoLocationOutline,
  IoSchoolOutline,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { cx } from '../../../../ui/cx';
import type { FullTextLine, FullTextSceneResponse } from '../../types';
import { groupLines, TEXT_SIZES, type ReaderMode } from './reader';
import styles from './SceneReader.module.css';

const MODES: { key: ReaderMode; label: string; icon: ReactNode }[] = [
  { key: 'read', label: 'Read', icon: <IoBookOutline aria-hidden /> },
  { key: 'understand', label: 'Understand', icon: <IoBulbOutline aria-hidden /> },
  { key: 'analyse', label: 'Analyse', icon: <IoSchoolOutline aria-hidden /> },
];

type Props = {
  data: FullTextSceneResponse;
  partLabel: string;
  mode: ReaderMode;
  onModeChange: (mode: ReaderMode) => void;
  sizeIndex: number;
  onSizeChange: (index: number) => void;
  selectedNoteId: string | null;
  onSelectNote: (noteId: string) => void;
  prevHref: string | null;
  nextHref: string | null;
  onNext: () => void;
  onOpenContents: () => void;
  loading: boolean;
};

export function SceneReader({
  data,
  partLabel,
  mode,
  onModeChange,
  sizeIndex,
  onSizeChange,
  selectedNoteId,
  onSelectNote,
  prevHref,
  nextHref,
  onNext,
  onOpenContents,
  loading,
}: Props) {
  const { scene, index, total } = data;
  const notesOn = mode !== 'read';
  // A novel with no books or parts has one made-up "Part 1"; it is left out of the heading.
  const heading = partLabel ? `${partLabel}, ${scene.label}` : scene.label;

  const notesById = new Map(scene.notes.map((n) => [n.id, n]));

  function renderLine(line: FullTextLine) {
    if (!notesOn || !line.noteId) return <span className={styles.lineText}>{line.text}</span>;
    const selected = line.noteId === selectedNoteId;
    const note = notesById.get(line.noteId);
    // Each mode shows its own note under the line, so switching tabs changes the page (#1134).
    const gloss = note ? (mode === 'analyse' ? note.analysis || note.whyItMatters : note.simpleEnglish || note.meaning) : '';
    return (
      <>
        <button
          type="button"
          className={cx(styles.noted, mode === 'analyse' && styles.notedAnalyse, selected && styles.notedSelected)}
          aria-pressed={selected}
          onClick={() => onSelectNote(line.noteId as string)}
        >
          {line.text}
        </button>
        {gloss ? (
          <span className={cx(styles.gloss, mode === 'analyse' && styles.glossAnalyse)}>
            <strong>{mode === 'analyse' ? 'Analyse:' : 'In simple English:'}</strong> {gloss}
          </span>
        ) : null}
      </>
    );
  }

  return (
    <article className={styles.reader} aria-busy={loading || undefined} aria-labelledby="scene-heading">
      <div className={styles.top}>
        <button type="button" className={styles.contentsBtn} onClick={onOpenContents}>
          <IoListOutline aria-hidden />
          Contents
        </button>
        <div className={styles.titleRow}>
          <h2 id="scene-heading" className={styles.title}>
            <span>{heading}</span>
            <span>{scene.title}</span>
          </h2>
          <div className={styles.pager}>
            {prevHref ? (
              <Link className={styles.pagerBtn} to={prevHref} aria-label="Previous scene">
                <IoChevronBack aria-hidden />
              </Link>
            ) : (
              <span className={cx(styles.pagerBtn, styles.pagerBtnOff)} aria-hidden>
                <IoChevronBack />
              </span>
            )}
            <span className={styles.pagerText}>
              <span className={styles.pagerLong}>Scene {index} of {total}</span>
              <span className={styles.pagerShort} aria-hidden>
                {index}/{total}
              </span>
            </span>
            {nextHref ? (
              <Link className={styles.pagerBtn} to={nextHref} aria-label="Next scene" onClick={onNext}>
                <IoChevronForward aria-hidden />
              </Link>
            ) : (
              <span className={cx(styles.pagerBtn, styles.pagerBtnOff)} aria-hidden>
                <IoChevronForward />
              </span>
            )}
          </div>
        </div>
        {scene.location ? (
          <p className={styles.location}>
            <IoLocationOutline aria-hidden />
            {scene.location}
          </p>
        ) : null}

        <div className={styles.toolbar}>
          <div className={styles.modes} role="group" aria-label="Reading mode">
            {MODES.map((m) => (
              <button
                key={m.key}
                type="button"
                className={cx(styles.mode, mode === m.key && styles.modeActive)}
                aria-pressed={mode === m.key}
                onClick={() => onModeChange(m.key)}
              >
                {m.icon}
                {m.label}
              </button>
            ))}
          </div>
          <div className={styles.sizes} role="group" aria-label="Text size">
            <button
              type="button"
              className={styles.size}
              onClick={() => onSizeChange(sizeIndex - 1)}
              disabled={sizeIndex <= 0}
              aria-label="Smaller text"
            >
              A<sup>−</sup>
            </button>
            <button
              type="button"
              className={styles.size}
              onClick={() => onSizeChange(sizeIndex + 1)}
              disabled={sizeIndex >= TEXT_SIZES.length - 1}
              aria-label="Larger text"
            >
              A<sup>+</sup>
            </button>
          </div>
        </div>
      </div>

      <div className={cx(styles.text, styles[TEXT_SIZES[sizeIndex]])}>
        {groupLines(scene.lines).map((block) => {
          if (block.kind === 'direction') {
            return (
              <p key={block.line.id} className={styles.direction}>
                {renderLine(block.line)}
              </p>
            );
          }
          if (block.kind === 'paragraph') {
            return (
              <p key={block.line.id} className={styles.paragraph}>
                {renderLine(block.line)}
              </p>
            );
          }
          return (
            <div key={block.lines[0].id} className={styles.speech}>
              {block.speaker ? <p className={styles.speaker}>{block.speaker}</p> : null}
              {block.lines.map((line) => (
                <p key={line.id} className={styles.line}>
                  {renderLine(line)}
                </p>
              ))}
            </div>
          );
        })}
      </div>

      <div className={styles.footer}>
        {prevHref ? (
          <Link className={styles.prev} to={prevHref}>
            <IoArrowBack aria-hidden />
            <span>
              Previous{' '}
              <span className={styles.wideOnly}>Scene</span>
            </span>
          </Link>
        ) : (
          <button type="button" className={styles.prev} disabled>
            <IoArrowBack aria-hidden />
            <span>
              Previous{' '}
              <span className={styles.wideOnly}>Scene</span>
            </span>
          </button>
        )}
        {nextHref ? (
          <Link className={styles.next} to={nextHref} onClick={onNext}>
            Next Scene
            <IoArrowForward aria-hidden />
          </Link>
        ) : (
          <button type="button" className={styles.next} onClick={onNext}>
            Finish
            <IoArrowForward aria-hidden />
          </button>
        )}
      </div>
    </article>
  );
}
