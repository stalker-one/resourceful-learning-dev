import { useState } from 'react';
import {
  IoBookOutline,
  IoBulbOutline,
  IoCheckmarkCircle,
  IoChevronDown,
  IoChevronForward,
  IoCreateOutline,
  IoDocumentTextOutline,
  IoFlashOutline,
  IoGitBranchOutline,
  IoLayersOutline,
  IoLocateOutline,
  IoPencil,
  IoPrintOutline,
  IoReaderOutline,
  IoScale,
  IoSearch,
  IoStar,
  IoStatsChart,
  IoTrophyOutline,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { cx } from '../../../../ui/cx';
import type { EssayPlan } from '../../types';
import shared from '../study/shared.module.css';
import styles from './Essays.module.css';
import { useTextWords } from '../../content/wording';

/* ---- 1. Understand the Question ---- */

export function UnderstandStep({ essay, extractHref }: { essay: EssayPlan; extractHref: string | null }) {
  const { understand } = essay;
  const recommended = understand.arguments.findIndex((a) => a.recommended);
  const [chosen, setChosen] = useState(recommended >= 0 ? recommended : 0);
  const icons = [<IoBookOutline key="a" />, <IoPencil key="b" />, <IoTrophyOutline key="c" />];

  return (
    <div className={styles.studyLayout}>
      <div className={styles.studyMain}>
        <section className={shared.card} aria-labelledby="eu-question">
          <h2 id="eu-question" className={shared.title}>
            <IoSearch aria-hidden />
            Understand the Question
          </h2>
          <p className={shared.lead}>Let’s break down the exam question so you know exactly what to do.</p>
          <div className={styles.questionBanner}>
            <span className={styles.board}>{essay.board}</span>
            <p className={styles.questionText}>“{essay.question}”</p>
            {extractHref ? (
              <Link to={extractHref} className={shared.button}>
                <IoDocumentTextOutline aria-hidden />
                View Extract
              </Link>
            ) : null}
          </div>
        </section>

        <section className={shared.card} aria-labelledby="eu-break">
          <h2 id="eu-break" className={shared.title}>
            <IoLocateOutline aria-hidden />
            Break It Down
          </h2>
          <ul className={styles.breakdown}>
            {understand.breakdown.map((b, i) => (
              <li key={b.label} className={styles.breakItem} data-tone={i}>
                <span className={styles.breakIcon} aria-hidden>
                  {icons[i % icons.length]}
                </span>
                <span>
                  <strong>{b.label}</strong>
                  <span className={styles.breakText}>{b.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className={shared.card} aria-labelledby="eu-argument">
          <h2 id="eu-argument" className={shared.title}>
            <IoScale aria-hidden />
            Choose Your Main Argument
          </h2>
          <p className={shared.lead}>Pick the strongest idea to guide your essay. All are valid, but some give you more to explore.</p>
          <div className={styles.arguments} role="radiogroup" aria-label="Main argument">
            {understand.arguments.map((a, i) => {
              const on = i === chosen;
              return (
                <button
                  key={a.level}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={cx(styles.argument, on && styles.argumentOn)}
                  onClick={() => setChosen(i)}
                >
                  <span className={styles.argumentHead}>
                    <span className={styles.radio} aria-hidden>
                      {on ? <IoCheckmarkCircle /> : null}
                    </span>
                    <strong>
                      {String.fromCharCode(65 + i)} &nbsp;{a.level}
                    </strong>
                    {a.recommended ? (
                      <span className={styles.recommended}>
                        <IoStar aria-hidden />
                        Recommended
                      </span>
                    ) : null}
                  </span>
                  <span className={styles.argumentText}>{a.text}</span>
                </button>
              );
            })}
          </div>
          {understand.arguments[chosen] && !understand.arguments[chosen].recommended && recommended >= 0 ? (
            <p className={styles.nudge}>
              A good start. Option {String.fromCharCode(65 + recommended)} gives you the most to analyse, which is where
              the top marks are.
            </p>
          ) : null}
        </section>
      </div>

      <aside className={styles.studyAside}>
        <section className={cx(shared.card, styles.takeaway)} aria-labelledby="eu-takeaway">
          <h2 id="eu-takeaway" className={styles.asideTitle}>
            <IoBulbOutline aria-hidden />
            Key Takeaway
          </h2>
          <p className={shared.body}>{understand.takeaway}</p>
        </section>
        <section className={shared.card} aria-labelledby="eu-tips">
          <h2 id="eu-tips" className={styles.asideTitle}>
            <IoLocateOutline aria-hidden />
            Top Tips
          </h2>
          <Ticks items={understand.tips} />
        </section>
        <section className={shared.card} aria-labelledby="eu-ao">
          <h2 id="eu-ao" className={styles.asideTitle}>
            <IoStatsChart aria-hidden />
            AO Focus ({essay.glance.examBoard.split(' ')[0]})
          </h2>
          <dl className={styles.aoList}>
            {understand.aoFocus.map((ao, i) => (
              <div key={ao.code} className={styles.ao} data-tone={i}>
                <dt>{ao.code}</dt>
                <dd>{ao.text}</dd>
              </div>
            ))}
          </dl>
        </section>
      </aside>
    </div>
  );
}

/* ---- 2. Build Your Argument ---- */

export function ArgumentStep({ essay }: { essay: EssayPlan }) {
  const words = useTextWords();
  return (
    <div className={styles.studyLayout}>
      <div className={styles.studyMain}>
        <section className={cx(shared.card, styles.thesisCard)} aria-labelledby="ea-thesis">
          <h2 id="ea-thesis" className={shared.title}>
            <IoLocateOutline aria-hidden />
            Your Argument (Thesis)
          </h2>
          <p className={styles.thesis}>{essay.thesis}</p>
        </section>

        <section className={shared.card} aria-labelledby="ea-route">
          <h2 id="ea-route" className={shared.title}>
            <IoGitBranchOutline aria-hidden />
            How Your Argument Builds
          </h2>
          <p className={shared.lead}>Three paragraphs, each one moving the argument forward through the {words.work}.</p>
          <ol className={styles.route}>
            {essay.paragraphs.map((p, i) => (
              <li key={p.key} className={styles.routeStep}>
                <span className={styles.routeNumber} aria-hidden>
                  P{i + 1}
                </span>
                <div className={styles.routeBody}>
                  <h3 className={styles.routeTitle}>{p.title}</h3>
                  <p className={shared.body}>{p.point}</p>
                  <p className={styles.routeEvidence}>
                    <span className={shared.quote}>“{p.evidence}”</span> <span>({p.evidenceRef})</span>
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <aside className={styles.studyAside}>
        <section className={cx(shared.card, styles.takeaway)} aria-labelledby="ea-tip">
          <h2 id="ea-tip" className={styles.asideTitle}>
            <IoBulbOutline aria-hidden />
            Why This Works
          </h2>
          <Ticks
            items={[
              'Every paragraph answers the question, not just the topic.',
              `The points follow the ${words.work} from beginning to end.`,
              'Each point has a short, memorable quotation to analyse.',
            ]}
          />
        </section>
        <section className={shared.card} aria-labelledby="ea-intro">
          <h2 id="ea-intro" className={styles.asideTitle}>
            <IoReaderOutline aria-hidden />
            Your Introduction
          </h2>
          <p className={shared.body}>{essay.introduction}</p>
        </section>
      </aside>
    </div>
  );
}

/* ---- 3. Build a Paragraph ---- */

export function ParagraphStep({ essay }: { essay: EssayPlan }) {
  const { paragraph } = essay;
  const [level, setLevel] = useState(Math.max(paragraph.versions.length - 1, 0));
  const [draft, setDraft] = useState('');
  const [showExample, setShowExample] = useState(false);
  const version = paragraph.versions[level];
  const strongest = paragraph.versions[paragraph.versions.length - 1];
  const parts = [
    { label: 'Point', icon: <IoCreateOutline aria-hidden />, text: paragraph.breakdown.point },
    { label: 'Evidence', icon: <IoBookOutline aria-hidden />, text: paragraph.breakdown.evidence },
    { label: 'Analysis', icon: <IoSearch aria-hidden />, text: paragraph.breakdown.analysis },
    { label: 'Significance', icon: <IoLayersOutline aria-hidden />, text: paragraph.breakdown.significance },
  ];

  return (
    <div className={styles.studyLayout}>
      <div className={styles.studyMain}>
        <section className={shared.card} aria-labelledby="ep-steps">
          <h2 id="ep-steps" className={shared.title}>
            <IoLayersOutline aria-hidden />
            From Idea to Analysis
          </h2>
          <p className={shared.lead}>See how a paragraph is built step by step.</p>
          <ol className={styles.ideaSteps}>
            {paragraph.steps.map((s, i) => (
              <li key={s.title} className={styles.ideaStep}>
                <span className={styles.routeNumber} aria-hidden>
                  {i + 1}
                </span>
                <strong>{s.title}</strong>
                <span className={styles.breakText}>{s.text}</span>
              </li>
            ))}
          </ol>
        </section>

        {version ? (
          <section className={shared.card} aria-labelledby="ep-action">
            <h2 id="ep-action" className={shared.title}>
              <IoPencil aria-hidden />
              See It in Action: {essay.title}
            </h2>
            <div className={styles.action}>
              <div className={styles.levels} role="tablist" aria-label="Paragraph level">
                {paragraph.versions.map((v, i) => (
                  <button
                    key={v.level}
                    type="button"
                    role="tab"
                    aria-selected={i === level}
                    className={cx(styles.level, i === level && styles.levelOn)}
                    onClick={() => setLevel(i)}
                  >
                    {i === paragraph.versions.length - 1 ? <IoStar aria-hidden /> : null}
                    {v.level}
                  </button>
                ))}
              </div>
              <div className={styles.example} role="tabpanel" aria-label={`${version.level} paragraph`}>
                <p className={styles.grade}>
                  <IoStar aria-hidden />
                  {version.grade} Example
                </p>
                <p className={styles.exampleText}>{version.text}</p>
              </div>
              <div className={styles.why}>
                <h3 className={styles.asideTitle}>
                  <IoTrophyOutline aria-hidden />
                  Why It Works
                </h3>
                <Ticks items={version.why} />
              </div>
            </div>
          </section>
        ) : null}

        <section className={shared.card} aria-labelledby="ep-breakdown">
          <h2 id="ep-breakdown" className={shared.title}>
            <IoStatsChart aria-hidden />
            Breakdown of the Paragraph
          </h2>
          <ol className={styles.parts}>
            {parts.map((p) => (
              <li key={p.label} className={styles.part}>
                <strong>
                  {p.icon}
                  {p.label}
                </strong>
                <span className={styles.breakText}>{p.text}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <aside className={styles.studyAside}>
        <section className={shared.card} aria-labelledby="ep-terms">
          <h2 id="ep-terms" className={styles.asideTitle}>
            <IoBookOutline aria-hidden />
            Key Terms Used
          </h2>
          <dl className={styles.terms}>
            {paragraph.keyTerms.map((t) => (
              <div key={t.term}>
                <dt>{t.term}</dt>
                <dd>{t.meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className={shared.card} aria-labelledby="ep-try">
          <h2 id="ep-try" className={styles.asideTitle}>
            <IoPencil aria-hidden />
            Try It Yourself
          </h2>
          <p className={shared.lead}>Write a short analytical paragraph using the point and quotation below.</p>
          <dl className={styles.tryList}>
            <div>
              <dt>Your Point</dt>
              <dd>{paragraph.tryIt.point}</dd>
            </div>
            <div>
              <dt>Your Quotation</dt>
              <dd className={shared.quote}>“{paragraph.tryIt.quotation}”</dd>
            </div>
          </dl>
          <label className={styles.draftLabel}>
            <span className={styles.srOnly}>Your paragraph</span>
            <textarea
              className={styles.draft}
              rows={6}
              value={draft}
              placeholder="Write your paragraph here…"
              onChange={(event) => setDraft(event.target.value)}
            />
          </label>
          <button type="button" className={shared.primary} onClick={() => setShowExample((v) => !v)}>
            {showExample ? 'Hide Example' : 'Show Example'}
          </button>
          {showExample && strongest ? <p className={styles.reveal}>{strongest.text}</p> : null}
        </section>
      </aside>
    </div>
  );
}

/* ---- 4. Complete Plan ---- */

export function PlanStep({ essay, practiseHref }: { essay: EssayPlan; practiseHref: string }) {
  const [open, setOpen] = useState<string | null>(essay.paragraphs[0]?.key ?? null);
  const [extra, setExtra] = useState<string | null>(null);
  const toggle = (key: string) => setOpen((current) => (current === key ? null : key));
  const toggleExtra = (key: string) => setExtra((current) => (current === key ? null : key));

  const rows = [
    { key: 'intro', label: 'Introduction', badge: null, summary: essay.introduction, detail: null },
    ...essay.paragraphs.map((p, i) => ({
      key: p.key,
      label: p.title,
      badge: `P${i + 1}`,
      summary: p.point,
      detail: p,
    })),
    { key: 'conclusion', label: 'Conclusion', badge: null, summary: essay.conclusion, detail: null },
  ];

  return (
    <div className={styles.studyLayout}>
      <div className={styles.studyMain}>
        <section className={shared.card} aria-label="Essay plan">
          <dl className={styles.planHead}>
            <div>
              <dt>
                <IoReaderOutline aria-hidden />
                The Question
              </dt>
              <dd className={styles.questionText}>“{essay.question}”</dd>
            </div>
            <div>
              <dt>
                <IoLocateOutline aria-hidden />
                Your Argument (Thesis)
              </dt>
              <dd>{essay.thesis}</dd>
            </div>
          </dl>
          <ol className={styles.planRows}>
            {rows.map((row) => {
              const isOpen = open === row.key;
              return (
                <li key={row.key} className={cx(styles.planRow, row.badge && styles.planRowPoint)}>
                  <button
                    type="button"
                    className={styles.planToggle}
                    aria-expanded={isOpen}
                    onClick={() => toggle(row.key)}
                  >
                    {row.badge ? (
                      <span className={styles.routeNumber} aria-hidden>
                        {row.badge}
                      </span>
                    ) : (
                      <IoBookOutline aria-hidden className={styles.planIcon} />
                    )}
                    <strong className={styles.planLabel}>{row.label}</strong>
                    {row.detail && isOpen ? (
                      <span className={styles.planBullets}>
                        <span>
                          <b>Point:</b> {row.detail.point}
                        </span>
                        <span>
                          <b>Evidence:</b> <i>“{row.detail.evidence}”</i> ({row.detail.evidenceRef})
                        </span>
                        <span>
                          <b>Analysis:</b> {row.detail.analysis}
                        </span>
                      </span>
                    ) : (
                      <span className={cx(styles.planSummary, isOpen && styles.planSummaryOpen)}>{row.summary}</span>
                    )}
                    <IoChevronDown aria-hidden className={cx(styles.planChev, isOpen && styles.planChevOpen)} />
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <aside className={styles.studyAside}>
        <section className={shared.card} aria-labelledby="pl-glance">
          <h2 id="pl-glance" className={styles.asideTitle}>
            <IoTrophyOutline aria-hidden />
            At a Glance
          </h2>
          <dl className={styles.glance}>
            <div>
              <dt>Structure</dt>
              <dd>{essay.glance.structure}</dd>
            </div>
            <div>
              <dt>Focus</dt>
              <dd>{essay.glance.focus}</dd>
            </div>
            <div>
              <dt>Key Quotations</dt>
              <dd>{essay.glance.quotations}</dd>
            </div>
            <div>
              <dt>AO Focus</dt>
              <dd>{essay.glance.aoFocus}</dd>
            </div>
            <div>
              <dt>Exam Board</dt>
              <dd>{essay.glance.examBoard}</dd>
            </div>
          </dl>
        </section>
        <section className={shared.card} aria-labelledby="pl-extras">
          <h2 id="pl-extras" className={styles.asideTitle}>
            <IoFlashOutline aria-hidden />
            Useful Extras
          </h2>
          <ul className={styles.extras}>
            <li>
              <button type="button" className={styles.extra} aria-expanded={extra === 'quotes'} onClick={() => toggleExtra('quotes')}>
                Alternative Quotations
                <IoChevronForward aria-hidden className={cx(styles.planChev, extra === 'quotes' && styles.planChevOpen)} />
              </button>
              {extra === 'quotes' ? (
                <ul className={styles.extraBody}>
                  {essay.extras.alternativeQuotations.map((q) => (
                    <li key={q.quote}>
                      <span className={shared.quote}>“{q.quote}”</span> ({q.ref}) — {q.use}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
            <li>
              <button type="button" className={styles.extra} aria-expanded={extra === 'argument'} onClick={() => toggleExtra('argument')}>
                Different Argument
                <IoChevronForward aria-hidden className={cx(styles.planChev, extra === 'argument' && styles.planChevOpen)} />
              </button>
              {extra === 'argument' ? <p className={styles.extraBody}>{essay.extras.differentArgument}</p> : null}
            </li>
            <li>
              <button type="button" className={styles.extra} aria-expanded={extra === 'model'} onClick={() => toggleExtra('model')}>
                Full Model Answer
                <IoChevronForward aria-hidden className={cx(styles.planChev, extra === 'model' && styles.planChevOpen)} />
              </button>
              {extra === 'model' ? <p className={styles.extraBody}>{essay.extras.modelAnswer}</p> : null}
            </li>
            <li>
              <button type="button" className={cx(styles.extra, styles.extraStart)} onClick={() => window.print()}>
                <IoPrintOutline aria-hidden />
                Print / Save as PDF
              </button>
            </li>
          </ul>
        </section>
        <Link to={practiseHref} className={cx(shared.primary, styles.practiseCta)}>
          <IoPencil aria-hidden />
          Practise This Essay
        </Link>
      </aside>
    </div>
  );
}

function Ticks({ items }: { items: string[] }) {
  return (
    <ul className={styles.ticks}>
      {items.map((t) => (
        <li key={t}>
          <IoCheckmarkCircle aria-hidden />
          {t}
        </li>
      ))}
    </ul>
  );
}
