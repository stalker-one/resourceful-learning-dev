import type { ReactNode } from 'react';
import {
  IoBookOutline,
  IoBulbOutline,
  IoBusinessOutline,
  IoChatbubbleEllipsesOutline,
  IoChevronForward,
  IoClose,
  IoGitNetworkOutline,
  IoLinkOutline,
  IoLocateOutline,
  IoPersonOutline,
  IoSchoolOutline,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { isLiveSection } from '../../liveSections';
import type { FullTextNote, FullTextRelatedKind } from '../../types';
import type { ReaderMode } from './reader';
import styles from './NotePanel.module.css';
import { useTextWords } from '../../content/wording';

const RELATED_ICON: Record<FullTextRelatedKind, ReactNode> = {
  theme: <IoGitNetworkOutline aria-hidden />,
  context: <IoBusinessOutline aria-hidden />,
  quotation: <span className={styles.quoteGlyph} aria-hidden>“</span>,
  character: <IoPersonOutline aria-hidden />,
};

const HEAD: Record<ReaderMode, { title: string; lead: string; icon: ReactNode }> = {
  read: {
    title: 'Read',
    lead: 'Read the scene straight through, without notes.',
    icon: <IoBookOutline aria-hidden />,
  },
  understand: {
    title: 'Understand',
    lead: 'Get clear explanations of key language and ideas.',
    icon: <IoBulbOutline aria-hidden />,
  },
  analyse: {
    title: 'Analyse',
    lead: 'See how language and structure create meaning.',
    icon: <IoSchoolOutline aria-hidden />,
  },
};

type Props = {
  mode: ReaderMode;
  note: FullTextNote | null;
  noteCount: number;
  articleSlug: string;
  onModeChange: (mode: ReaderMode) => void;
  /** Set inside the phone bottom sheet. */
  onClose?: () => void;
  titleId?: string;
};

function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <span className={styles.rowIcon} aria-hidden>
        {icon}
      </span>
      <div>
        <p className={styles.rowLabel}>{label}</p>
        <p className={styles.rowText}>{children}</p>
      </div>
    </div>
  );
}

export function NotePanel({ mode, note, noteCount, articleSlug, onModeChange, onClose, titleId }: Props) {
  const words = useTextWords();
  const head = HEAD[mode];

  return (
    <section className={styles.panel} aria-labelledby={titleId}>
      <header className={styles.head}>
        <span className={styles.headIcon}>{head.icon}</span>
        <div className={styles.headCopy}>
          <h2 id={titleId} className={styles.title}>
            {head.title}
          </h2>
          <p className={styles.lead}>
            {mode === 'read' ? `Read the ${words.scene} straight through, without notes.` : head.lead}
          </p>
        </div>
        {onClose ? (
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close notes">
            <IoClose aria-hidden />
          </button>
        ) : null}
      </header>

      {mode === 'read' ? (
        <div className={styles.hint}>
          <p>
            {noteCount > 0
              ? `${noteCount} ${noteCount === 1 ? `line in this ${words.scene} has` : `lines in this ${words.scene} have`} notes.`
              : `This ${words.scene} has no notes yet.`}
          </p>
          {noteCount > 0 ? (
            <button type="button" className={styles.hintBtn} onClick={() => onModeChange('understand')}>
              Show notes
            </button>
          ) : null}
        </div>
      ) : note ? (
        <>
          <blockquote className={styles.quote}>“{note.quote}”</blockquote>
          {mode === 'understand' ? (
            <>
              <Row icon={<IoBookOutline />} label="Meaning">
                {note.meaning}
              </Row>
              <Row icon={<IoChatbubbleEllipsesOutline />} label="In simple English">
                {note.simpleEnglish}
              </Row>
              <Row icon={<IoLocateOutline />} label="Why it matters">
                {note.whyItMatters}
              </Row>
            </>
          ) : (
            <>
              <Row icon={<IoSchoolOutline />} label="Analysis">
                {note.analysis || 'Analysis for this line is on its way.'}
              </Row>
              <Row icon={<IoLocateOutline />} label="Why it matters">
                {note.whyItMatters}
              </Row>
            </>
          )}

          {note.related.length > 0 ? (
            <div className={styles.related}>
              <p className={styles.relatedHead}>
                <IoLinkOutline aria-hidden />
                Related links
              </p>
              <ul className={styles.relatedList}>
                {note.related.map((link) => (
                  <li key={`${link.kind}-${link.label}`}>
                    {isLiveSection(link.sectionKey) ? (
                      <Link
                        className={styles.relatedLink}
                        data-kind={link.kind}
                        to={`/english-hub/${articleSlug}/${link.sectionKey}`}
                      >
                        <span className={styles.relatedIcon}>{RELATED_ICON[link.kind]}</span>
                        <span className={styles.relatedLabel}>{link.label}</span>
                        <IoChevronForward aria-hidden className={styles.relatedChevron} />
                      </Link>
                    ) : (
                      // Pages not built yet would bounce to Overview; show the link as coming instead.
                      <span className={`${styles.relatedLink} ${styles.relatedSoon}`} data-kind={link.kind}>
                        <span className={styles.relatedIcon}>{RELATED_ICON[link.kind]}</span>
                        <span className={styles.relatedLabel}>{link.label}</span>
                        <span className={styles.soon}>Soon</span>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : (
        <p className={styles.hint}>
          {noteCount > 0 ? 'Tap a highlighted line to see its note.' : `This ${words.scene} has no notes yet.`}
        </p>
      )}
    </section>
  );
}
