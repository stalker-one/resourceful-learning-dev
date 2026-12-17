import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { IoAddOutline, IoFileTrayFullOutline, IoLibraryOutline } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { listSchemes } from '../api';
import { Card, Empty, LinkButton, Loading, Notice, PageHeader, Tabs } from '../kit';
import { errorText } from '../lib';
import { formatUpdated } from '../plannerLib';
import { layoutName, progressText } from '../schemesLib';
import { studioPath } from '../shell/nav';
import s from '../styles/studio.module.css';
import { SubjectTile } from '../subjects';
import type { SchemeSummary } from '../types';
import c from './Schemes.module.css';

type View = 'active' | 'archived';

function StatusOf({ scheme }: { scheme: SchemeSummary }) {
  if (!scheme.generated) return <span className={cx(s.chip, s.chipNeeds)}>Not generated</span>;
  return scheme.status === 'ready' ? <span className={cx(s.chip, s.chipReady)}>Ready</span> : <span className={cx(s.chip, s.chipDraft)}>Draft</span>;
}

/** The teacher's saved schemes (#1261), beside My Lessons: current and archived, newest first. */
export function MySchemesPage() {
  const [schemes, setSchemes] = useState<SchemeSummary[] | null>(null);
  const [view, setView] = useState<View>('active');
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    listSchemes('all')
      .then((rows) => live && setSchemes(rows))
      .catch((err: unknown) => live && setError(errorText(err, 'We could not load your schemes.')));
    return () => {
      live = false;
    };
  }, []);

  const shown = useMemo(() => (schemes ?? []).filter((item) => item.archived === (view === 'archived')), [schemes, view]);
  const counts = { active: (schemes ?? []).filter((item) => !item.archived).length, archived: (schemes ?? []).filter((item) => item.archived).length };

  return (
    <>
      <PageHeader
        icon={<IoFileTrayFullOutline />}
        eyebrow="Planning"
        title="My Schemes of Learning"
        subtitle="Every scheme you have planned. Open one to edit its weeks or plan its lessons."
        actions={
          <LinkButton to={studioPath('schemes/new')} icon={<IoAddOutline />}>
            Plan new SOL
          </LinkButton>
        }
      />
      {error ? <Notice tone="error">{error}</Notice> : null}

      <Card title="My schemes" icon={<IoLibraryOutline />} action={<Tabs label="Schemes by state" value={view} onChange={setView} tabs={[{ key: 'active', label: 'Current', count: counts.active }, { key: 'archived', label: 'Archived', count: counts.archived }]} />}>
        {!schemes && !error ? <Loading label="Loading schemes" /> : null}
        {schemes && !shown.length ? (
          <Empty
            icon={<IoLibraryOutline />}
            title={view === 'archived' ? 'No archived schemes' : 'No schemes yet'}
            action={
              view === 'active' ? (
                <LinkButton small variant="outline" to={studioPath('schemes')}>
                  Choose a layout
                </LinkButton>
              ) : undefined
            }
          >
            {view === 'archived' ? 'Schemes you archive are kept here.' : 'Choose a layout, add your class and units, and the AI plans the weeks for you to refine.'}
          </Empty>
        ) : null}
        {shown.length ? (
          <ul className={c.list} aria-label="My schemes">
            {shown.map((scheme) => (
              <li key={scheme.id} className={c.row}>
                <SubjectTile subject={scheme.subject} />
                <span className={c.rowText}>
                  <Link to={studioPath(`schemes/${scheme.id}`)} className={c.rowTitle}>
                    {scheme.title}
                  </Link>
                  <span className={c.rowMeta}>
                    {[scheme.className, layoutName(scheme.layout), `${scheme.weekCount} weeks × ${scheme.lessonsPerWeek} lessons`].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className={c.rowMeta}>{progressText(scheme.plannedLessons, scheme.generated ? scheme.totalLessons : 0)}</span>
                <StatusOf scheme={scheme} />
                <span className={c.rowMeta}>{formatUpdated(scheme.updatedAt)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
    </>
  );
}
