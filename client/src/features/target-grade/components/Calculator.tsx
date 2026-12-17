import { useEffect, useMemo, useRef, useState } from 'react';
import {
  IoArrowBack,
  IoCalculatorOutline,
  IoCalendarOutline,
  IoCheckmarkCircle,
  IoCreateOutline,
  IoFlagOutline,
  IoPencil,
  IoSchoolOutline,
  IoTimeOutline,
} from 'react-icons/io5';
import { ApiRequestError } from '../../../core/api';
import { Checkbox, Select, SkeletonText } from '../../../ui';
import { cx } from '../../../ui/cx';
import { calculate } from '../api';
import type { Mode } from '../choices';
import { choiceSlots, defaultPapers, defaultTarget, gradeName, gradesOf, paperCode, paperLabel, paperTitle, pickInSlot, routeLabel, tierName } from '../labels';
import type { Calculation, Paper, SpecDetail, TierCode } from '../types';
import { History, NextSteps, Notes, TargetCard, WhatIf } from './Results';
import styles from './TargetGrade.module.css';

interface Props {
  detail: SpecDetail;
  tier: TierCode;
  boardName: string;
  qualificationName: string;
  years: number[];
  onYear: (year: number) => void;
  onChange: () => void;
}

const MODES: { key: Mode; title: string; note: string; icon: typeof IoCalendarOutline }[] = [
  { key: 'prepare', title: 'Preparing for exams', note: 'What should I aim for?', icon: IoCalendarOutline },
  { key: 'sat', title: 'Sat some papers', note: 'What marks do I need next?', icon: IoCreateOutline },
  { key: 'finished', title: 'Finished exams', note: 'What grade might I get?', icon: IoFlagOutline },
];

const INTRO: Record<Mode, string> = {
  prepare: 'Pick your target grade to see the marks to aim for on each paper.',
  sat: 'Enter your target grade and the marks you’ve scored so far. Leave papers you have not sat as Upcoming.',
  finished: 'Enter your mark for every paper to estimate your overall grade.',
};

/** A paper's short name: "Paper 1 Higher" stays, "8300/1H" becomes "Paper 1H". */

/** Step 2: what stage the learner is at, their marks, and what they need for their target. */
export function Calculator({ detail, tier: tierCode, boardName, qualificationName, years, onYear, onChange }: Props) {
  const { spec } = detail;
  const options = useMemo(
    () =>
      spec.tiers
        .filter((t) => t.tier === tierCode)
        .flatMap((t) => (t.options ?? (t.option ? [{ code: t.option, max: t.max, boundaries: t.boundaries }] : [])).map((o) => ({ tier: t, ...o }))),
    [spec, tierCode],
  );
  const [optionCode, setOptionCode] = useState(options[0]?.code ?? '');
  const option = options.find((o) => o.code === optionCode) ?? options[0];
  const tier = option?.tier ?? spec.tiers.find((t) => t.tier === tierCode) ?? spec.tiers[0];
  const [papers, setPapers] = useState<string[]>(() => defaultPapers(tier));
  const grades = gradesOf(spec.grades, option?.boundaries ?? tier.boundaries);
  const [target, setTarget] = useState(() => defaultTarget(grades));
  const [mode, setMode] = useState<Mode>('sat');
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [sat, setSat] = useState<Record<string, boolean>>({});
  const [result, setResult] = useState<Calculation | null>(null);
  const [error, setError] = useState('');
  const resultRef = useRef<HTMLDivElement>(null);

  // Another option sits other papers: start them afresh.
  useEffect(() => {
    setPapers(defaultPapers(tier));
    setMarks({});
    setSat({});
  }, [tier]);
  useEffect(() => {
    if (!grades.includes(target)) setTarget(defaultTarget(grades));
  }, [grades, target]);

  const paperOf = (code: string) => tier.components.find((p) => p.code === code);
  const sitting = papers.map(paperOf).filter((p): p is Paper => Boolean(p));

  /** A paper counts only once it is sat and has a mark in range: an upcoming paper is never a 0. */
  const counted = (code: string) => (mode === 'finished' ? true : mode === 'sat' ? Boolean(sat[code]) : false);
  const entered = useMemo(() => {
    const out: Record<string, number> = {};
    for (const paper of sitting) {
      const raw = marks[paper.code]?.trim();
      if (!raw || !counted(paper.code)) continue;
      const value = Number(raw);
      if (Number.isFinite(value) && value >= 0 && value <= paper.max) out[paper.code] = value;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marks, sat, mode, papers, tier]);

  const slots = choiceSlots(tier);
  const routeChoice = !tier.slots?.length && tier.routes.length > 1;
  const incomplete = slots.some((slot) => papers.filter((c) => slot.from.includes(c)).length !== slot.choose);

  const request = JSON.stringify({ tierCode, optionCode: option?.code, papers, entered, year: detail.year, code: spec.code });
  useEffect(() => {
    if (incomplete) return undefined;
    let live = true;
    const timer = window.setTimeout(() => {
      calculate({ board: detail.board, qualification: detail.qualification, year: detail.year, code: spec.code, tier: tierCode, option: option?.code, papers, marks: entered })
        .then((body) => {
          if (!live) return;
          setResult(body);
          setError('');
        })
        .catch((err: unknown) => {
          if (live) setError(err instanceof ApiRequestError && err.message ? err.message : 'We could not work that out. Please try again.');
        });
    }, 150);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
    // `request` carries every input the call reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request, incomplete]);

  const row = result?.grades.find((g) => g.grade === target) ?? result?.grades[0];
  const base = { board: detail.board, qualification: detail.qualification, year: detail.year, code: spec.code, tier: tierCode, option: option?.code, papers };
  const markRow = (paper: Paper) => {
    const raw = marks[paper.code] ?? '';
    const bad = raw.trim() !== '' && !(Number(raw) >= 0 && Number(raw) <= paper.max);
    const isSat = mode === 'finished' || (mode === 'sat' && sat[paper.code]);
    const done = isSat && raw.trim() !== '' && !bad;
    const aim = row?.papers.find((p) => p.code === paper.code);
    return (
      <li key={paper.code} className={styles.paper}>
        {done ? <IoCheckmarkCircle className={cx(styles.paperState, styles.paperDone)} aria-hidden /> : <IoTimeOutline className={styles.paperState} aria-hidden />}
        <span className={styles.paperName}>
          <strong>{paperTitle(paper)}</strong>
          <span>
            {paperCode(paper.code)} · out of {paper.max}
            {paper.scaledMax && paper.scaledMax !== paper.max ? `, counts as ${paper.scaledMax}` : ''}
          </span>
        </span>
        {mode === 'prepare' ? (
          <span className={styles.aim}>
            {aim?.need ?? '—'} <small>/ {paper.max}</small>
          </span>
        ) : (
          <span className={styles.paperEntry}>
            {mode === 'sat' ? (
              <>
                <label className={styles.srOnly} htmlFor={`state-${paper.code}`}>
                  Have you sat {paperTitle(paper)}?
                </label>
                <select
                  id={`state-${paper.code}`}
                  className={styles.statusSelect}
                  value={sat[paper.code] ? 'sat' : 'upcoming'}
                  onChange={(e) => setSat((cur) => ({ ...cur, [paper.code]: e.target.value === 'sat' }))}
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="sat">Sat</option>
                </select>
              </>
            ) : null}
            <label className={styles.srOnly} htmlFor={`mark-${paper.code}`}>
              Your mark on {paperTitle(paper)}, out of {paper.max}
            </label>
            <input
              id={`mark-${paper.code}`}
              className={cx(styles.markInput, bad && styles.markBad)}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="—"
              disabled={!isSat}
              value={isSat ? raw : ''}
              aria-invalid={bad || undefined}
              onChange={(e) => setMarks((cur) => ({ ...cur, [paper.code]: e.target.value }))}
            />
            <span className={styles.outOf} aria-hidden>
              / {paper.max}
            </span>
          </span>
        )}
        {bad && isSat ? <p className={styles.markError}>Enter 0 to {paper.max}</p> : null}
      </li>
    );
  };

  return (
    <div className={styles.calc}>
      <div className={styles.topBar}>
        <button type="button" className={styles.changeBtn} onClick={onChange}>
          <IoArrowBack aria-hidden />
          Change course
        </button>
        <div className={styles.courseTitle}>
          <IoSchoolOutline aria-hidden />
          <div>
            <h2 id="tg-course">
              {qualificationName} {spec.title} · {boardName}
              {tierCode ? ` ${tierName(tierCode)}` : ''}
            </h2>
            <span>
              Course {spec.code}
              {option?.code && options.length > 1 ? ` · entry option ${spec.code}${option.code}` : ''}
            </span>
          </div>
        </div>
        <Select
          className={styles.series}
          label="Grade boundaries"
          value={String(detail.year)}
          options={years.map((y) => ({ value: String(y), label: `June ${y}` }))}
          onChange={(e) => onYear(Number(e.target.value))}
        />
      </div>

      <div className={styles.modes} role="group" aria-label="Where are you with your exams?">
        {MODES.map((m) => {
          const Icon = m.icon;
          const on = m.key === mode;
          return (
            <button key={m.key} type="button" className={cx(styles.mode, on && styles.modeOn)} aria-pressed={on} onClick={() => setMode(m.key)}>
              <Icon aria-hidden />
              <span>
                <strong>{m.title}</strong>
                <span>{m.note}</span>
              </span>
              {on ? <IoCheckmarkCircle className={styles.modeTick} aria-hidden /> : null}
            </button>
          );
        })}
      </div>

      <div className={styles.split}>
        <section className={cx(styles.panel, styles.marks)} aria-labelledby="tg-marks">
          <div className={styles.panelHead}>
            <span className={styles.headIcon}>
              <IoPencil aria-hidden />
            </span>
            <h3 id="tg-marks">{mode === 'prepare' ? 'Your papers' : 'Your marks'}</h3>
          </div>
          <p className={styles.panelIntro}>{INTRO[mode]}</p>

          <div className={styles.targetRow}>
            <label htmlFor="tg-target">Target grade</label>
            <select id="tg-target" className={styles.plainSelect} value={target} onChange={(e) => setTarget(e.target.value)}>
              {grades.map((grade) => (
                <option key={grade} value={grade}>
                  {gradeName(grade)}
                </option>
              ))}
            </select>
          </div>

          {options.length > 1 || slots.length || routeChoice ? (
            <div className={styles.choices}>
              {options.length > 1 ? (
                <Select
                  label="Entry option"
                  hint="Your school enters you for one. It is on your statement of entry, after the course code."
                  value={option?.code ?? ''}
                  options={options.map((o) => ({ value: o.code, label: `${spec.code}${o.code}` }))}
                  onChange={(e) => setOptionCode(e.target.value)}
                />
              ) : null}
              {slots.map((slot, index) =>
                slot.choose === 1 ? (
                  <Select
                    key={slot.from.join()}
                    label={slots.length > 1 ? `Paper choice ${index + 1}` : 'Which paper do you sit?'}
                    value={papers.find((c) => slot.from.includes(c)) ?? slot.from[0]}
                    options={slot.from.map((code) => {
                      const paper = paperOf(code);
                      return { value: code, label: paper ? paperLabel(paper) : code };
                    })}
                    onChange={(e) => setPapers(pickInSlot(papers, slot, [e.target.value]))}
                  />
                ) : (
                  <fieldset key={slot.from.join()} className={styles.choice}>
                    <legend>Choose {slot.choose} of these</legend>
                    <div className={styles.checks}>
                      {slot.from.map((code) => {
                        const picked = papers.filter((c) => slot.from.includes(c));
                        const on = picked.includes(code);
                        const paper = paperOf(code);
                        return (
                          <Checkbox
                            key={code}
                            label={paper ? paperLabel(paper) : code}
                            checked={on}
                            disabled={!on && picked.length >= slot.choose}
                            onChange={() => setPapers(pickInSlot(papers, slot, on ? picked.filter((c) => c !== code) : [...picked, code]))}
                          />
                        );
                      })}
                    </div>
                  </fieldset>
                ),
              )}
              {routeChoice ? (
                <Select
                  label="Which papers do you sit?"
                  value={String(Math.max(0, tier.routes.findIndex((r) => r.components.length === papers.length && r.components.every((c) => papers.includes(c)))))}
                  options={tier.routes.map((route, i) => ({ value: String(i), label: routeLabel(route, tier.components) }))}
                  onChange={(e) => setPapers(tier.routes[Number(e.target.value)].components)}
                />
              ) : null}
            </div>
          ) : null}

          {incomplete ? (
            <p className={styles.formNote} role="status">
              Choose the rest of your papers to see the marks you need.
            </p>
          ) : (
            <ul className={styles.paperList} aria-label="Papers">
              {sitting.map(markRow)}
            </ul>
          )}

          <button
            type="button"
            className={cx(styles.primary, styles.wide)}
            onClick={() => {
              resultRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
              resultRef.current?.focus({ preventScroll: true });
            }}
          >
            <IoCalculatorOutline aria-hidden />
            {mode === 'finished' ? 'Estimate my grade' : 'Calculate my target'}
          </button>
        </section>

        <div className={styles.right} ref={resultRef} tabIndex={-1}>
          {error ? (
            <p className={styles.formError} role="alert">
              {error}
            </p>
          ) : null}
          {incomplete ? null : result && row ? (
            <>
              <TargetCard result={result} row={row} mode={mode} year={detail.year} />
              {mode === 'finished' ? null : <WhatIf base={base} result={result} row={row} entered={entered} />}
            </>
          ) : error ? null : (
            <div className={cx(styles.panel, styles.whatIf)} aria-busy="true">
              <SkeletonText lines={6} />
            </div>
          )}
        </div>
      </div>

      {result && !incomplete ? (
        <>
          <History result={result} target={target} title={`${qualificationName} ${spec.title} · ${boardName}${tierCode ? ` ${tierName(tierCode)}` : ''}`} />
          <NextSteps />
          <Notes result={result} series={detail.series} sources={detail.sources} />
        </>
      ) : null}
    </div>
  );
}
