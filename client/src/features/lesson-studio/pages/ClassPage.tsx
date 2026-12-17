import { useEffect, useState } from 'react';
import {
  IoArchiveOutline,
  IoArrowBack,
  IoBookOutline,
  IoCreateOutline,
  IoLayersOutline,
  IoPeopleOutline,
  IoRefreshOutline,
  IoSparklesOutline,
  IoTimeOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { archiveClass, deleteClass, getClass, listLessons } from '../api';
import { Button, Card, Dialog, Empty, LinkButton, Loading, Notice, StatusChip, Tabs } from '../kit';
import { ATTAINMENT_LABELS, errorText } from '../lib';
import { studioPath } from '../shell/nav';
import s from '../styles/studio.module.css';
import { SubjectTile } from '../subjects';
import { formatUpdated } from '../plannerLib';
import type { ClassView, LessonSummary } from '../types';
import c from './ClassPage.module.css';

type Tab = 'overview' | 'pupils' | 'groups' | 'history';

/** Where the back link goes: the page that opened the class (the timetable passes its view), else Class Profiles. */
type Back = { to: string; label: string };

function backOf(state: unknown): Back {
  const back = (state as { back?: Partial<Back> } | null)?.back;
  if (back?.to?.startsWith(studioPath()) && back.label) return { to: back.to, label: back.label };
  return { to: studioPath('classes'), label: 'Class Profiles' };
}

export function ClassPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const back = backOf(useLocation().state);
  const [item, setItem] = useState<ClassView | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('overview');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lessons, setLessons] = useState<LessonSummary[] | null>(null);

  useEffect(() => {
    let live = true;
    getClass(id)
      .then((value) => {
        if (live) setItem(value);
      })
      .catch((err: unknown) => {
        if (live) setError(errorText(err, 'We could not load that class.'));
      });
    listLessons({ classId: id })
      .then((rows) => {
        if (live) setLessons(rows);
      })
      .catch(() => {
        if (live) setLessons([]);
      });
    return () => {
      live = false;
    };
  }, [id]);

  if (error && !item) return <Notice tone="error">{error}</Notice>;
  if (!item) return <Loading label="Loading class" lines={6} />;

  const toggleArchive = async () => {
    setBusy(true);
    try {
      setItem(await archiveClass(item.id, !item.archived));
    } catch (err) {
      setError(errorText(err, 'We could not change the class.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await deleteClass(item.id);
      navigate(studioPath('classes'));
    } catch (err) {
      setError(errorText(err, 'We could not delete the class.'));
      setBusy(false);
      setConfirmDelete(false);
    }
  };

  const tabs = [
    { key: 'overview' as const, label: 'Overview' },
    { key: 'pupils' as const, label: 'Pupils', count: item.pupils.length },
    { key: 'groups' as const, label: 'Support Groups', count: item.supportGroups.length },
    { key: 'history' as const, label: 'Lesson History', count: lessons?.length },
  ];

  return (
    <>
      <LinkButton to={back.to} variant="ghost" small icon={<IoArrowBack aria-hidden="true" />} className={c.back}>
        {back.label}
      </LinkButton>
      <header className={c.head}>
        <SubjectTile subject={item.subject} className={c.tile} />
        <div className={c.title}>
          <p className={s.eyebrow}>Class Profile</p>
          <h1 className={s.pageTitle}>{item.name}</h1>
          <p className={c.sub}>{[item.subject, item.yearGroup, item.curriculumName].filter(Boolean).join(' · ')}</p>
        </div>
        <div className={c.actions}>
          {!item.archived ? (
            <LinkButton to={`${studioPath('plan')}?classId=${item.id}`} variant="primary" icon={<IoSparklesOutline aria-hidden="true" />}>
              Plan a lesson
            </LinkButton>
          ) : null}
          <LinkButton to={studioPath(`classes/${item.id}/edit`)} variant="outline" icon={<IoCreateOutline aria-hidden="true" />}>
            Edit class
          </LinkButton>
          <Button variant="ghost" disabled={busy} onClick={toggleArchive} icon={item.archived ? <IoRefreshOutline aria-hidden="true" /> : <IoArchiveOutline aria-hidden="true" />}>
            {item.archived ? 'Restore' : 'Archive'}
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => setConfirmDelete(true)} icon={<IoTrashOutline aria-hidden="true" />}>
            Delete
          </Button>
        </div>
      </header>

      {error ? <div className={c.gap}><Notice tone="error">{error}</Notice></div> : null}
      {item.archived ? <div className={c.gap}><Notice>This class is archived. Restore it to plan lessons for it again.</Notice></div> : null}

      <ul className={c.stats} aria-label="Class at a glance">
        <li><IoPeopleOutline aria-hidden="true" /><span><strong>{item.pupilCount}</strong> pupils</span></li>
        <li><IoTimeOutline aria-hidden="true" /><span><strong>{item.duration}</strong> min lessons</span></li>
        <li><IoLayersOutline aria-hidden="true" /><span><strong>{item.supportGroups.length}</strong> support groups</span></li>
        <li><IoBookOutline aria-hidden="true" /><span><strong>{item.needs.length}</strong> learning needs</span></li>
      </ul>

      <Tabs label="Class sections" tabs={tabs} value={tab} onChange={setTab} />

      <div className={c.panel} role="tabpanel" aria-label={tabs.find((t) => t.key === tab)?.label}>
        {tab === 'overview' ? (
          <div className={c.grid}>
            <Card title="Learning profile">
              <dl className={c.list}>
                <dt>Overall attainment</dt>
                <dd>{item.attainment ? ATTAINMENT_LABELS[item.attainment] : 'Not set'}</dd>
                <dt>Learning needs</dt>
                <dd>
                  {item.needs.length ? (
                    <span className={c.chips}>{item.needs.map((need) => <span key={need} className={s.chipNeutral}>{need}</span>)}</span>
                  ) : (
                    'None recorded'
                  )}
                </dd>
              </dl>
            </Card>
            <Card title="Already learned">
              <p className={c.text}>{item.priorLearning || 'Nothing recorded yet. Add what the class has covered so lessons build on it.'}</p>
            </Card>
          </div>
        ) : null}

        {tab === 'pupils' ? (
          item.pupils.length ? (
            <Card>
              <table className={c.table}>
                <caption className={s.srOnly}>Pupils by code</caption>
                <thead>
                  <tr><th scope="col">Pupil code</th><th scope="col">Support groups</th><th scope="col">Note</th></tr>
                </thead>
                <tbody>
                  {item.pupils.map((pupil) => (
                    <tr key={pupil.code}>
                      <td><strong>{pupil.code}</strong></td>
                      <td>{pupil.groups.join(', ') || '—'}</td>
                      <td>{pupil.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className={c.private}>Visible only to you. Pupils are kept by code, never by name.</p>
            </Card>
          ) : (
            <Card><Empty icon={<IoPeopleOutline aria-hidden="true" />} title="No pupils added">Add pupils by code when you edit the class.</Empty></Card>
          )
        ) : null}

        {tab === 'groups' ? (
          item.supportGroups.length ? (
            <ul className={c.groups}>
              {item.supportGroups.map((group) => {
                const members = item.pupils.filter((pupil) => pupil.groups.includes(group.name)).map((pupil) => pupil.code);
                return (
                  <li key={group.name} className={c.group}>
                    <h2>{group.name}</h2>
                    <p>{group.strategy || 'No strategy recorded yet.'}</p>
                    <p className={c.members}>{members.length ? `Pupils: ${members.join(', ')}` : 'No pupils in this group yet.'}</p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Card><Empty icon={<IoLayersOutline aria-hidden="true" />} title="No support groups">Add groups such as EAL or Extension, and how you support them.</Empty></Card>
          )
        ) : null}

        {tab === 'history' ? (
          lessons && lessons.length > 0 ? (
            <Card>
              <ul className={c.history}>
                {lessons.map((lesson) => (
                  <li key={lesson.id} className={c.historyRow}>
                    <div>
                      <Link className={c.historyTitle} to={studioPath(`lessons/${lesson.id}/plan`)}>
                        {lesson.title}
                      </Link>
                      <p className={c.historyMeta}>{[lesson.date ? lesson.date.split('-').reverse().join('/') : '', `${lesson.duration} min`, `Updated ${formatUpdated(lesson.updatedAt)}`].filter(Boolean).join(' · ')}</p>
                    </div>
                    <StatusChip status={lesson.status} short />
                  </li>
                ))}
              </ul>
            </Card>
          ) : (
            <Card>
              <Empty
                icon={<IoBookOutline aria-hidden="true" />}
                title="No lessons yet"
                action={!item.archived ? <LinkButton to={`${studioPath('plan')}?classId=${item.id}`} variant="primary" icon={<IoSparklesOutline aria-hidden="true" />}>Plan a lesson</LinkButton> : undefined}
              >
                Lessons you plan for {item.name} appear here.
              </Empty>
            </Card>
          )
        ) : null}
      </div>

      <Dialog
        title={`Delete ${item.name}?`}
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>Keep class</Button>
            <Button variant="danger" disabled={busy} onClick={remove}>Delete class</Button>
          </>
        }
      >
        <p>The class profile, its pupil codes, support groups, timetable blocks and lesson plans are deleted for good. Archive it instead to keep them.</p>
      </Dialog>
    </>
  );
}

export default ClassPage;
