import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  IoAlertCircle,
  IoArrowForward,
  IoBarChart,
  IoCalendarOutline,
  IoCheckmarkCircle,
  IoChevronDown,
  IoChevronUp,
  IoDocumentTextOutline,
  IoInformationCircleOutline,
  IoLayersOutline,
  IoLocateOutline,
  IoRefreshOutline,
} from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { calculate } from '../api';
import type { Mode } from '../choices';
import { gradeName, marksText, paperCode, paperTitle, sourceName } from '../labels';
import type { CalculateInput, Calculation, GradeRow, Paper } from '../types';
import styles from './TargetGrade.module.css';

const gradeWord = (grade: string) => (grade === 'U' ? 'U' : gradeName(grade));

interface CardProps {
  result: Calculation;
  row: GradeRow;
  mode: Mode;
  year: number;
}

/** The blue card: what the target takes, what is still needed, or the grade the marks earn. */
export function TargetCard({ result, row, mode, year }: CardProps) {
  const papers = result.selection.papers;
  const { entered } = result;
  const open = papers.filter((p) => {
    const cell = row.papers.find((c) => c.code === p.code);
    return cell && cell.need !== null;
  });
  const allIn = entered.papers === papers.length && papers.length > 0;
  const needOf = (p: Paper) => row.papers.find((c) => c.code === p.code)?.need ?? 0;
  const aims = (
    <ul className={styles.aims} aria-label="Marks to aim for on each paper">
      {open.map((p) => (
        <li key={p.code}>
          {paperTitle(p)}: <b>{needOf(p)}</b> / {p.max}
        </li>
      ))}
    </ul>
  );

  let headline: ReactNode;
  let badge: { tone: 'green' | 'amber' | 'red' | 'blue'; text: string };
  let list: ReactNode = null;

  if (allIn && entered.grade) {
    // Every paper in: the grade those marks earn.
    headline = (
      <div className={styles.headline}>
        <span className={styles.bigGrade}>{gradeWord(entered.grade)}</span>
        <div className={styles.bigNumber}>
          <b>
            {marksText(entered.total)}
            <small>/{result.max}</small>
          </b>
          <span>Your total</span>
        </div>
      </div>
    );
    badge =
      row.status === 'secured'
        ? { tone: 'green', text: `You reach your target of ${gradeName(row.grade).toLowerCase()}.` }
        : { tone: 'amber', text: `${marksText(row.total - entered.total)} marks short of ${gradeName(row.grade).toLowerCase()}.` };
  } else if (mode === 'finished') {
    headline = (
      <div className={styles.headline}>
        <span className={styles.bigGrade}>{gradeName(row.grade)}</span>
        <div className={styles.bigNumber}>
          <span className={styles.bigWord}>{entered.pace ? gradeWord(entered.pace) : '—'}</span>
          <span>{entered.pace ? 'At the same rate on every paper' : 'Your estimated grade'}</span>
        </div>
      </div>
    );
    const left = papers.length - entered.papers;
    badge = { tone: 'blue', text: `Enter ${left === 1 ? 'one more mark' : `${left} more marks`} to see your grade.` };
  } else if (row.status === 'secured' && entered.papers) {
    headline = (
      <div className={styles.headline}>
        <span className={styles.bigGrade}>{gradeName(row.grade)}</span>
        <div className={styles.bigNumber}>
          <span className={styles.bigWord}>Secured</span>
          <span>Your marks already reach it</span>
        </div>
      </div>
    );
    badge = { tone: 'green', text: 'Anything on the papers left is a bonus.' };
  } else if (row.status === 'out-of-reach') {
    const best = result.grades.find((g) => g.status !== 'out-of-reach');
    headline = (
      <div className={styles.headline}>
        <span className={styles.bigGrade}>{gradeName(row.grade)}</span>
        <div className={styles.bigNumber}>
          <span className={styles.bigWord}>Out of reach</span>
          <span>Full marks on what is left falls short</span>
        </div>
      </div>
    );
    badge = { tone: 'red', text: best ? `${gradeName(best.grade)} is still within reach.` : 'Every grade is out of reach on these marks.' };
  } else if (!entered.papers) {
    // Nothing sat yet: the subject total and a typical split over the papers.
    headline = (
      <div className={styles.headline}>
        <span className={styles.bigGrade}>{gradeName(row.grade)}</span>
        <div className={styles.bigNumber}>
          <b>
            {row.total}
            <small>/{result.max}</small>
          </b>
          <span>Marks needed in total</span>
        </div>
      </div>
    );
    badge = { tone: 'blue', text: `${row.percent}% of the marks in June ${year}` };
    list = aims;
  } else {
    const one = open.length === 1 ? open[0] : null;
    const maxSum = open.reduce((n, p) => n + p.max, 0);
    headline = (
      <div className={styles.headline}>
        <span className={styles.bigGrade}>{gradeName(row.grade)}</span>
        <div className={styles.bigNumber}>
          <b>
            {one ? needOf(one) : marksText(row.remaining)}
            <small>/{one ? one.max : maxSum}</small>
          </b>
          <span>{one ? `Marks needed in ${paperTitle(one)}` : `Marks needed across your ${open.length} papers left`}</span>
        </div>
      </div>
    );
    badge = { tone: 'green', text: 'Your target is still within reach.' };
    list = one ? null : aims;
  }

  const enteredTotal = entered.total;
  const needed = row.status === 'needed' ? row.remaining : 0;
  const pct = (n: number) => Math.max(0, Math.min(100, (n / result.max) * 100));

  return (
    <section className={styles.target} aria-labelledby="tg-target-title" aria-live="polite">
      <div className={styles.targetHead}>
        <h3 id="tg-target-title">
          <IoLocateOutline aria-hidden />
          Your Grade Target
        </h3>
        <span className={styles.gradePill}>{gradeName(row.grade)}</span>
      </div>
      {headline}
      <span className={cx(styles.badge, styles[`badge-${badge.tone}`])}>
        {badge.tone === 'red' || badge.tone === 'amber' ? <IoAlertCircle aria-hidden /> : <IoCheckmarkCircle aria-hidden />}
        {badge.text}
      </span>
      {list}
      <svg className={styles.bar} viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden>
        <rect className={styles.barEntered} x={0} y={0} height={10} width={pct(enteredTotal)} />
        <rect className={styles.barNeeded} x={pct(enteredTotal)} y={0} height={10} width={Math.min(pct(needed), 100 - pct(enteredTotal))} />
      </svg>
      <dl className={styles.barLabels}>
        <div>
          <dt>Marks entered</dt>
          <dd>{marksText(enteredTotal)}</dd>
        </div>
        <div>
          <dt>Marks needed</dt>
          <dd>{marksText(needed)}</dd>
        </div>
        <div>
          <dt>Target total</dt>
          <dd>{row.total}</dd>
        </div>
        <div>
          <dt>Total marks</dt>
          <dd>{result.max}</dd>
        </div>
      </dl>
    </section>
  );
}

interface WhatIfProps {
  base: Omit<CalculateInput, 'marks'>;
  result: Calculation;
  row: GradeRow;
  entered: Record<string, number>;
}

/** Sliders for the papers still to sit: move them and see the grade the totals would earn. */
export function WhatIf({ base, result, row, entered }: WhatIfProps) {
  const open = result.selection.papers.filter((p) => entered[p.code] === undefined);
  const start = useMemo(() => {
    const out: Record<string, number> = {};
    for (const p of open) {
      const need = row.papers.find((c) => c.code === p.code)?.need;
      out[p.code] = Math.max(0, Math.min(p.max, need ?? 0));
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row]);
  const [values, setValues] = useState(start);
  const [estimate, setEstimate] = useState<{ grade: string | null; total: number } | null>(null);
  useEffect(() => setValues(start), [start]);

  const key = JSON.stringify({ base, entered, values });
  useEffect(() => {
    if (!open.length) return undefined;
    let live = true;
    const timer = window.setTimeout(() => {
      calculate({ ...base, marks: { ...entered, ...values } })
        .then((body) => live && setEstimate({ grade: body.entered.grade, total: body.entered.total }))
        .catch(() => live && setEstimate(null));
    }, 200);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
    // `key` carries every input the call reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!open.length) return null;
  return (
    <section className={cx(styles.panel, styles.whatIf)} aria-labelledby="tg-whatif">
      <div className={styles.whatIfHead}>
        <h3 id="tg-whatif">
          <IoBarChart aria-hidden />
          What if?
        </h3>
        <button type="button" className={styles.reset} onClick={() => setValues(start)}>
          <IoRefreshOutline aria-hidden />
          Reset
        </button>
      </div>
      <p className={styles.formNote}>Move the {open.length === 1 ? 'slider' : 'sliders'} to see how your overall grade could change.</p>
      {open.map((p) => (
        <div key={p.code} className={styles.slider}>
          <label htmlFor={`whatif-${p.code}`}>{paperTitle(p)}</label>
          <input
            id={`whatif-${p.code}`}
            type="range"
            min={0}
            max={p.max}
            step={1}
            value={values[p.code] ?? 0}
            onChange={(e) => setValues((cur) => ({ ...cur, [p.code]: Number(e.target.value) }))}
          />
          <span className={styles.sliderValue} aria-hidden>
            {values[p.code] ?? 0}
            <small>/ {p.max}</small>
          </span>
        </div>
      ))}
      <div className={styles.estimateRow} aria-live="polite">
        <span>
          Estimated overall grade
          <span className={styles.estimateGrade}>{estimate?.grade ? gradeWord(estimate.grade) : '…'}</span>
        </span>
        <span className={styles.estimateTotal}>
          Total marks&nbsp;
          <b>{estimate ? marksText(estimate.total) : '…'}</b>&nbsp;/ {result.max}
        </span>
      </div>
    </section>
  );
}

const STATUS: Record<GradeRow['status'], string> = { needed: 'To find', secured: 'Secured', 'out-of-reach': 'Out of reach' };

/** Each grade's total in the other years, and the full table on request. */
export function History({ result, target, title }: { result: Calculation; target: string; title: string }) {
  const [full, setFull] = useState(false);
  const grades = result.grades.map((g) => g.grade);
  const papers = result.selection.papers;
  return (
    <>
      <section className={cx(styles.panel, styles.history)} aria-labelledby="tg-history">
        <div className={styles.historyHead}>
          <IoLayersOutline aria-hidden />
          <h3 id="tg-history">Historical boundary comparison</h3>
          <p>Total marks needed for each grade ({title}).</p>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <caption className={styles.srOnly}>Total marks for each grade by year</caption>
            <thead>
              <tr>
                <th scope="col">Grade</th>
                {grades.map((g) => (
                  <th key={g} scope="col" className={cx(g === target && styles.colOn)}>
                    {g}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.history.map((h) => (
                <tr key={h.year}>
                  <th scope="row">
                    June {h.year} <small>(out of {h.max})</small>
                  </th>
                  {grades.map((g) => (
                    <td key={g} className={cx(g === target && styles.colOn)}>
                      {h.boundaries[g] ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="button" className={styles.linkBtn} aria-expanded={full} onClick={() => setFull((v) => !v)}>
          {full ? <IoChevronUp aria-hidden /> : <IoInformationCircleOutline aria-hidden />}
          {full ? 'Hide full grade boundaries' : 'View full grade boundaries'}
          {full ? null : <IoChevronDown aria-hidden />}
        </button>
      </section>

      {full ? (
        <section className={cx(styles.panel, styles.full)} aria-labelledby="tg-full">
          <h3 id="tg-full">Every grade, paper by paper</h3>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <caption className={styles.srOnly}>Every grade’s total, percentage and marks on each paper</caption>
              <thead>
                <tr>
                  <th scope="col">Grade</th>
                  <th scope="col">Total</th>
                  <th scope="col">%</th>
                  {papers.map((p) => (
                    <th key={p.code} scope="col">
                      {paperCode(p.code)}
                    </th>
                  ))}
                  <th scope="col">You</th>
                </tr>
              </thead>
              <tbody>
                {result.grades.map((g) => (
                  <tr key={g.grade} className={cx(g.grade === target && styles.colOn)}>
                    <th scope="row">{g.grade}</th>
                    <td>{g.total}</td>
                    <td>{g.percent}</td>
                    {papers.map((p) => {
                      const cell = g.papers.find((c) => c.code === p.code);
                      return <td key={p.code}>{cell?.notional ?? '—'}</td>;
                    })}
                    <td>
                      <span className={cx(styles.status, styles[`status-${g.status}`])}>{g.status === 'needed' ? `${marksText(g.remaining)} to find` : STATUS[g.status]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={styles.formNote}>The paper columns are what a learner at each grade typically scored on that paper (the board’s notional boundaries).</p>
        </section>
      ) : null}
    </>
  );
}

const NEXT = [
  { to: '/past-papers', title: 'Past Papers', note: 'Practise with real exam papers', tone: 'violet', icon: IoDocumentTextOutline },
  { to: '/skill-quest', title: 'Skill Quest', note: 'Strengthen key topics for your next exam', tone: 'green', icon: IoLayersOutline },
  { to: '/exam-plan', title: 'My Exam Plan', note: 'Create a simple revision plan', tone: 'amber', icon: IoCalendarOutline },
] as const;

export function NextSteps() {
  return (
    <nav className={styles.next} aria-label="Next steps">
      {NEXT.map((n) => {
        const Icon = n.icon;
        return (
          <Link key={n.to} to={n.to} className={cx(styles.nextCard, styles[`next-${n.tone}`])}>
            <Icon aria-hidden />
            <span>
              <strong>{n.title}</strong>
              <span>{n.note}</span>
            </span>
            <IoArrowForward aria-hidden />
          </Link>
        );
      })}
    </nav>
  );
}

export function Notes({ result, series, sources }: { result: Calculation; series: string; sources: string[] }) {
  return (
    <div className={styles.notes}>
      {result.estimate ? (
        <p className={styles.estimateNote}>
          The board weights these papers in a way its tables do not show, so the marks per paper are an estimate. The total is the board’s own.
        </p>
      ) : null}
      <p>
        <strong>These are estimates, not guaranteed grades.</strong> They use the {series} boundaries; your own exam’s boundaries will differ a little. The grade
        comes from your total, so doing better on one paper means you need less on another.
      </p>
      <p>
        From the board’s published {series} grade boundaries:{' '}
        {sources.map((url, i) => (
          <span key={url}>
            {i ? ', ' : ''}
            <a href={url} target="_blank" rel="noreferrer">
              {sourceName(url)}
            </a>
          </span>
        ))}
        .
      </p>
    </div>
  );
}
