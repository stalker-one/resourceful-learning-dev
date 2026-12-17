import { useEffect, useRef, useState } from 'react';
import { IoArrowForward, IoCheckmarkCircle, IoInformationCircleOutline, IoSearchOutline } from 'react-icons/io5';
import { SkeletonText } from '../../../ui';
import { cx } from '../../../ui/cx';
import { getSpec, searchSpecs } from '../api';
import { BOARDS, POPULAR, QUALIFICATIONS, type BoardChoice, type SubjectChoice } from '../choices';
import { gradesOf, tierName } from '../labels';
import type { Board, BoardOption, Qualification, SpecDetail, SpecSummary, TierCode } from '../types';
import styles from './TargetGrade.module.css';

export interface Course {
  board: Board;
  qualification: Qualification;
  year: number;
}

interface Props {
  boards: BoardOption[];
  course: Course;
  onCourse: (course: Course) => void;
  onOpen: (detail: SpecDetail, tier: TierCode) => void;
}

/** A board's name set in type: the boards' own logos are theirs, so the page writes the names. */
export function BoardMark({ board }: { board: BoardChoice['key'] }) {
  if (board === 'edexcel')
    return (
      <span className={cx(styles.mark, styles['mark-edexcel'])} aria-label="Pearson Edexcel">
        <i aria-hidden>P</i>
        <span aria-hidden>Edexcel</span>
      </span>
    );
  const name = BOARDS.find((b) => b.key === board)?.name ?? board;
  return <span className={cx(styles.mark, styles[`mark-${board}`])}>{name}</span>;
}

/** The boards write the low grade first in a tier's range: "Grades 1 – 5". */
function tierRange(grades: string[]): string {
  if (!grades.length) return '';
  const low = grades[grades.length - 1];
  const high = grades[0];
  return low === high ? `Grade ${high}` : `Grades ${low} – ${high}`;
}

/** Step 1: qualification, exam board, subject and tier, then on to the calculator. */
export function CoursePicker({ boards, course, onCourse, onOpen }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SpecSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<SpecDetail | null>(null);
  const [loadingSpec, setLoadingSpec] = useState('');
  const [tier, setTier] = useState<TierCode>(null);
  const searchSeq = useRef(0);
  const fromTile = useRef(false);

  const board = boards.find((b) => b.key === course.board);
  const qualification = board?.qualifications.find((q) => q.key === course.qualification);
  const qualificationName = QUALIFICATIONS.find((q) => q.key === course.qualification)?.name ?? qualification?.name ?? '';

  const offers = (b: Board, q: Qualification) => boards.find((x) => x.key === b)?.qualifications.some((x) => x.key === q) ?? false;

  const choose = (next: Partial<Course>) => {
    const q = next.qualification ?? course.qualification;
    let b = next.board ?? course.board;
    if (!offers(b, q)) b = boards.find((x) => x.qualifications.some((y) => y.key === q))?.key ?? b;
    const years = boards.find((x) => x.key === b)?.qualifications.find((x) => x.key === q)?.years ?? [];
    setPicked(null);
    setResults(null);
    setQuery('');
    onCourse({ board: b, qualification: q, year: years[0] ?? course.year });
  };

  // Typing searches; an empty box shows the popular subjects instead of a list.
  useEffect(() => {
    const text = query.trim();
    // A popular subject searches its own words (below); its name in the box is only a label.
    if (fromTile.current) {
      fromTile.current = false;
      return undefined;
    }
    if (!text) {
      setResults(null);
      setFailed(false);
      return undefined;
    }
    const seq = ++searchSeq.current;
    const timer = window.setTimeout(() => {
      setFailed(false);
      searchSpecs(course.board, course.qualification, course.year, text)
        .then((specs) => seq === searchSeq.current && setResults(specs))
        .catch(() => seq === searchSeq.current && setFailed(true));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [course.board, course.qualification, course.year, query]);

  const pick = (code: string) => {
    setLoadingSpec(code);
    getSpec(course.board, course.qualification, course.year, code)
      .then((found) => {
        setPicked(found);
        const tiers = [...new Set(found.spec.tiers.map((t) => t.tier))];
        setTier(tiers.includes('H') ? 'H' : tiers[0]);
      })
      .catch(() => setFailed(true))
      .finally(() => setLoadingSpec(''));
  };

  // A popular subject: the first of its search words that finds a course; one course opens at once.
  const popular = async (subject: SubjectChoice) => {
    const seq = ++searchSeq.current;
    fromTile.current = true;
    setQuery(subject.name);
    setPicked(null);
    setResults(null);
    try {
      for (const words of subject.search) {
        const specs = await searchSpecs(course.board, course.qualification, course.year, words);
        if (seq !== searchSeq.current) return;
        if (specs.length || words === subject.search[subject.search.length - 1]) {
          setResults(specs);
          if (specs.length === 1) pick(specs[0].code);
          return;
        }
      }
    } catch {
      if (seq === searchSeq.current) setFailed(true);
    }
  };

  const tierCodes = picked ? [...new Set(picked.spec.tiers.map((t) => t.tier))] : [];
  const summary = picked
    ? [`${qualificationName} ${picked.spec.title}`, board?.name, tier ? tierName(tier) : null].filter(Boolean).join(' · ')
    : '';

  return (
    <>
      <section className={cx(styles.panel, styles.picker)} aria-label="Choose your course">
        <div className={styles.row}>
          <div className={styles.rowHead}>
            <span className={styles.rowNum}>1</span>
            <h2 id="tg-q">Select your qualification</h2>
            <p>What are you studying?</p>
          </div>
          <div className={styles.cards} role="group" aria-labelledby="tg-q">
            {QUALIFICATIONS.map((q) => {
              const on = q.key === course.qualification;
              const available = !q.soon && boards.some((b) => b.qualifications.some((x) => x.key === q.key));
              const Icon = q.icon;
              return (
                <button
                  key={q.key}
                  type="button"
                  className={cx(styles.card, on && styles.cardOn)}
                  aria-pressed={on}
                  disabled={!available}
                  onClick={() => choose({ qualification: q.key as Qualification })}
                >
                  <Icon className={styles.cardIcon} aria-hidden />
                  <span className={styles.cardText}>
                    <strong>{q.name}</strong>
                    <span>{q.note}</span>
                  </span>
                  {on ? <IoCheckmarkCircle className={styles.tick} aria-hidden /> : null}
                  {!available ? <span className={styles.soon}>Coming soon</span> : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className={styles.row}>
          <div className={styles.rowHead}>
            <span className={styles.rowNum}>2</span>
            <h2 id="tg-b">Choose your exam board</h2>
            <p>Who sets your exams?</p>
          </div>
          <div className={styles.subject}>
            <div className={cx(styles.cards, styles.boardCards)} role="group" aria-labelledby="tg-b">
              {BOARDS.map((b) => {
                const on = b.key === course.board;
                const available = !b.soon && offers(b.key as Board, course.qualification);
                return (
                  <button
                    key={b.key}
                    type="button"
                    className={cx(styles.card, styles.boardCard, on && styles.cardOn)}
                    aria-pressed={on}
                    aria-label={b.name}
                    disabled={!available}
                    onClick={() => choose({ board: b.key as Board })}
                  >
                    <BoardMark board={b.key} />
                    {on ? <IoCheckmarkCircle className={styles.tick} aria-hidden /> : null}
                    {!available ? <span className={styles.soon}>Coming soon</span> : null}
                  </button>
                );
              })}
            </div>
            <p className={styles.unsure}>
              <IoInformationCircleOutline aria-hidden />
              Not sure of your exam board? It is on your exam timetable, next to each course code, or ask your teacher.
            </p>
          </div>
        </div>

        <div className={styles.row}>
          <div className={styles.rowHead}>
            <span className={styles.rowNum}>3</span>
            <h2 id="tg-s">Select your subject</h2>
            <p>Find your subject or course code.</p>
          </div>
          <div className={styles.subject}>
            <div className={styles.search}>
              <IoSearchOutline aria-hidden />
              <label htmlFor="tg-search" className={styles.srOnly}>
                Course code or name
              </label>
              <input
                id="tg-search"
                className={styles.searchInput}
                type="search"
                placeholder={`Search your subject or course code${course.board === 'aqa' ? ' (e.g. 8300)' : course.board === 'ocr' ? ' (e.g. J560)' : ' (e.g. 1MA1)'}`}
                value={query}
                onChange={(e) => {
                  setPicked(null);
                  setQuery(e.target.value);
                }}
              />
            </div>

            {failed ? (
              <p className={styles.formError} role="alert">
                We could not load the courses. Check your connection and try again.
              </p>
            ) : null}

            {!query.trim() ? (
              <>
                <p className={styles.popularLabel}>Popular subjects</p>
                <div className={styles.tiles}>
                  {POPULAR[course.qualification].map((subject) => {
                    const Icon = subject.icon;
                    return (
                      <button key={subject.name} type="button" className={cx(styles.tile, styles[`tone-${subject.tone}`])} onClick={() => void popular(subject)}>
                        <Icon aria-hidden />
                        {subject.name}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : results === null ? (
              failed ? null : <SkeletonText lines={2} />
            ) : results.length === 0 ? (
              <p className={styles.formNote} role="status">
                No {board?.name} {qualificationName} course matches “{query}”. Try the code on your exam timetable.
              </p>
            ) : (
              <ul className={styles.courses} aria-label="Courses">
                {results.map((spec) => {
                  const on = picked?.spec.code === spec.code;
                  return (
                    <li key={spec.code}>
                      <button type="button" className={cx(styles.course, on && styles.cardOn)} aria-pressed={on} onClick={() => pick(spec.code)}>
                        <span className={styles.courseCode}>{spec.code}</span>
                        <span className={styles.courseText}>
                          <strong>{spec.title}</strong>
                          <span>
                            {loadingSpec === spec.code
                              ? 'Opening…'
                              : `${spec.tiers.some((t) => t) ? spec.tiers.map(tierName).join(' and ') : 'One tier'}${spec.options > 1 ? ` · ${spec.options} entry options` : ''}`}
                          </span>
                        </span>
                        {on ? <IoCheckmarkCircle className={styles.tick} aria-hidden /> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {picked && tierCodes.length > 1 ? (
          <div className={styles.row}>
            <div className={styles.rowHead}>
              <span className={styles.rowNum}>4</span>
              <h2 id="tg-t">Choose your tier</h2>
              <p>Which tier are you taking?</p>
            </div>
            <div className={styles.tiers} role="radiogroup" aria-labelledby="tg-t">
              {tierCodes.map((code) => {
                const own = picked.spec.tiers.find((t) => t.tier === code);
                const on = code === tier;
                return (
                  <button
                    key={code ?? 'none'}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={cx(styles.card, styles.tierCard, on && styles.cardOn)}
                    onClick={() => setTier(code)}
                  >
                    <span className={styles.radio} aria-hidden />
                    <span className={styles.cardText}>
                      <strong>{tierName(code)}</strong>
                      <span>({own ? tierRange(gradesOf(picked.spec.grades, own.options?.[0]?.boundaries ?? own.boundaries)) : ''})</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>

      <section className={cx(styles.panel, styles.courseBar)} aria-live="polite" aria-label="Your course">
        <span className={cx(styles.courseBarIcon, !picked && styles.courseBarIconOff)}>
          <IoCheckmarkCircle aria-hidden />
        </span>
        <p className={styles.courseBarLabel}>Your course</p>
        <div className={styles.courseBarText}>
          <strong>{picked ? summary : 'Choose a subject to continue'}</strong>
          <span>{picked ? `Specification: ${picked.spec.code}${tier ?? ''} · June ${picked.year} grade boundaries` : `${board?.name ?? ''} ${qualificationName}`}</span>
        </div>
        <button type="button" className={styles.primary} disabled={!picked} onClick={() => picked && onOpen(picked, tier)}>
          Continue to calculator
          <IoArrowForward aria-hidden />
        </button>
      </section>
    </>
  );
}
