import type { ReactNode } from 'react';
import {
  IoBulb,
  IoColorWand,
  IoDiamond,
  IoEye,
  IoLeaf,
  IoMaleFemale,
  IoShuffle,
  IoSkull,
  IoTrophy,
  IoWater,
} from 'react-icons/io5';
import { cx } from '../../../../ui/cx';
import type { ThemeIcon } from '../../types';
import styles from './ThemeBadge.module.css';

const ICONS: Record<ThemeIcon, { icon: ReactNode; tone: string }> = {
  ambition: { icon: <IoTrophy />, tone: 'amber' },
  guilt: { icon: <IoWater />, tone: 'red' },
  power: { icon: <IoDiamond />, tone: 'amber' },
  fate: { icon: <IoShuffle />, tone: 'violet' },
  appearance: { icon: <IoEye />, tone: 'rose' },
  supernatural: { icon: <IoColorWand />, tone: 'violet' },
  violence: { icon: <IoSkull />, tone: 'red' },
  gender: { icon: <IoMaleFemale />, tone: 'rose' },
  nature: { icon: <IoLeaf />, tone: 'green' },
  idea: { icon: <IoBulb />, tone: 'amber' },
};

/** The theme's coloured icon; content may send an icon this build does not know, so it falls back. */
export function ThemeBadge({ icon, className }: { icon: string; className?: string }) {
  const entry = ICONS[icon as ThemeIcon] ?? ICONS.idea;
  return (
    <span className={cx(styles.badge, className)} data-tone={entry.tone} aria-hidden>
      {entry.icon}
    </span>
  );
}
