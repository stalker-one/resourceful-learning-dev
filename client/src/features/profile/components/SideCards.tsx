import { useState } from 'react';
import {
  IoArrowForward,
  IoCheckmark,
  IoChevronForward,
  IoClipboard,
  IoInformationCircleOutline,
  IoPencil,
  IoSparkles,
  IoTrophy,
} from 'react-icons/io5';
import type { StudyGoal } from '../../../core/studyGoal';
import { cx } from '../../../ui/cx';
import { HOMEWORK_KIND_LABEL, type AssignedHomework } from '../homework';
import type { GalleryTrophy } from '../trophyGallery';
import { subjectLook } from './subjectIcon';
import { TrophyArt } from './TrophyGallery';
import look from './Profile.module.css';
import side from './Side.module.css';

/** "4h 00m". */
function hm(minutes: number): string {
  const n = Math.max(0, Math.round(minutes));
  return `${Math.floor(n / 60)}h ${String(n % 60).padStart(2, '0')}m`;
}

function dueText(dueDate: string | null): string {
  if (!dueDate) return 'No due date';
  const day = new Date(`${dueDate}T12:00:00`);
  return `Due ${day.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`;
}

/** Homework & Deadlines (#1069): what teachers set, soonest first, with its due date. */
export function HomeworkDeadlinesCard({
  homework,
  onOpen,
  onToggleDone,
}: {
  homework: AssignedHomework[];
  onOpen: (item: AssignedHomework) => void;
  onToggleDone: (item: AssignedHomework) => void;
}) {
  const [all, setAll] = useState(false);
  const sorted = [...homework].sort((a, b) => Number(a.done) - Number(b.done) || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
  const shown = all ? sorted : sorted.slice(0, 3);
  return (
    <section className={cx(look.card, side.card)} aria-labelledby="hw-deadlines">
      <div className={look.cardHead}>
        <div className={side.headLeft}>
          <span className={cx(look.iconTile, look.tonePink)} aria-hidden>
            <IoClipboard />
          </span>
          <div>
            <h2 id="hw-deadlines" className={look.cardTitle}>Homework &amp; Deadlines</h2>
            <p className={look.cardLede}>Tasks set by your teacher.</p>
          </div>
        </div>
        {homework.length > 3 ? (
          <button type="button" className={look.viewAll} onClick={() => setAll((v) => !v)}>
            {all ? 'Show less' : 'View all'} <IoArrowForward aria-hidden />
          </button>
        ) : null}
      </div>
      {homework.length === 0 ? (
        <p className={side.empty}>No homework right now. Nice one!</p>
      ) : (
        <ul className={side.hwList}>
          {shown.map((item) => {
            const sl = subjectLook({ subject: item.subject, homework: item.kind === 'custom' });
            return (
              <li key={`${item.kind}-${item.id}`} className={cx(side.hwRow, item.done && side.hwDone)}>
                <span className={cx(side.hwIcon, side[`tone-${sl.tone}`])} aria-hidden>
                  <sl.Icon />
                </span>
                <button type="button" className={side.hwOpen} onClick={() => onOpen(item)}>
                  <strong>{item.title}</strong>
                  <span>
                    {item.subject} · {HOMEWORK_KIND_LABEL[item.kind]}
                  </span>
                </button>
                {item.done ? (
                  <span className={side.donePill}>
                    <IoCheckmark aria-hidden /> Done
                  </span>
                ) : (
                  <span className={look.pillDue}>{dueText(item.dueDate)}</span>
                )}
                {item.canTick ? (
                  <button
                    type="button"
                    className={cx(side.tick, item.done && side.tickOn)}
                    aria-pressed={item.done}
                    aria-label={`${item.done ? 'Undo' : 'Mark done'}: ${item.title}`}
                    onClick={() => onToggleDone(item)}
                  >
                    <IoCheckmark aria-hidden />
                  </button>
                ) : (
                  <IoChevronForward className={side.chev} aria-hidden />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const PRESETS = [60, 120, 240];

/** Study Target (#1069): the weekly study time and how much is done, set by the student or a parent. */
export function StudyTargetCard({
  studyGoal,
  doneMinutes,
  onSetGoal,
}: {
  studyGoal: StudyGoal | null;
  doneMinutes: number;
  onSetGoal: (minutes: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const goal = studyGoal?.minutes ?? 0;
  const pct = goal ? Math.min(100, Math.round((doneMinutes / goal) * 100)) : 0;
  const locked = studyGoal?.source === 'parent' || studyGoal?.source === 'teacher';
  return (
    <section className={cx(look.card, side.card)} aria-labelledby="study-target">
      <div className={look.cardHead}>
        <div className={side.headLeft}>
          <span className={cx(look.iconTile, look.toneViolet)} aria-hidden>
            <TargetIcon />
          </span>
          <div>
            <h2 id="study-target" className={look.cardTitle}>Study Target</h2>
            <p className={look.cardLede}>
              {locked ? `Set by your ${studyGoal?.source}` : 'Set by you'} · Total study time per week.
            </p>
          </div>
        </div>
        {!locked ? (
          <button type="button" className={look.viewAll} onClick={() => setEditing((v) => !v)}>
            Edit <IoPencil aria-hidden />
          </button>
        ) : null}
      </div>
      {editing ? (
        <div className={side.presets} role="group" aria-label="Weekly target">
          {PRESETS.map((m) => (
            <button
              key={m}
              type="button"
              className={cx(side.preset, goal === m && side.presetOn)}
              onClick={() => {
                onSetGoal(m);
                setEditing(false);
              }}
            >
              {hm(m)}
            </button>
          ))}
        </div>
      ) : null}
      {goal ? (
        <>
          <p className={side.targetValue}>
            {hm(doneMinutes)} <small>of {hm(goal)}</small>
          </p>
          <div className={side.targetBar}>
            <progress className={cx(look.bar, look.barViolet)} value={pct} max={100} aria-label={`${pct}% of your study target`} />
            <span>{pct}%</span>
          </div>
        </>
      ) : (
        <p className={side.empty}>No weekly target yet. {locked ? '' : 'Press Edit to set one.'}</p>
      )}
      <p className={look.infoNote}>
        <IoInformationCircleOutline aria-hidden /> Includes your planned revision and homework.
      </p>
    </section>
  );
}

function TargetIcon() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2.4">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
    </svg>
  );
}

/** The Trophy Gallery's preview (#1069): the latest three, or the next ones to win. */
export function TrophyGalleryCard({ trophies, onOpen }: { trophies: GalleryTrophy[]; onOpen: () => void }) {
  const earned = trophies.filter((t) => t.unlocked);
  const preview = (earned.length ? earned : trophies).slice(0, 3);
  return (
    <section className={cx(look.card, side.card)} aria-labelledby="trophy-gallery-card">
      <div className={look.cardHead}>
        <div className={side.headLeft}>
          <span className={cx(look.iconTile, look.toneAmber)} aria-hidden>
            <IoTrophy />
          </span>
          <div>
            <h2 id="trophy-gallery-card" className={look.cardTitle}>
              Trophy Gallery <IoSparkles className={side.spark} aria-hidden />
            </h2>
            <p className={look.cardLede}>Earn trophies by hitting your study goals!</p>
          </div>
        </div>
        <button type="button" className={look.viewAll} onClick={onOpen}>
          View all <IoArrowForward aria-hidden />
        </button>
      </div>
      {preview.length === 0 ? (
        <p className={side.empty}>Finish a Skills Quest unit to win your first trophy.</p>
      ) : (
        <button type="button" className={cx(look.trophyStage, side.stage)} onClick={onOpen} aria-label="Open the Trophy Gallery">
          {preview.map((t) => (
            <span key={t.id} className={cx(look.trophyMini, !t.unlocked && look.trophyMiniLocked)}>
              <TrophyArt trophy={t} size="sm" />
              <span className={look.trophyName} title={t.name}>{t.name}</span>
            </span>
          ))}
        </button>
      )}
    </section>
  );
}
