import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  IoAddOutline,
  IoBookOutline,
  IoCalendarOutline,
  IoCheckmarkCircle,
  IoColorPaletteOutline,
  IoChatbubbleEllipsesOutline,
  IoChevronBack,
  IoChevronForward,
  IoClose,
  IoCreateOutline,
  IoGridOutline,
  IoLocationOutline,
  IoPeopleOutline,
  IoPlayOutline,
  IoSparklesOutline,
  IoTimeOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import { useSearchParams } from 'react-router-dom';
import { cx } from '../../../ui/cx';
import { deleteSlot, getDayLayout, getTimetable, listClasses, listSlots } from '../api';
import { ColoursPanel } from '../components/ColoursPanel';
import { DayLayoutDialog } from '../components/DayLayoutDialog';
import { ReflectionDialog, type ReflectionTarget } from '../components/ReflectionDialog';
import { SlotDialog } from '../components/SlotDialog';
import c from '../components/TimetableColours.module.css';
import { Button, Card, Dialog, Empty, LinkButton, Loading, Notice, PageHeader, StatusChip, Tabs } from '../kit';
import { errorText } from '../lib';
import { studioPath } from '../shell/nav';
import { useStudio } from '../shell/studioState';
import s from '../styles/studio.module.css';
import { SubjectTile } from '../subjects';
import {
  KIND_LABELS,
  addDays,
  buildWeekGrid,
  byDate,
  dayLabel,
  dayName,
  isoDay,
  lengthLabel,
  nowIn,
  rangeLabel,
  visibleDays,
  weekStart,
  type LessonPeriod,
} from '../timetableGrid';
import { colourOf, loadColours, saveColours, type ColourRules } from '../timetableColours';
import type { ClassView, DayLayout, LessonStatus, Occurrence, SlotView } from '../types';
import t from './Timetable.module.css';

type View = 'day' | 'week' | 'list';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isView = (value: string | null): value is View => value === 'day' || value === 'week' || value === 'list';

const VIEWS: Array<{ key: View; label: string }> = [
  { key: 'day', label: 'Day' },
  { key: 'week', label: 'Week' },
  { key: 'list', label: 'List' },
];

/** The colours in use: saved, or the panel's live preview (#1285). */
const ColoursContext = createContext<ColourRules>({});

function blockClass(item: Occurrence, rules: ColourRules): string {
  if (item.kind !== 'lesson') return t.blockOther;
  const colour = colourOf(item, rules);
  return cx(c.tinted, c[`hue_${colour.hue}`], c[`shade_${colour.shade}`]);
}

/** White until the lesson is planned, green once it is ready (#1285). */
function PlanPill({ status }: { status: LessonStatus | null }) {
  if (status === 'ready' || status === 'taught') {
    return (
      <span className={cx(t.pill, t.pillReady)}>
        <IoCheckmarkCircle aria-hidden="true" />
        {status === 'ready' ? 'Ready' : 'Taught'}
      </span>
    );
  }
  return <span className={t.pill}>{status === 'draft' ? 'Draft' : 'Needs planning'}</span>;
}

function BlockButton({ item, selected, onSelect, compact = false }: { item: Occurrence; selected: boolean; onSelect: (item: Occurrence) => void; compact?: boolean }) {
  const rules = useContext(ColoursContext);
  const lesson = item.kind === 'lesson';
  const heading = lesson ? [item.subject, item.className].filter(Boolean).join(' · ') || item.title : item.title;
  return (
    <button
      type="button"
      className={cx(t.block, blockClass(item, rules), selected && t.blockOn, compact && t.blockCompact)}
      aria-pressed={selected}
      onClick={() => onSelect(item)}
    >
      <span className={t.blockTitle}>{heading}</span>
      <span className={t.blockMeta}>
        {item.start}–{item.end}
        {item.room ? ` · ${item.room}` : ''}
      </span>
      {lesson && item.classId ? <PlanPill status={item.status} /> : item.status ? <StatusChip status={item.status} short /> : null}
    </button>
  );
}

/** One day as a list, with the now line between what has happened and what is next. */
function DayAgenda({ items, nowTime, selectedKey, onSelect }: { items: Occurrence[]; nowTime?: string; selectedKey: string; onSelect: (item: Occurrence) => void }) {
  if (!items.length) return <p className={t.quiet}>Nothing on the timetable this day.</p>;
  const rows: ReactNode[] = [];
  let lineDrawn = nowTime === undefined;
  const line = () => (
    <li key="now" className={t.nowItem}>
      <span>Now {nowTime}</span>
    </li>
  );
  for (const item of items) {
    if (!lineDrawn && nowTime !== undefined && item.start > nowTime) {
      rows.push(line());
      lineDrawn = true;
    }
    rows.push(
      <li key={item.key} className={t.agendaRow}>
        <span className={t.agendaTime}>
          <strong>{item.start}</strong>
          <span>{item.end}</span>
        </span>
        <BlockButton item={item} selected={item.key === selectedKey} onSelect={onSelect} />
      </li>,
    );
  }
  if (!lineDrawn) rows.push(line());
  return <ol className={t.agenda}>{rows}</ol>;
}

type WeekTableProps = {
  items: Occurrence[];
  days: string[];
  now: { date: string; time: string };
  selectedKey: string;
  onSelect: (item: Occurrence) => void;
  /** The school day (#1268): its periods and break bands. */
  layout: DayLayout | null;
  /** "+" in an empty period: add a lesson there. */
  onAdd: (date: string, period: LessonPeriod) => void;
};

function WeekTable({ items, days, now, selectedKey, onSelect, layout, onAdd }: WeekTableProps) {
  const rows = useMemo(() => buildWeekGrid(items, days, now, layout), [items, days, now, layout]);
  return (
    <div className={t.tableWrap}>
      <table className={t.week}>
        <caption className={s.srOnly}>Week timetable</caption>
        <thead>
          <tr>
            <th scope="col" className={t.timeHead}><span className={s.srOnly}>Time</span></th>
            {days.map((date) => (
              <th key={date} scope="col" className={cx(date === now.date && t.todayHead)} aria-current={date === now.date ? 'date' : undefined}>
                {dayLabel(date)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.start} className={cx(row.now && t.nowRow, row.band && t.bandRow)}>
              <th scope="row" className={t.timeCell}>
                {row.period ? <span className={t.periodLabel}>{row.period}</span> : null}
                {row.now ? <span className={t.nowLabel}>Now {row.start}</span> : row.start}
              </th>
              {row.band ? (
                <td colSpan={days.length} className={cx(t.band, row.band.kind === 'lunch' && t.bandLunch)}>
                  {row.bandStart ? `${row.band.label} (${row.band.minutes} minutes)` : null}
                </td>
              ) : null}
              {row.band ? null : row.cells.map((cell, column) => {
                if (cell.kind === 'covered') return null;
                const date = days[column] ?? '';
                if (cell.kind === 'free') {
                  const period = cell.period;
                  return (
                    <td key={date} className={cx(t.free, date === now.date && t.todayCol)}>
                      {period ? (
                        <button
                          type="button"
                          className={t.addCell}
                          aria-label={`Add a lesson on ${dayLabel(date, true)}, ${period.label} ${period.start}–${period.end}`}
                          onClick={() => onAdd(date, period)}
                        >
                          <span className={t.addHint}>
                            <IoAddOutline aria-hidden="true" /> Add
                          </span>
                        </button>
                      ) : null}
                    </td>
                  );
                }
                return (
                  <td key={date} rowSpan={cell.span} className={cx(t.slotCell, date === now.date && t.todayCol)}>
                    <div className={t.cluster}>
                      {cell.items.map((item) => (
                        <BlockButton key={item.key} item={item} selected={item.key === selectedKey} onSelect={onSelect} compact={cell.items.length > 1} />
                      ))}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** What the teacher can do next with this lesson, by its status (slide 27). */
function LessonActions({ item, onReflect }: { item: Occurrence; onReflect: () => void }) {
  if (item.kind !== 'lesson' || !item.classId) return null;
  if (!item.lessonId) {
    const query = new URLSearchParams({ classId: item.classId, slotId: item.slotId, date: item.date }).toString();
    return (
      <LinkButton to={`${studioPath('plan')}?${query}`} variant="primary" small block icon={<IoSparklesOutline aria-hidden="true" />}>
        Plan lesson
      </LinkButton>
    );
  }
  const plan = studioPath(`lessons/${item.lessonId}/plan`);
  if (item.status === 'draft') {
    return <LinkButton to={plan} variant="primary" small block icon={<IoCreateOutline aria-hidden="true" />}>Continue planning</LinkButton>;
  }
  return (
    <>
      {item.status === 'ready' ? (
        <LinkButton to={`${plan}?teach=1`} variant="primary" small block icon={<IoPlayOutline aria-hidden="true" />}>Teach lesson</LinkButton>
      ) : null}
      <LinkButton to={plan} variant="outline" small block icon={<IoBookOutline aria-hidden="true" />}>View lesson</LinkButton>
      <Button variant={item.status === 'taught' ? 'primary' : 'outline'} small block onClick={onReflect} icon={<IoChatbubbleEllipsesOutline aria-hidden="true" />}>
        Record evaluation
      </Button>
    </>
  );
}

function Details({
  item,
  slot,
  backTo,
  onClose,
  onEdit,
  onRemove,
  onReflect,
}: {
  item: Occurrence;
  slot: SlotView | undefined;
  /** This view of the timetable, for the class page's back link. */
  backTo: string;
  onClose: () => void;
  onEdit: () => void;
  onRemove: () => void;
  onReflect: () => void;
}) {
  return (
    <section className={t.details} aria-label="Selected block">
      <div className={t.detailsHead}>
        {item.kind === 'lesson' ? <SubjectTile subject={item.subject} /> : <span className={cx(s.subjectTile, s.toneSlate)} aria-hidden="true"><IoTimeOutline /></span>}
        <div>
          <p className={s.eyebrow}>{KIND_LABELS[item.kind]}</p>
          <h2 className={t.detailsTitle}>{item.title}</h2>
        </div>
        <button type="button" className={s.closeButton} onClick={onClose} aria-label="Close details">
          <IoClose aria-hidden="true" />
        </button>
      </div>
      {item.status ? <StatusChip status={item.status} /> : null}
      <dl className={t.facts}>
        <div>
          <dt><IoCalendarOutline aria-hidden="true" /> When</dt>
          <dd>{dayLabel(item.date, true)}, {item.start}–{item.end} ({lengthLabel(item.start, item.end)})</dd>
        </div>
        {item.subject ? (
          <div>
            <dt>Subject</dt>
            <dd>{item.subject}</dd>
          </div>
        ) : null}
        {item.room ? (
          <div>
            <dt><IoLocationOutline aria-hidden="true" /> Room</dt>
            <dd>{item.room}</dd>
          </div>
        ) : null}
        {item.period ? (
          <div>
            <dt>Period</dt>
            <dd>{item.period}</dd>
          </div>
        ) : null}
        <div>
          <dt>Repeats</dt>
          <dd>
            {slot?.repeat === 'daily' ? 'Every school day' : `Every ${dayName(item.day)}`}
            {slot?.from ? ` from ${dayLabel(slot.from)}` : ''}
            {slot?.until ? ` until ${dayLabel(slot.until)}` : ''}
          </dd>
        </div>
      </dl>
      <div className={t.detailsActions}>
        <LessonActions item={item} onReflect={onReflect} />
        {item.classId ? (
          <LinkButton
            to={studioPath(`classes/${item.classId}`)}
            state={{ back: { to: backTo, label: 'My Timetable' } }}
            variant="outline"
            small
            block
            icon={<IoPeopleOutline aria-hidden="true" />}
          >
            View class
          </LinkButton>
        ) : null}
        <Button variant="outline" small block onClick={onEdit} disabled={!slot} icon={<IoCreateOutline aria-hidden="true" />}>
          Edit details
        </Button>
        <Button variant="ghost" small block onClick={onRemove} disabled={!slot} icon={<IoTrashOutline aria-hidden="true" />}>
          Remove from timetable
        </Button>
      </div>
    </section>
  );
}

export function TimetablePage() {
  const { profile } = useStudio();
  const timezone = profile?.timezone ?? 'Europe/London';
  const [now, setNow] = useState(() => nowIn(timezone));
  // The view, week and open block can come from the address: the class page links back to them.
  const [params] = useSearchParams();
  const [view, setView] = useState<View>(() => (isView(params.get('view')) ? (params.get('view') as View) : 'week'));
  const [anchor, setAnchor] = useState(() => (DATE.test(params.get('date') ?? '') ? (params.get('date') as string) : now.date));
  const [phoneDay, setPhoneDay] = useState(anchor);
  const [items, setItems] = useState<Occurrence[] | null>(null);
  const [slots, setSlots] = useState<SlotView[]>([]);
  const [layout, setLayout] = useState<DayLayout | null>(null);
  const [layoutOpen, setLayoutOpen] = useState(false);
  /** Where a new block starts: a "+" in a period brings its times and label (#1268). */
  const [newAt, setNewAt] = useState<{ day: number; time: string; end?: string; period?: string } | null>(null);
  const [classes, setClasses] = useState<ClassView[]>([]);
  const [error, setError] = useState('');
  const [selectedKey, setSelectedKey] = useState(() => params.get('open') ?? '');
  const [editing, setEditing] = useState<SlotView | null | 'new'>(null);
  const [removing, setRemoving] = useState<SlotView | null>(null);
  const [busy, setBusy] = useState(false);
  const [reflecting, setReflecting] = useState<ReflectionTarget | null>(null);
  const [message, setMessage] = useState('');
  const [colours, setColours] = useState<ColourRules>(() => loadColours());
  const [preview, setPreview] = useState<ColourRules | null>(null);
  const [coloursOpen, setColoursOpen] = useState(false);

  useEffect(() => {
    setNow(nowIn(timezone));
    const timer = window.setInterval(() => setNow(nowIn(timezone)), 60_000);
    return () => window.clearInterval(timer);
  }, [timezone]);

  const monday = weekStart(anchor);
  const from = view === 'day' ? anchor : monday;
  const to = view === 'day' ? anchor : addDays(monday, 6);

  const load = useCallback(async () => {
    setError('');
    try {
      const [occurrences, slotRows, classRows, dayLayout] = await Promise.all([getTimetable(from, to), listSlots(), listClasses('active'), getDayLayout()]);
      setItems(occurrences);
      setSlots(slotRows);
      setClasses(classRows);
      setLayout(dayLayout);
    } catch (err) {
      setError(errorText(err, 'We could not load your timetable.'));
    }
  }, [from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  const days = useMemo(() => visibleDays(monday, items ?? [], layout), [monday, items, layout]);
  const selected = items?.find((item) => item.key === selectedKey) ?? null;
  const selectedSlot = selected ? slots.find((slot) => slot.id === selected.slotId) : undefined;

  const move = (direction: -1 | 1) => {
    const next = addDays(anchor, direction * (view === 'day' ? 1 : 7));
    setAnchor(next);
    setPhoneDay(view === 'day' ? next : weekStart(next) === weekStart(now.date) ? now.date : weekStart(next));
    setSelectedKey('');
  };

  const goToday = () => {
    setAnchor(now.date);
    setPhoneDay(now.date);
  };

  const select = (item: Occurrence) => {
    if (coloursOpen) {
      setPreview(null);
      setColoursOpen(false);
    }
    setSelectedKey((current) => (current === item.key ? '' : item.key));
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await deleteSlot(removing.id);
      setRemoving(null);
      setSelectedKey('');
      await load();
    } catch (err) {
      setError(errorText(err, 'We could not remove that block.'));
      setRemoving(null);
    } finally {
      setBusy(false);
    }
  };

  const phoneItems = (items ?? []).filter((item) => item.date === phoneDay);
  const startFor = newAt ?? { day: isoDay(view === 'week' ? phoneDay : anchor), time: layout?.start ?? '09:00' };
  const addNew = () => {
    setNewAt(null);
    setEditing('new');
  };
  const addInPeriod = (date: string, period: LessonPeriod) => {
    setNewAt({ day: isoDay(date), time: period.start, end: period.end, period: period.label });
    setEditing('new');
  };
  const hasGrid = slots.length > 0 || Boolean(layout);

  return (
    <>
      <PageHeader
        icon={<IoCalendarOutline />}
        title="My Timetable"
        subtitle="Your week at a glance, joined up with your classes and lessons."
        actions={
          <>
            <Button variant="outline" onClick={() => setLayoutOpen(true)} icon={<IoGridOutline aria-hidden="true" />}>
              Timetable layout
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setSelectedKey('');
                setColoursOpen(true);
              }}
              aria-pressed={coloursOpen}
              icon={<IoColorPaletteOutline aria-hidden="true" />}
            >
              Colours
            </Button>
            <Button onClick={addNew} icon={<IoAddOutline aria-hidden="true" />}>
              Add to timetable
            </Button>
          </>
        }
      />

      <div className={t.toolbar}>
        <div className={t.dateNav}>
          <Button variant="outline" small onClick={goToday}>Today</Button>
          <Button variant="ghost" small onClick={() => move(-1)} aria-label={view === 'day' ? 'Previous day' : 'Previous week'} icon={<IoChevronBack aria-hidden="true" />} />
          <Button variant="ghost" small onClick={() => move(1)} aria-label={view === 'day' ? 'Next day' : 'Next week'} icon={<IoChevronForward aria-hidden="true" />} />
          <h2 className={t.range} aria-live="polite">{rangeLabel(from, to)}</h2>
        </div>
        <Tabs label="Timetable view" tabs={VIEWS} value={view} onChange={(next) => { setView(next); setSelectedKey(''); }} />
      </div>

      {error ? <Notice tone="error">{error}</Notice> : null}
      {message ? <Notice>{message}</Notice> : null}
      {!error && !items ? <Loading label="Loading your timetable" lines={6} /> : null}

      {items && !hasGrid ? (
        <Card>
          <Empty
            icon={<IoCalendarOutline aria-hidden="true" />}
            title="Start with your school day"
            action={
              <Button onClick={() => setLayoutOpen(true)} icon={<IoGridOutline aria-hidden="true" />}>Set up your school day</Button>
            }
          >
            {classes.length
              ? 'Set when the day starts and ends, your lessons, and break and lunch. Your timetable then shows each period, ready for you to add your lessons.'
              : 'Set up your school day, then add a class so you can put its lessons on your timetable.'}
          </Empty>
          <p className={t.emptyAlso}>
            Or{' '}
            {classes.length ? (
              <Button variant="ghost" small onClick={addNew}>add a lesson without a layout</Button>
            ) : (
              <LinkButton to={studioPath('classes/new')} variant="ghost" small>add a class first</LinkButton>
            )}
          </p>
        </Card>
      ) : null}

      {items && layout && slots.length === 0 ? (
        <Notice>{classes.length ? 'Click an empty period to add a lesson there.' : 'Add a class, then click an empty period to put its lessons on your timetable.'}</Notice>
      ) : null}

      {items && hasGrid ? (
        <ColoursContext.Provider value={preview ?? colours}>
        <div className={cx(t.layout, (selected || coloursOpen) && t.layoutWithDetails)}>
          <div className={t.main}>
            {view === 'week' ? (
              <>
                {items.length || layout ? (
                  <div className={t.desktopOnly}>
                    <WeekTable items={items} days={days} now={now} selectedKey={selectedKey} onSelect={select} layout={layout} onAdd={addInPeriod} />
                  </div>
                ) : (
                  <Card className={t.desktopOnly}><p className={t.quiet}>Nothing on the timetable this week.</p></Card>
                )}
                <div className={t.phoneOnly}>
                  <div className={t.dayChips} role="group" aria-label="Day">
                    {days.map((date) => (
                      <button key={date} type="button" className={cx(t.dayChip, date === now.date && t.dayChipToday)} aria-pressed={date === phoneDay} onClick={() => setPhoneDay(date)}>
                        {dayLabel(date)}
                      </button>
                    ))}
                  </div>
                  <DayAgenda items={phoneItems} nowTime={phoneDay === now.date ? now.time : undefined} selectedKey={selectedKey} onSelect={select} />
                </div>
              </>
            ) : null}

            {view === 'day' ? (
              <Card>
                <DayAgenda items={items} nowTime={anchor === now.date ? now.time : undefined} selectedKey={selectedKey} onSelect={select} />
              </Card>
            ) : null}

            {view === 'list' ? (
              items.length ? (
                <div className={t.list}>
                  {byDate(items).map((group) => (
                    <section key={group.date} className={t.listDay} aria-labelledby={`ls-day-${group.date}`}>
                      <h3 id={`ls-day-${group.date}`} className={cx(t.listHeading, group.date === now.date && t.listToday)}>
                        {dayLabel(group.date, true)}
                        {group.date === now.date ? <span className={s.chipNeutral}>Today</span> : null}
                      </h3>
                      <DayAgenda items={group.items} nowTime={group.date === now.date ? now.time : undefined} selectedKey={selectedKey} onSelect={select} />
                    </section>
                  ))}
                </div>
              ) : (
                <Card><p className={t.quiet}>Nothing on the timetable this week.</p></Card>
              )
            ) : null}
          </div>

          {coloursOpen ? (
            <ColoursPanel
              classes={classes}
              slots={slots}
              saved={colours}
              onPreview={setPreview}
              onSave={(rules) => {
                saveColours(rules);
                setColours(rules);
                setPreview(null);
                setColoursOpen(false);
                setMessage('Your timetable colours are saved.');
              }}
              onClose={() => {
                setPreview(null);
                setColoursOpen(false);
              }}
            />
          ) : selected ? (
            <Details
              item={selected}
              slot={selectedSlot}
              backTo={`${studioPath('timetable')}?${new URLSearchParams({ view, date: anchor, open: selected.key }).toString()}`}
              onClose={() => setSelectedKey('')}
              onEdit={() => setEditing(selectedSlot ?? null)}
              onRemove={() => setRemoving(selectedSlot ?? null)}
              onReflect={() => selected.lessonId && setReflecting({ id: selected.lessonId, title: selected.title, className: selected.className })}
            />
          ) : null}
        </div>
        </ColoursContext.Provider>
      ) : null}

      <ReflectionDialog
        lesson={reflecting}
        onClose={() => setReflecting(null)}
        onSaved={(row) => {
          setReflecting(null);
          setMessage(`Reflection saved for “${row.title}”.`);
          void load();
        }}
      />

      {editing ? (
        <SlotDialog
          slot={editing === 'new' ? null : editing}
          start={startFor}
          classes={classes}
          layout={layout}
          defaultDuration={profile?.defaultDuration ?? 60}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      ) : null}

      {layoutOpen ? (
        <DayLayoutDialog
          layout={layout}
          onClose={() => setLayoutOpen(false)}
          onSaved={(saved) => {
            setLayout(saved);
            setLayoutOpen(false);
            setMessage('Your school day is saved.');
            void load();
          }}
        />
      ) : null}

      <Dialog
        title="Remove from your timetable?"
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setRemoving(null)}>Keep it</Button>
            <Button variant="danger" disabled={busy} onClick={remove}>Remove every week</Button>
          </>
        }
      >
        <p>
          {removing?.className || removing?.title}{' '}
          {removing?.repeat === 'daily' ? 'on every school day' : `on ${removing ? dayName(removing.day) : ''}s`} at {removing?.start} is removed from every week.
          Lessons you have planned are kept.
        </p>
      </Dialog>
    </>
  );
}

export default TimetablePage;
