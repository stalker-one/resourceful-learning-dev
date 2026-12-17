import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  IoAddOutline,
  IoArchiveOutline,
  IoChatbubbleEllipsesOutline,
  IoCopyOutline,
  IoCreateOutline,
  IoDocumentTextOutline,
  IoDownloadOutline,
  IoEyeOutline,
  IoGitCompareOutline,
  IoRefreshOutline,
  IoSearchOutline,
  IoStar,
  IoStarOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { deleteLesson, duplicateLesson, listClasses, listLessons, patchLesson } from '../api';
import { DownloadDialog } from '../components/DownloadDialog';
import { AdaptDialog, DeleteLessonDialog } from '../components/LessonDialogs';
import { LessonTemplateView } from '../components/LessonTemplateView';
import { ReflectionDialog, type ReflectionTarget } from '../components/ReflectionDialog';
import { RowMenu, type RowMenuItem } from '../components/RowMenu';
import { Button, Card, Empty, LinkButton, Loading, Notice, PageHeader, StatusChip, Tabs } from '../kit';
import { errorText } from '../lib';
import {
  classOptions,
  LESSON_TABS,
  lessonDate,
  NO_FILTERS,
  optionsOf,
  SORTS,
  tabCounts,
  visibleLessons,
  type LessonFilters,
  type LessonSort,
  type LessonTab,
} from '../myLessonsLib';
import { formatUpdated } from '../plannerLib';
import { studioPath } from '../shell/nav';
import s from '../styles/studio.module.css';
import { SubjectTile } from '../subjects';
import type { ClassView, LessonSummary } from '../types';
import l from './MyLessons.module.css';

const planPath = (id: string) => studioPath(`lessons/${id}/plan`);

const EMPTY_TEXT: Record<LessonTab, string> = {
  all: 'Plan a lesson for one of your classes and it is saved here as you go.',
  draft: 'Lessons you have started but not marked ready appear here.',
  ready: 'Lessons you mark ready to teach appear here.',
  taught: 'Lessons you mark as taught appear here.',
  favourites: 'Star a lesson to keep it close at hand.',
  archived: 'Lessons you archive are kept here, out of your way.',
};

function LessonRow({ lesson, items, onFavourite }: { lesson: LessonSummary; items: RowMenuItem[]; onFavourite: () => void }) {
  return (
    <li className={l.row}>
      <button
        type="button"
        className={cx(l.star, lesson.favourite && l.starOn)}
        aria-pressed={lesson.favourite}
        aria-label={lesson.favourite ? `Remove ${lesson.title} from favourites` : `Add ${lesson.title} to favourites`}
        onClick={onFavourite}
      >
        {lesson.favourite ? <IoStar aria-hidden="true" /> : <IoStarOutline aria-hidden="true" />}
      </button>
      <div className={l.lesson}>
        <SubjectTile subject={lesson.subject} className={l.tile} />
        <div className={l.titleBlock}>
          <Link to={planPath(lesson.id)} className={l.title}>
            {lesson.title}
          </Link>
          <span className={l.sub}>{[lesson.topic !== lesson.title ? lesson.topic : '', `${lesson.duration} min`].filter(Boolean).join(' · ')}</span>
        </div>
      </div>
      <span className={l.cell} data-label="Class">
        {lesson.className || 'No class'}
        <span className={l.subInline}>{[lesson.subject, lesson.yearGroup].filter(Boolean).join(' · ')}</span>
      </span>
      <span className={l.cell} data-label="Date">
        {lessonDate(lesson.date)}
      </span>
      <span className={l.status}>
        <StatusChip status={lesson.status} short />
        {lesson.archived ? <span className={s.chipNeutral}>Archived</span> : null}
      </span>
      <span className={l.updated}>Updated {formatUpdated(lesson.updatedAt)}</span>
      <div className={l.menu}>
        <RowMenu label={`More actions for ${lesson.title}`} items={items} />
      </div>
    </li>
  );
}

export function MyLessonsPage() {
  const navigate = useNavigate();
  const [lessons, setLessons] = useState<LessonSummary[] | null>(null);
  const [classes, setClasses] = useState<ClassView[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [tab, setTab] = useState<LessonTab>('all');
  const [filters, setFilters] = useState<LessonFilters>(NO_FILTERS);
  const [adapting, setAdapting] = useState<LessonSummary | null>(null);
  const [deleting, setDeleting] = useState<LessonSummary | null>(null);
  const [downloading, setDownloading] = useState<LessonSummary | null>(null);
  const [viewing, setViewing] = useState<LessonSummary | null>(null);
  const [reflecting, setReflecting] = useState<ReflectionTarget | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all([listLessons({ view: 'all' }), listClasses('active')])
      .then(([rows, own]) => {
        if (!live) return;
        setLessons(rows);
        setClasses(own);
      })
      .catch((err: unknown) => {
        if (live) setError(errorText(err, 'We could not load your lessons.'));
      });
    return () => {
      live = false;
    };
  }, []);

  const replace = useCallback((next: LessonSummary) => {
    setLessons((current) => (current ? current.map((item) => (item.id === next.id ? { ...item, ...next } : item)) : current));
  }, []);

  const run = useCallback(async (work: () => Promise<void>, failure: string) => {
    setError('');
    setMessage('');
    try {
      await work();
    } catch (err) {
      setError(errorText(err, failure));
    }
  }, []);

  const set = <K extends keyof LessonFilters>(key: K, value: LessonFilters[K]) => setFilters((current) => ({ ...current, [key]: value }));

  const shown = useMemo(() => (lessons ? visibleLessons(lessons, tab, filters) : null), [lessons, tab, filters]);
  const counts = useMemo(() => (lessons ? tabCounts(lessons, filters) : null), [lessons, filters]);
  const subjects = useMemo(() => optionsOf(lessons ?? [], 'subject'), [lessons]);
  const years = useMemo(() => optionsOf(lessons ?? [], 'yearGroup'), [lessons]);
  const lessonClasses = useMemo(() => classOptions(lessons ?? []), [lessons]);
  const filtered = filters.query || filters.subject || filters.yearGroup || filters.classId;

  const favourite = (lesson: LessonSummary) =>
    run(async () => {
      replace({ ...lesson, favourite: !lesson.favourite });
      try {
        replace(await patchLesson(lesson.id, { favourite: !lesson.favourite }));
      } catch (err) {
        replace(lesson);
        throw err;
      }
    }, 'We could not update your favourites.');

  const itemsFor = (lesson: LessonSummary): RowMenuItem[] => {
    const items: RowMenuItem[] = [
      { key: 'edit', label: 'Edit', icon: <IoCreateOutline />, onSelect: () => navigate(planPath(lesson.id)) },
      {
        key: 'duplicate',
        label: 'Duplicate',
        icon: <IoCopyOutline />,
        onSelect: () =>
          run(async () => {
            const copy = await duplicateLesson(lesson.id);
            setLessons((current) => [copy, ...(current ?? [])]);
            setMessage(`“${copy.title}” is in your drafts.`);
          }, 'We could not duplicate this lesson.'),
      },
    ];
    if (lesson.hasPlan) {
      items.push(
        { key: 'adapt', label: 'Adapt for another class', icon: <IoGitCompareOutline />, onSelect: () => setAdapting(lesson) },
        { key: 'template', label: 'Template view', icon: <IoEyeOutline />, onSelect: () => setViewing(lesson) },
        {
          key: 'download',
          label: 'Download',
          icon: <IoDownloadOutline />,
          onSelect: () => {
            setError('');
            setMessage('');
            setDownloading(lesson);
          },
        },
        {
          key: 'reflect',
          label: lesson.evaluated ? 'Edit teaching feedback' : 'Record teaching feedback',
          icon: <IoChatbubbleEllipsesOutline />,
          onSelect: () => {
            setError('');
            setMessage('');
            setReflecting({ id: lesson.id, title: lesson.title, className: lesson.className });
          },
        },
      );
    }
    items.push(
      {
        key: 'favourite',
        label: lesson.favourite ? 'Remove from favourites' : 'Add to favourites',
        icon: lesson.favourite ? <IoStar /> : <IoStarOutline />,
        onSelect: () => favourite(lesson),
      },
      {
        key: 'archive',
        label: lesson.archived ? 'Restore' : 'Archive',
        icon: lesson.archived ? <IoRefreshOutline /> : <IoArchiveOutline />,
        onSelect: () =>
          run(async () => {
            replace(await patchLesson(lesson.id, { archived: !lesson.archived }));
            setMessage(lesson.archived ? `“${lesson.title}” is back in your lessons.` : `“${lesson.title}” is archived.`);
          }, 'We could not update this lesson.'),
      },
      { key: 'delete', label: 'Delete', icon: <IoTrashOutline />, danger: true, onSelect: () => setDeleting(lesson) },
    );
    return items;
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    await run(async () => {
      await deleteLesson(deleting.id);
      setLessons((current) => (current ?? []).filter((item) => item.id !== deleting.id));
      setMessage(`“${deleting.title}” is deleted.`);
    }, 'We could not delete this lesson.');
    setBusy(false);
    setDeleting(null);
  };

  const tabs = LESSON_TABS.map((item) => ({ ...item, count: counts?.[item.key] }));

  return (
    <>
      <PageHeader
        icon={<IoDocumentTextOutline />}
        eyebrow="Planning"
        title="My Lessons"
        subtitle="Find, organise and reuse every lesson you plan."
        actions={
          <LinkButton to={studioPath('plan')} icon={<IoAddOutline aria-hidden="true" />}>
            Plan a lesson
          </LinkButton>
        }
      />

      <div className={l.filters} role="search" aria-label="Filter lessons">
        <label className={l.search}>
          <IoSearchOutline aria-hidden="true" />
          <span className={s.srOnly}>Search lessons</span>
          <input
            type="search"
            className={s.input}
            placeholder="Search lessons"
            value={filters.query}
            onChange={(e) => set('query', e.target.value)}
          />
        </label>
        <label className={l.filter}>
          <span>Subject</span>
          <select className={s.select} value={filters.subject} onChange={(e) => set('subject', e.target.value)}>
            <option value="">All subjects</option>
            {subjects.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className={l.filter}>
          <span>Year group</span>
          <select className={s.select} value={filters.yearGroup} onChange={(e) => set('yearGroup', e.target.value)}>
            <option value="">All year groups</option>
            {years.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className={l.filter}>
          <span>Class</span>
          <select className={s.select} value={filters.classId} onChange={(e) => set('classId', e.target.value)}>
            <option value="">All classes</option>
            {lessonClasses.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className={l.filter}>
          <span>Sort</span>
          <select className={s.select} value={filters.sort} onChange={(e) => set('sort', e.target.value as LessonSort)}>
            {SORTS.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className={l.tabs}>
        <Tabs label="Lessons by status" tabs={tabs} value={tab} onChange={setTab} />
      </div>

      {error ? <Notice tone="error">{error}</Notice> : null}
      <p className={message ? l.message : s.srOnly} role="status">
        {message}
      </p>

      {!error && !shown ? <Loading label="Loading lessons" lines={5} /> : null}
      {shown && shown.length === 0 ? (
        <Card>
          <Empty
            icon={<IoDocumentTextOutline aria-hidden="true" />}
            title={filtered ? 'No lessons match these filters' : tab === 'all' ? 'No lessons yet' : `No ${LESSON_TABS.find((t) => t.key === tab)?.label.toLowerCase()} lessons`}
            action={
              filtered ? (
                <Button variant="outline" onClick={() => setFilters({ ...NO_FILTERS, sort: filters.sort })}>
                  Clear filters
                </Button>
              ) : tab === 'all' ? (
                <LinkButton to={studioPath('plan')} icon={<IoAddOutline aria-hidden="true" />}>
                  Plan a lesson
                </LinkButton>
              ) : undefined
            }
          >
            {filtered ? 'Try another search, or clear the filters to see all your lessons.' : EMPTY_TEXT[tab]}
          </Empty>
        </Card>
      ) : null}
      {shown && shown.length > 0 ? (
        <div className={l.table}>
          <div className={l.head} aria-hidden="true">
            <span />
            <span>Lesson</span>
            <span>Class</span>
            <span>Date</span>
            <span>Status</span>
            <span>Updated</span>
            <span />
          </div>
          <ul className={l.list} aria-label="Lessons">
            {shown.map((lesson) => (
              <LessonRow key={lesson.id} lesson={lesson} items={itemsFor(lesson)} onFavourite={() => favourite(lesson)} />
            ))}
          </ul>
        </div>
      ) : null}

      <ReflectionDialog
        lesson={reflecting}
        onClose={() => setReflecting(null)}
        onSaved={(row) => {
          setReflecting(null);
          replace(row);
          setMessage(`Reflection saved for “${row.title}”.`);
        }}
      />

      <LessonTemplateView
        lesson={viewing}
        onClose={() => setViewing(null)}
        onDownload={() => {
          setDownloading(viewing);
          setViewing(null);
        }}
      />

      <DownloadDialog
        lesson={downloading}
        onClose={() => setDownloading(null)}
        onDone={(done) => {
          setDownloading(null);
          setMessage(done);
        }}
      />

      <AdaptDialog
        lesson={adapting}
        classes={classes}
        onClose={() => setAdapting(null)}
        onAdapted={(adapted) => {
          setAdapting(null);
          navigate(planPath(adapted.id));
        }}
      />

      <DeleteLessonDialog lesson={deleting} busy={busy} onCancel={() => setDeleting(null)} onConfirm={confirmDelete} />
    </>
  );
}

export default MyLessonsPage;
