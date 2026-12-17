import { useEffect, useMemo, useState } from 'react';
import { IoAddOutline, IoPeopleOutline, IoTimeOutline } from 'react-icons/io5';
import { listClasses } from '../api';
import { Card, Empty, LinkButton, Loading, Notice, PageHeader, Tabs } from '../kit';
import { ATTAINMENT_LABELS, errorText, sortClasses, type ClassSort } from '../lib';
import { studioPath } from '../shell/nav';
import s from '../styles/studio.module.css';
import { SubjectTile } from '../subjects';
import type { ClassView } from '../types';
import c from './Classes.module.css';

type View = 'active' | 'all' | 'archived';

const VIEW_TABS: Array<{ key: View; label: string }> = [
  { key: 'active', label: 'My classes' },
  { key: 'all', label: 'All' },
  { key: 'archived', label: 'Archived' },
];

function ClassCard({ item }: { item: ClassView }) {
  const shown = item.needs.slice(0, 3);
  const more = item.needs.length - shown.length;
  return (
    <li className={c.card}>
      <div className={c.cardHead}>
        <SubjectTile subject={item.subject} />
        <div className={c.cardTitle}>
          <h2>{item.name}</h2>
          <p>{[item.subject, item.yearGroup].filter(Boolean).join(' · ')}</p>
        </div>
        {item.archived ? <span className={s.chipNeutral}>Archived</span> : null}
      </div>
      <dl className={c.facts}>
        <div>
          <dt><IoPeopleOutline aria-hidden="true" /> Pupils</dt>
          <dd>{item.pupilCount}</dd>
        </div>
        <div>
          <dt><IoTimeOutline aria-hidden="true" /> Lesson</dt>
          <dd>{item.duration} min</dd>
        </div>
        <div>
          <dt>Attainment</dt>
          <dd>{item.attainment ? ATTAINMENT_LABELS[item.attainment] : 'Not set'}</dd>
        </div>
      </dl>
      {shown.length > 0 ? (
        <ul className={c.needs} aria-label="Learning needs">
          {shown.map((need) => (
            <li key={need} className={s.chipNeutral}>{need}</li>
          ))}
          {more > 0 ? <li className={s.chipNeutral}>+{more} more</li> : null}
        </ul>
      ) : null}
      <div className={c.cardActions}>
        <LinkButton to={studioPath(`classes/${item.id}`)} variant="outline" small block>
          View class
        </LinkButton>
      </div>
    </li>
  );
}

export function ClassesPage() {
  const [view, setView] = useState<View>('active');
  const [sort, setSort] = useState<ClassSort>('a-z');
  const [classes, setClasses] = useState<ClassView[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setClasses(null);
    setError('');
    listClasses(view)
      .then((rows) => {
        if (live) setClasses(rows);
      })
      .catch((err: unknown) => {
        if (live) setError(errorText(err, 'We could not load your classes.'));
      });
    return () => {
      live = false;
    };
  }, [view]);

  const sorted = useMemo(() => (classes ? sortClasses(classes, sort) : null), [classes, sort]);

  return (
    <>
      <PageHeader
        icon={<IoPeopleOutline />}
        title="Class Profiles"
        subtitle="Set a class up once. Every lesson you plan for it is shaped around its pupils."
        actions={
          <LinkButton to={studioPath('classes/new')} icon={<IoAddOutline aria-hidden="true" />}>
            Add class
          </LinkButton>
        }
      />

      <div className={c.toolbar}>
        <Tabs label="Which classes" tabs={VIEW_TABS} value={view} onChange={setView} />
        <label className={c.sort}>
          <span>Sort</span>
          <select className={s.select} value={sort} onChange={(e) => setSort(e.target.value as ClassSort)}>
            <option value="a-z">A–Z</option>
            <option value="z-a">Z–A</option>
            <option value="recent">Recently updated</option>
          </select>
        </label>
      </div>

      {error ? <Notice tone="error">{error}</Notice> : null}
      {!error && !sorted ? <Loading label="Loading classes" lines={4} /> : null}
      {sorted && sorted.length === 0 ? (
        <Card>
          <Empty
            icon={<IoPeopleOutline aria-hidden="true" />}
            title={view === 'archived' ? 'No archived classes' : 'No classes yet'}
            action={
              view === 'archived' ? undefined : (
                <LinkButton to={studioPath('classes/new')} icon={<IoAddOutline aria-hidden="true" />}>
                  Add your first class
                </LinkButton>
              )
            }
          >
            {view === 'archived'
              ? 'Classes you archive at the end of the year are kept here.'
              : 'Add a class with its subject, year group and learning needs, and lesson plans for it are personalised.'}
          </Empty>
        </Card>
      ) : null}
      {sorted && sorted.length > 0 ? (
        <ul className={c.grid} aria-label="Classes">
          {sorted.map((item) => (
            <ClassCard key={item.id} item={item} />
          ))}
        </ul>
      ) : null}
    </>
  );
}

export default ClassesPage;
