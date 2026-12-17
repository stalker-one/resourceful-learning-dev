import { useId } from 'react';
import { Link } from 'react-router-dom';
import { cx } from '../../../ui/cx';
import s from '../styles/studio.module.css';
import { ROOT } from './nav';

/** The LessonStudio mark: a page with a play arrow, in the studio's purple. */
export function LogoMark() {
  // Each copy needs its own gradient id: the sidebar copy is display:none on phones, and a
  // gradient inside a hidden SVG does not paint for the copy that references it.
  const gradient = `ls-logo-${useId().replace(/:/g, '')}`;
  return (
    <svg className={s.logoMark} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#6d28d9" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="10" fill={`url(#${gradient})`} />
      <path d="M12 10h10l6 6v14a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2V12a2 2 0 0 1 2-2z" fill="#fff" opacity="0.95" />
      <path d="M22 10v5a1 1 0 0 0 1 1h5" fill="#ddd6fe" />
      <path d="M16.5 19.5v7l6-3.5z" fill="#6d28d9" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link to={ROOT} className={cx(s.logo, className)} aria-label="LessonStudio home">
      <LogoMark />
      <span className={s.logoText}>
        <span className={s.logoName}>
          LessonStudio<sup>™</sup>
        </span>
        <span className={s.logoTag}>PLAN BETTER. TEACH BETTER.</span>
      </span>
    </Link>
  );
}
