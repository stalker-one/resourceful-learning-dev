import type { ReactNode } from 'react';
import {
  IoBalloon,
  IoBook,
  IoBulb,
  IoColorWand,
  IoEye,
  IoFlame,
  IoHelpCircle,
  IoLeaf,
  IoFilm,
  IoPencil,
  IoRibbon,
  IoSchool,
  IoScale,
  IoSparkles,
  IoTrophy,
  IoWater,
} from 'react-icons/io5';
import { cx } from '../../../../ui/cx';
import styles from '../themes/ThemeBadge.module.css';

/**
 * Icon keys the Context, Key Quotations and Essay pages send (#926). Content may send a key this
 * build does not know, so anything else falls back to a light bulb.
 */
const ICONS: Record<string, { icon: ReactNode; tone: string }> = {
  crown: { icon: <IoRibbon />, tone: 'amber' },
  witch: { icon: <IoColorWand />, tone: 'violet' },
  supernatural: { icon: <IoColorWand />, tone: 'violet' },
  scales: { icon: <IoScale />, tone: 'amber' },
  appearance: { icon: <IoEye />, tone: 'rose' },
  barrel: { icon: <IoFlame />, tone: 'red' },
  leaf: { icon: <IoLeaf />, tone: 'green' },
  theatre: { icon: <IoFilm />, tone: 'violet' },
  good: { icon: <IoTrophy />, tone: 'amber' },
  methods: { icon: <IoPencil />, tone: 'violet' },
  guilt: { icon: <IoWater />, tone: 'red' },
  finish: { icon: <IoPencil />, tone: 'violet' },
  meaning: { icon: <IoBook />, tone: 'violet' },
  exam: { icon: <IoSchool />, tone: 'violet' },
  quiz: { icon: <IoHelpCircle />, tone: 'violet' },
  celebrate: { icon: <IoBalloon />, tone: 'rose' },
  spark: { icon: <IoSparkles />, tone: 'amber' },
};

export function StudyIcon({ icon, className }: { icon: string; className?: string }) {
  const entry = ICONS[icon] ?? { icon: <IoBulb />, tone: 'amber' };
  return (
    <span className={cx(styles.badge, className)} data-tone={entry.tone} aria-hidden>
      {entry.icon}
    </span>
  );
}
