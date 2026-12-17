import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { IoChatbubbleEllipsesOutline, IoCheckmarkDoneOutline, IoCreateOutline, IoSearchOutline, IoTimeOutline } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { listClasses, listEvaluations } from '../api';
import { ReflectionDialog, type ReflectionTarget } from '../components/ReflectionDialog';
import { dateLabel, outcomeLabel, taughtOn } from '../evaluationsLib';
import { Button, Card, Empty, Loading, Notice, PageHeader, Tabs } from '../kit';
import { errorText } from '../lib';
import { studioPath } from '../shell/nav';
import s from '../styles/studio.module.css';
import { SubjectTile } from '../subjects';
import type { ClassView, EvaluationLists, EvaluationOutcome, EvaluationRow } from '../types';
import e from './Evaluations.module.css';

type Tab = 'awaiting' | 'previous';

const OUTCOME_CLASS: Record<EvaluationOutcome, string> = {
  achieved: s.chipReady,
  mostly: s.chipDraft,
  revisit: s.chipNeeds,
  'not-assessed': s.chipNeutral,
};

function Row({ row, onReflect }: { row: EvaluationRow; onReflect: (row: EvaluationRow) => void }) {
  const evaluation = row.evaluation;
  return (
    <li className={e.row}>
      <SubjectTile subject={row.subject} />
      <span className={e.text}>
        <Link to={studioPath(`lessons/${row.id}/plan`)} className={e.title}>
          {row.title}
        </Link>
        <span className={e.meta}>{[row.className, dateLabel(taughtOn(row))].filter(Boolean).join(' · ')}</span>
        {evaluation ? (
          <span className={e.detail}>
            {evaluation.nextTime.length ? <span>Next time: {evaluation.nextTime.join(', ')}</span> : null}
            {evaluation.notes ? <span className={e.notes}>{evaluation.notes}</span> : null}
            {evaluation.useForPlanning ? <span className={e.used}>Used when planning this class</span> : null}
          </span>
        ) : null}
      </span>
      {evaluation ? <span className={cx(s.chip, OUTCOME_CLASS[evaluation.outcome])}>{outcomeLabel(evaluation.outcome)}</span> : null}
      <Button small variant={evaluation ? 'ghost' : 'primary'} icon={evaluation ? <IoCreateOutline /> : <IoChatbubbleEllipsesOutline />} onClick={() => onReflect(row)} aria-label={`${evaluation ? 'Edit reflection' : 'Quick reflection'}: ${row.title}`}>
        {evaluation ? 'Edit' : 'Quick reflection'}
      </Button>
    </li>
  );
}

/** Lesson Evaluations (slide 34): taught lessons awaiting a reflection, and reflections so far. */
export function EvaluationsPage() {
  const [lists, setLists] = useState<EvaluationLists | null>(null);
  const [classes, setClasses] = useState<ClassView[]>([]);
  const [tab, setTab] = useState<Tab>('awaiting');
  const [query, setQuery] = useState('');
  const [classId, setClassId] = useState('');
  const [reflecting, setReflecting] = useState<ReflectionTarget | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    Promise.all([listEvaluations(), listClasses('all')])
      .then(([rows, own]) => {
        if (!live) return;
        setLists(rows);
        setClasses(own);
      })
      .catch((err: unknown) => live && setError(errorText(err, 'We could not load your evaluations.')));
    return () => {
      live = false;
    };
  }, []);

  const filter = useMemo(() => {
    const text = query.trim().toLowerCase();
    return (rows: EvaluationRow[]) =>
      rows.filter((row) => (!classId || row.classId === classId) && (!text || [row.className, row.title, row.subject].some((value) => value.toLowerCase().includes(text))));
  }, [query, classId]);

  const awaiting = lists ? filter(lists.awaiting) : [];
  const previous = lists ? filter(lists.previous) : [];
  const shown = tab === 'awaiting' ? awaiting : previous;

  const saved = (row: EvaluationRow) => {
    setLists((current) => {
      if (!current) return current;
      const others = (rows: EvaluationRow[]) => rows.filter((item) => item.id !== row.id);
      return { awaiting: others(current.awaiting), previous: [row, ...others(current.previous)] };
    });
    setReflecting(null);
    setMessage(`Reflection saved for “${row.title}”.`);
  };

  return (
    <>
      <PageHeader
        icon={<IoChatbubbleEllipsesOutline />}
        eyebrow="Teaching"
        title="Lesson Evaluations"
        subtitle="Quick reflections after teaching. The ones you choose shape the next lessons you plan for that class."
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <p className={message ? e.message : s.srOnly} role="status">
        {message}
      </p>

      <Card>
        <div className={e.toolbar}>
          <Tabs
            label="Evaluations"
            value={tab}
            onChange={setTab}
            tabs={[
              { key: 'awaiting', label: 'Awaiting Reflection', count: awaiting.length, icon: <IoTimeOutline /> },
              { key: 'previous', label: 'Previous Reflections', count: previous.length, icon: <IoCheckmarkDoneOutline /> },
            ]}
          />
          <span className={e.filters}>
            <label className={e.search}>
              <IoSearchOutline aria-hidden="true" />
              <span className={s.srOnly}>Search evaluations</span>
              <input type="search" className={s.input} placeholder="Search by class or lesson" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <label>
              <span className={s.srOnly}>Class</span>
              <select className={s.select} value={classId} onChange={(event) => setClassId(event.target.value)}>
                <option value="">All classes</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </label>
          </span>
        </div>

        {!lists && !error ? <Loading label="Loading evaluations" /> : null}
        {lists && !shown.length ? (
          <Empty icon={<IoChatbubbleEllipsesOutline />} title={tab === 'awaiting' ? 'Nothing awaiting reflection' : 'No reflections yet'}>
            {query || classId
              ? 'No lessons match your search.'
              : tab === 'awaiting'
                ? 'Lessons you mark as taught appear here, ready for a quick reflection.'
                : 'Reflections you record appear here, newest first.'}
          </Empty>
        ) : null}
        {shown.length ? (
          <ul className={e.list} aria-label={tab === 'awaiting' ? 'Awaiting reflection' : 'Previous reflections'}>
            {shown.map((row) => (
              <Row key={row.id} row={row} onReflect={(item) => setReflecting({ id: item.id, title: item.title, className: item.className, evaluation: item.evaluation })} />
            ))}
          </ul>
        ) : null}
      </Card>

      <ReflectionDialog lesson={reflecting} onClose={() => setReflecting(null)} onSaved={saved} />
    </>
  );
}
