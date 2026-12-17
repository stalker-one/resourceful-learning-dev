import { IoCheckmark, IoHourglassOutline } from 'react-icons/io5';
import {
  TOPIC_PART_MIN_SECONDS,
  topicPartMinTimeLabel,
  type TopicPart,
} from '../../../core/skill-quest/topicEngagement';
import { cx } from '../../../ui/cx';
import styles from './LessonPartProgress.module.css';

const COPY: Record<TopicPart, { label: string; hint: string }> = {
  video: {
    label: 'Video progress',
    hint: `Watch at least ${topicPartMinTimeLabel()} of this video`,
  },
  slides: {
    label: 'Slides progress',
    hint: `Spend at least ${topicPartMinTimeLabel()} on the slides`,
  },
  worksheet: {
    label: 'Worksheet progress',
    hint: `Spend at least ${topicPartMinTimeLabel()} on the worksheet or mark complete`,
  },
};

function mixChannel(from: number, to: number, t: number) {
  return Math.round(from + (to - from) * t);
}

function hexChannels(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

/** Low time is red, the middle is yellow, a full section is green. */
function barColor(percent: number): string {
  const t = Math.max(0, Math.min(100, percent)) / 100;
  const [from, to, local] = t <= 0.5
    ? ['#e11d48', '#f5b942', t / 0.5]
    : ['#f5b942', '#16a34a', (t - 0.5) / 0.5];
  const a = hexChannels(from);
  const b = hexChannels(to);
  return `rgb(${mixChannel(a[0], b[0], local)} ${mixChannel(a[1], b[1], local)} ${mixChannel(a[2], b[2], local)})`;
}

function TimerIcon() {
  return (
    <svg className={cx(styles.avatar, styles.timer)} viewBox="0 0 80 80" aria-hidden>
      <circle cx="40" cy="46" r="28" fill="#fff" />
      <circle cx="40" cy="46" r="24" fill="none" stroke="currentColor" strokeWidth="4.5" />
      <rect x="35.5" y="8" width="9" height="8" rx="2.5" fill="currentColor" />
      <rect x="27" y="14.5" width="26" height="4.5" rx="2.2" fill="currentColor" />
      <path d="M40 28v4M40 60v4M22 46h4M54 46h4M27.5 33.5l2.8 2.8M49.7 55.7l2.8 2.8M52.5 33.5l-2.8 2.8M30.3 55.7l-2.8 2.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <line x1="40" y1="46" x2="40" y2="32" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
      <line x1="40" y1="46" x2="51" y2="51" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="40" cy="46" r="3" fill="currentColor" />
    </svg>
  );
}

const PART_MARK: Record<Exclude<TopicPart, 'video'>, string> = {
  slides: '⏰',
  worksheet: '⏳',
};

function PartAvatar({ part }: { part: TopicPart }) {
  if (part === 'video') return <TimerIcon />;
  return (
    <span className={styles.emojiMark} aria-hidden>
      {PART_MARK[part]}
    </span>
  );
}

export type LessonPartProgressProps = {
  part: TopicPart;
  seconds?: number;
  done?: boolean;
  marked?: boolean;
  onMarkComplete: () => void;
  onUndo?: () => void;
};

export function LessonPartProgress({
  part,
  seconds = 0,
  done = false,
  marked = false,
  onMarkComplete,
  onUndo,
}: LessonPartProgressProps) {
  const copy = COPY[part];
  const elapsed = Math.max(0, Math.floor(Number(seconds) || 0));
  const target = TOPIC_PART_MIN_SECONDS;
  const percent = done ? 100 : Math.min(100, Math.round((elapsed / target) * 100));
  const canUndo = Boolean(marked && onUndo);
  const tone = done ? '#16a34a' : barColor(percent);

  return (
    <div
      className={cx(styles.row, done && styles.done)}
      style={{
        ['--progress' as string]: `${percent}%`,
        ['--bar' as string]: tone,
      }}
    >
      <div className={styles.who}>
        <PartAvatar part={part} />
      </div>

      <div className={styles.main}>
        <p className={styles.label}>{copy.label}</p>
        <p className={styles.hint}>
          {marked ? 'Marked complete — tap Undo if that was a mistake' : copy.hint}
        </p>
        <div
          className={styles.bar}
          role="progressbar"
          aria-label={`${copy.label} ${percent}%`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <span className={styles.fill} />
        </div>
        <p className={styles.timeOn}>
          Time on this section: {elapsed}s / {target}s
        </p>
      </div>

      <div className={styles.meta}>
        <span className={styles.clock}>
          <IoHourglassOutline aria-hidden />
          {elapsed}s
        </span>
        {canUndo ? (
          <button type="button" className={styles.undo} onClick={onUndo}>
            Undo
          </button>
        ) : done ? (
          <span className={styles.doneMark}>
            <IoCheckmark aria-hidden />
            Done
          </span>
        ) : (
          <button type="button" className={styles.mark} onClick={onMarkComplete}>
            Mark complete
          </button>
        )}
      </div>
    </div>
  );
}
