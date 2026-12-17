import { useMemo, useState } from 'react';
import {
  IoAdd,
  IoArrowBack,
  IoCalendarOutline,
  IoCopyOutline,
  IoCreateOutline,
  IoDocumentText,
  IoEllipsisHorizontal,
  IoFlash,
  IoGrid,
  IoLayers,
  IoPeople,
  IoRefreshOutline,
  IoRocket,
  IoSearchOutline,
  IoSparkles,
  IoTime,
  IoTimeOutline,
  IoTrashOutline,
  IoChevronBack,
  IoChevronForward,
  IoFlagOutline,
} from 'react-icons/io5';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { Button, Drawer, Input, Modal, cx, useToast } from '../../../ui';
import {
  deleteClassroom,
  fetchClassroomRoster,
  listTeacherClassrooms,
  renameClassroom,
  resetClassroomCode,
  type ClassroomRosterStudent,
} from '../../classrooms/api';
import { useSession } from '../../../core/session';
import { fetchTeacherOverview, listTeacherWorksheets } from '../api';
import { canOpen, dueLabel, statusOf, TYPE_LABEL, type HomeworkType } from '../homework';
import { homeworkKey, useClassHomework } from '../hooks';
import { AssignHomeworkFlow } from './AssignHomeworkFlow';
import { CreateClassModal } from './CreateClassModal';
import { HomeworkDetailDrawer, StudentHomeworkSection } from './FollowUp';
import { HomeworkPanel } from './HomeworkPanel';
import { LessonResources } from './LessonResources';
import styles from './TeacherHub.module.css';
import cls from './ClassView.module.css';

const keys = {
  list: ['teacher', 'classrooms'] as const,
  roster: (id: string) => ['teacher', 'classrooms', id, 'roster'] as const,
  sheets: ['teacher', 'worksheets'] as const,
};

type ClassView = 'students' | 'homework' | 'resources';

/** Students per page in the class table. */
const PAGE_SIZE = 8;

/** How many avatar colours there are (`.avatar0` … in the stylesheet). */
const AVATAR_TONES = 8;

const TYPE_ICON: Record<HomeworkType, typeof IoDocumentText> = {
  worksheet: IoDocumentText,
  'past-paper': IoLayers,
  'skills-quest': IoRocket,
  flashcards: IoFlash,
  custom: IoFlagOutline,
};

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}

/** A colour picked from the name, so a student always gets the same one. */
function toneOf(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % AVATAR_TONES;
}

function formatMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** A short student name for the table: "Ayaan Khan" → "Ayaan K.". */
function shortName(name: string): string {
  const [first, ...rest] = name.trim().split(/\s+/);
  const last = rest.pop();
  return last ? `${first} ${last[0]!.toUpperCase()}.` : first || name;
}

async function copyText(text: string) {
  await navigator.clipboard.writeText(text);
}

export function ClassroomsPanel({
  autoOpenCreate = false,
  onCreateClosed,
  onBack,
}: {
  autoOpenCreate?: boolean;
  onCreateClosed?: () => void;
  /** "← Your classes": back to the teacher home. */
  onBack?: () => void;
} = {}) {
  const toast = useToast();
  const { user } = useSession();
  const client = useQueryClient();
  const [selectedId, setSelectedId] = useState('');
  const [showCreate, setShowCreate] = useState(autoOpenCreate);
  const [view, setView] = useState<ClassView>('students');
  const [assignOpen, setAssignOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'attention'>('all');
  const [checked, setChecked] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [drawerId, setDrawerId] = useState('');
  /** The homework task open in the follow-up drawer (#1192). */
  const [openHomeworkId, setOpenHomeworkId] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const classrooms = useQuery({ queryKey: keys.list, queryFn: listTeacherClassrooms });
  const activeId = selectedId || classrooms.data?.[0]?.id || '';
  const active = classrooms.data?.find((c) => c.id === activeId);

  const roster = useQuery({
    queryKey: keys.roster(activeId),
    queryFn: () => fetchClassroomRoster(activeId),
    enabled: Boolean(activeId),
  });
  const overview = useQuery({ queryKey: ['teacher', 'overview'], queryFn: fetchTeacherOverview });
  const sheets = useQuery({ queryKey: keys.sheets, queryFn: listTeacherWorksheets, enabled: Boolean(activeId) });

  const closeCreate = () => {
    setShowCreate(false);
    onCreateClosed?.();
  };

  const resetCode = useMutation({
    mutationFn: () => resetClassroomCode(activeId),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: keys.list });
      client.invalidateQueries({ queryKey: keys.roster(activeId) });
      toast.success('New class code generated.');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const rename = useMutation({
    mutationFn: (name: string) => renameClassroom(activeId, name),
    onSuccess: (room) => {
      client.invalidateQueries({ queryKey: keys.list });
      client.invalidateQueries({ queryKey: keys.roster(activeId) });
      client.invalidateQueries({ queryKey: ['teacher', 'overview'] });
      setEditingName(false);
      toast.success(`Class renamed to “${room.name}”.`);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const remove = useMutation({
    mutationFn: () => deleteClassroom(activeId),
    onSuccess: () => {
      const gone = activeId;
      setConfirmDelete(false);
      setSelectedId('');
      setChecked([]);
      client.invalidateQueries({ queryKey: keys.list });
      client.invalidateQueries({ queryKey: keys.roster(gone) });
      client.invalidateQueries({ queryKey: ['teacher', 'overview'] });
      toast.success('Class deleted.');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const students = useMemo(() => roster.data?.students ?? [], [roster.data]);
  const studentIds = useMemo(() => students.map((s) => s.id), [students]);
  const homework = useClassHomework(activeId, studentIds, sheets.data);
  const upcoming = useMemo(() => {
    const now = new Date();
    return homework.items
      .filter((item) => statusOf(item, now) !== 'completed')
      .sort((a, b) => (a.dueAt ?? '9999').localeCompare(b.dueAt ?? '9999'));
  }, [homework.items]);
  const maxStudents = active?.maxStudents ?? 30;
  const linked = roster.data ? students.length : (active?.studentCount ?? 0);
  const statsById = new Map((overview.data?.students ?? []).map((s) => [s.id, s]));

  // Before the homework endpoint answers, a student's tally is the worksheets set for them.
  const sheetTally = useMemo(() => {
    const map = new Map<string, number>();
    for (const sheet of sheets.data ?? []) for (const row of sheet.assignments) map.set(row.studentId, (map.get(row.studentId) ?? 0) + 1);
    return map;
  }, [sheets.data]);
  const tallyOf = (id: string) => homework.tally.get(id) ?? { id, assigned: sheetTally.get(id) ?? 0, done: 0 };

  const weekMinutes = students.reduce((sum, s) => sum + (statsById.get(s.id)?.minutesThisWeek ?? 0), 0);
  const totals = students.reduce(
    (acc, s) => {
      const t = tallyOf(s.id);
      return { assigned: acc.assigned + t.assigned, done: acc.done + t.done };
    },
    { assigned: 0, done: 0 },
  );

  const visible = students.filter((s) => {
    const q = search.trim().toLowerCase();
    if (q && !s.name.toLowerCase().includes(q) && !s.email.toLowerCase().includes(q)) return false;
    if (filter === 'attention' && statsById.get(s.id)?.status !== 'needs_support') return false;
    return true;
  });
  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const pageRows = visible.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const viewing = students.find((s) => s.id === drawerId) ?? null;
  const viewingStats = viewing ? statsById.get(viewing.id) : undefined;

  const toggleAll = () => {
    if (pageRows.every((s) => checked.includes(s.id))) setChecked((cur) => cur.filter((id) => !pageRows.some((s) => s.id === id)));
    else setChecked((cur) => [...new Set([...cur, ...pageRows.map((s) => s.id)])]);
  };
  const toggleOne = (id: string) => setChecked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const rooms = classrooms.data ?? [];

  return (
    <section className={cls.wrap} aria-labelledby="teacher-class-title">
      <div className={cls.topBar}>
        {onBack ? (
          <button type="button" className={cls.back} onClick={onBack}>
            <IoArrowBack aria-hidden /> Your classes
          </button>
        ) : (
          <h2 id="teacher-class-title" className={cls.back}>
            Your classes
          </h2>
        )}
        <Button type="button" className={cls.ctaPrimary} leadingIcon={<IoAdd aria-hidden />} onClick={() => setShowCreate(true)}>
          Create a class
        </Button>
      </div>

      {onBack ? <h2 id="teacher-class-title" className={cls.srOnly}>Your classes</h2> : null}

      {classrooms.isLoading && <AppLoadingScreen variant="section" />}

      {!classrooms.isLoading && rooms.length === 0 && (
        <div className={cls.noClasses}>
          <img src="/images/portals/empty-workspace.png" alt="" aria-hidden />
          <h3>Your classroom starts here.</h3>
          <p>Create a class and share its code with your students to start assigning work and tracking progress.</p>
          <Button type="button" className={cls.ctaPrimary} leadingIcon={<IoAdd aria-hidden />} onClick={() => setShowCreate(true)}>
            Create Class
          </Button>
        </div>
      )}

      {rooms.length > 0 && active && (
        <>
          {rooms.length > 1 && (
            <div className={cls.classChips} role="tablist" aria-label="Your classes">
              {rooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  role="tab"
                  aria-selected={room.id === activeId}
                  className={cx(cls.classChip, room.id === activeId && cls.classChipOn)}
                  onClick={() => {
                    setSelectedId(room.id);
                    setChecked([]);
                    setPage(1);
                  }}
                >
                  {room.name}
                </button>
              ))}
            </div>
          )}

          <div className={cls.layout}>
            <div className={cls.main}>
              <header className={cls.classHead}>
                <span className={cls.classIcon} aria-hidden>
                  <IoGrid />
                </span>
                <div className={cls.classHeadCopy}>
                  {editingName ? (
                    <form
                      className={styles.renameForm}
                      onSubmit={(event) => {
                        event.preventDefault();
                        const name = draftName.trim();
                        if (!name || name === active.name) {
                          setEditingName(false);
                          return;
                        }
                        rename.mutate(name);
                      }}
                    >
                      <Input label="Class name" labelHidden value={draftName} onChange={(e) => setDraftName(e.target.value)} autoFocus />
                      <Button type="submit" size="sm" loading={rename.isPending}>Save</Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setEditingName(false)}>
                        Cancel
                      </Button>
                    </form>
                  ) : (
                    <div className={cls.classTitleRow}>
                      <h3 className={cls.classTitle}>{active.name}</h3>
                      <button
                        type="button"
                        className={cls.inlineAction}
                        aria-label={`Rename ${active.name}`}
                        onClick={() => {
                          setDraftName(active.name);
                          setEditingName(true);
                        }}
                      >
                        <IoCreateOutline aria-hidden /> Rename
                      </button>
                      <button type="button" className={cls.inlineAction} aria-label={`Delete ${active.name}`} onClick={() => setConfirmDelete(true)}>
                        <IoTrashOutline aria-hidden /> Delete
                      </button>
                    </div>
                  )}
                  <p className={cls.classMeta}>
                    {[`${linked} students`, active.subject, active.yearGroup, user?.name].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </header>

              <div className={cls.subTabs} role="tablist" aria-label="Class sections">
                {(['students', 'homework', 'resources'] as ClassView[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={view === key}
                    className={cx(cls.subTab, view === key && cls.subTabOn)}
                    onClick={() => setView(key)}
                  >
                    {key === 'students' ? 'Students' : key === 'homework' ? 'Homework' : 'Resources'}
                  </button>
                ))}
              </div>

              <ul className={cls.tiles}>
                <li className={cx(cls.tile, cls.tileBlue)}>
                  <span className={cls.tileIcon} aria-hidden>
                    <IoPeople />
                  </span>
                  <span>
                    <span className={cls.tileLabel}>Students</span>
                    <strong className={cls.tileValue}>{linked}</strong>
                  </span>
                </li>
                <li className={cx(cls.tile, cls.tileViolet)}>
                  <span className={cls.tileIcon} aria-hidden>
                    <IoTime />
                  </span>
                  <span>
                    <span className={cls.tileLabel}>Study time (this week)</span>
                    <strong className={cls.tileValue}>{formatMinutes(weekMinutes)}</strong>
                  </span>
                </li>
                <li className={cx(cls.tile, cls.tileOrange)}>
                  <span className={cls.tileIcon} aria-hidden>
                    <IoFlagOutline />
                  </span>
                  <span>
                    <span className={cls.tileLabel}>Homework completion</span>
                    <strong className={cls.tileValue}>
                      {totals.done} / {totals.assigned}
                    </strong>
                  </span>
                </li>
              </ul>

              {view === 'students' && (
                <div className={cls.tableCard}>
                  <div className={cls.toolbar}>
                    <p className={cls.count}>Students ({students.length})</p>
                    <label className={cls.search}>
                      <IoSearchOutline aria-hidden />
                      <input
                        type="search"
                        value={search}
                        aria-label="Search students"
                        placeholder="Search students…"
                        onChange={(e) => {
                          setSearch(e.target.value);
                          setPage(1);
                        }}
                      />
                    </label>
                    <div className={cls.filters}>
                      <button type="button" className={cx(cls.filter, filter === 'all' && cls.filterOn)} onClick={() => { setFilter('all'); setPage(1); }}>
                        All students
                      </button>
                      <button
                        type="button"
                        className={cx(cls.filter, cls.filterWarn, filter === 'attention' && cls.filterWarnOn)}
                        onClick={() => { setFilter('attention'); setPage(1); }}
                      >
                        Needs attention
                      </button>
                    </div>
                  </div>

                  {roster.isLoading && <AppLoadingScreen variant="section" />}
                  {!roster.isLoading && students.length === 0 && (
                    <p className={cls.emptyRow}>No students yet. Share your class code so they can join.</p>
                  )}
                  {!roster.isLoading && students.length > 0 && visible.length === 0 && (
                    <p className={cls.emptyRow}>No students match that.</p>
                  )}
                  {pageRows.length > 0 && (
                    <div className={cls.tableWrap}>
                      <table className={cls.table}>
                        <thead>
                          <tr>
                            <th>
                              <input
                                type="checkbox"
                                aria-label="Select all students"
                                checked={pageRows.every((s) => checked.includes(s.id))}
                                onChange={toggleAll}
                              />
                            </th>
                            <th>Student</th>
                            <th>Study time (this week)</th>
                            <th>Homework</th>
                            <th>Progress</th>
                            <th>
                              <span className={cls.srOnly}>Actions</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {pageRows.map((student: ClassroomRosterStudent) => {
                            const stats = statsById.get(student.id);
                            const t = tallyOf(student.id);
                            const pct = t.assigned ? Math.round((t.done / t.assigned) * 100) : 0;
                            const hwTone = !t.assigned ? cls.hwNone : t.done >= t.assigned ? cls.hwDone : t.done === 0 ? cls.hwBehind : cls.hwPart;
                            return (
                              <tr key={student.id}>
                                <td>
                                  <input
                                    type="checkbox"
                                    aria-label={`Select ${student.name}`}
                                    checked={checked.includes(student.id)}
                                    onChange={() => toggleOne(student.id)}
                                  />
                                </td>
                                <td>
                                  <span className={cls.nameCell}>
                                    <span className={cx(cls.avatar, cls[`avatar${toneOf(student.name)}`])} aria-hidden>
                                      {initials(student.name)}
                                    </span>
                                    <button
                                      type="button"
                                      className={cx(cls.name, cls.nameButton)}
                                      title={`${student.name}: homework, results and study time`}
                                      onClick={() => setDrawerId(student.id)}
                                    >
                                      {shortName(student.name)}
                                    </button>
                                  </span>
                                </td>
                                <td>
                                  <span className={cls.time}>
                                    <IoTimeOutline aria-hidden /> {formatMinutes(stats?.minutesThisWeek ?? 0)}
                                  </span>
                                </td>
                                <td>
                                  <span className={cx(cls.hwBadge, hwTone)}>
                                    {t.done} / {t.assigned}
                                  </span>
                                </td>
                                <td>
                                  <span className={cls.progress}>
                                    <progress className={cls.bar} value={pct} max={100} aria-label={`${student.name}: ${pct}% of homework done`} />
                                    <span className={cls.pct}>{pct}%</span>
                                  </span>
                                </td>
                                <td>
                                  <button type="button" className={cls.more} aria-label={`More about ${student.name}`} onClick={() => setDrawerId(student.id)}>
                                    <IoEllipsisHorizontal aria-hidden />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {visible.length > 0 && (
                    <div className={cls.pager}>
                      <span>
                        Showing {pageRows.length} of {visible.length} students
                      </span>
                      {pages > 1 && (
                        <nav className={cls.pages} aria-label="Pages">
                          <button type="button" aria-label="Previous page" disabled={current === 1} onClick={() => setPage(current - 1)}>
                            <IoChevronBack aria-hidden />
                          </button>
                          {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                            <button key={n} type="button" className={cx(n === current && cls.pageOn)} aria-current={n === current ? 'page' : undefined} onClick={() => setPage(n)}>
                              {n}
                            </button>
                          ))}
                          <button type="button" aria-label="Next page" disabled={current === pages} onClick={() => setPage(current + 1)}>
                            <IoChevronForward aria-hidden />
                          </button>
                        </nav>
                      )}
                    </div>
                  )}
                </div>
              )}

              {view === 'homework' && (
                <HomeworkPanel items={homework.items} loading={homework.loading} onAssign={() => setAssignOpen(true)} onOpen={setOpenHomeworkId} />
              )}

              {view === 'resources' && <LessonResources />}
            </div>

            <aside className={cls.side}>
              <div className={cls.sideCard}>
                <h3 className={cls.sideTitle}>Class code</h3>
                <p className={cls.code}>{active.code}</p>
                <p className={cls.sideLead}>Share this code with your students to join the class.</p>
                <button type="button" className={cls.sideAction} onClick={() => copyText(active.code).then(() => toast.success('Code copied.'))}>
                  <IoCopyOutline aria-hidden /> Copy
                </button>
                <button type="button" className={cls.sideAction} disabled={resetCode.isPending} onClick={() => resetCode.mutate()}>
                  <IoRefreshOutline aria-hidden /> {resetCode.isPending ? 'Generating…' : 'Regenerate code'}
                </button>
                <p className={cls.linked}>
                  Linked students: {linked} / {maxStudents}
                </p>
              </div>

              <div className={cls.sideCard}>
                <h3 className={cls.sideTitle}>Upcoming homework</h3>
                {upcoming.length === 0 ? (
                  <div className={cls.nothingDue}>
                    <span className={cls.calendarArt} aria-hidden>
                      <IoSparkles className={cls.calSparkA} />
                      <IoSparkles className={cls.calSparkB} />
                      <span className={cls.calendarTile}>
                        <IoCalendarOutline />
                      </span>
                    </span>
                    <p>Nothing due yet.</p>
                  </div>
                ) : (
                  <ul className={cls.dueList}>
                    {upcoming.slice(0, 4).map((item) => {
                      const due = dueLabel(item.dueAt);
                      const Icon = TYPE_ICON[item.type] ?? IoDocumentText;
                      const done = item.progress?.completed ?? 0;
                      const total = item.progress?.total ?? item.assignedTo.count;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            className={cx(cls.dueRow, cls.dueOpen)}
                            disabled={!canOpen(item)}
                            title={canOpen(item) ? 'See who it was set for and their results' : undefined}
                            onClick={() => setOpenHomeworkId(item.id)}
                          >
                            <span className={cx(cls.dueIcon, cls[`due-${item.type}`])} aria-hidden>
                              <Icon />
                            </span>
                            <span className={cls.dueCopy}>
                              <strong>{item.title}</strong>
                              <span>
                                {TYPE_LABEL[item.type]}
                                {due.relative ? ` · ${due.relative}` : ` · ${due.date}`}
                              </span>
                            </span>
                            {item.progress ? <span className={cls.dueCount}>{done}/{total}</span> : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <Button type="button" block className={cls.ctaPrimary} leadingIcon={<IoAdd aria-hidden />} onClick={() => setAssignOpen(true)}>
                  Assign Homework
                </Button>
              </div>
            </aside>
          </div>
        </>
      )}

      <CreateClassModal
        open={showCreate}
        onClose={closeCreate}
        onCreated={(room) => {
          setSelectedId(room.id);
          setPage(1);
        }}
      />

      {assignOpen && (
        <AssignHomeworkFlow
          open={assignOpen}
          onClose={() => setAssignOpen(false)}
          classes={rooms}
          initialClassId={active?.id}
          preselectedIds={checked}
          onAssigned={(count, title) => {
            client.invalidateQueries({ queryKey: keys.sheets });
            for (const room of rooms) client.invalidateQueries({ queryKey: homeworkKey(room.id) });
            toast.success(`Assigned “${title}” to ${count} student${count === 1 ? '' : 's'}.`);
          }}
        />
      )}

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this class?"
        description={
          active ? `“${active.name}” will be removed. Students stay on the platform but leave this class. This cannot be undone.` : undefined
        }
      >
        <div className={styles.deleteActions}>
          <Button type="button" variant="ghost" onClick={() => setConfirmDelete(false)}>
            Cancel
          </Button>
          <Button type="button" loading={remove.isPending} onClick={() => remove.mutate()}>
            Delete class
          </Button>
        </div>
      </Modal>

      <Drawer open={Boolean(viewing)} onClose={() => setDrawerId('')} title={viewing?.name ?? 'Student'} description={viewing?.yearGroup || 'Year group not set'}>
        {viewing && (
          <div className={styles.drawerStats}>
            <p>
              <strong>{viewingStats?.tasksCompletedThisWeek ?? 0}</strong> activities this week
            </p>
            <p className={viewingStats?.status === 'needs_support' ? styles.badgeWarn : styles.badgeOk}>
              {viewingStats?.status === 'needs_support' ? 'Needs support' : 'On track'}
            </p>
            <StudentHomeworkSection
              classroomId={activeId}
              studentId={viewing.id}
              onOpenHomework={(id) => {
                setDrawerId('');
                setOpenHomeworkId(id);
              }}
            />
            <Button
              type="button"
              className={cls.ctaPrimary}
              onClick={() => {
                setChecked([viewing.id]);
                setDrawerId('');
                setAssignOpen(true);
              }}
            >
              Assign to this student
            </Button>
          </div>
        )}
      </Drawer>

      {openHomeworkId ? (
        <HomeworkDetailDrawer
          homeworkId={openHomeworkId}
          onClose={() => setOpenHomeworkId('')}
          onOpenStudent={(id) => {
            setOpenHomeworkId('');
            setDrawerId(id);
          }}
        />
      ) : null}
    </section>
  );
}
