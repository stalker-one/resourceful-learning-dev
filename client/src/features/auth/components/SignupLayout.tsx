import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { IoArrowForward, IoBookOutline, IoStarOutline, IoStatsChartOutline, IoTrophyOutline } from 'react-icons/io5';
import styles from './SignupLayout.module.css';

const BENEFITS = [
  { icon: IoBookOutline, label: 'Learn with purpose' },
  { icon: IoTrophyOutline, label: 'Build confidence' },
  { icon: IoStatsChartOutline, label: 'Track progress' },
  { icon: IoStarOutline, label: 'Achieve brighter futures' },
];

type Props = {
  title: string;
  subtitle: string;
  schoolMode: boolean;
  schoolHref: string;
  personalHref: string;
  footer?: ReactNode;
  children: ReactNode;
};

export function SignupLayout({
  title,
  subtitle,
  schoolMode,
  schoolHref,
  personalHref,
  footer,
  children,
}: Props) {
  return (
    <div className={styles.page}>
      <div className={styles.split}>
        <aside className={styles.brand} aria-hidden="true">
          <img src="/images/login-image.jpg" alt="" className={styles.brandPhoto} />
          <div className={styles.brandOverlay} />
          <div className={styles.brandContent}>
            <div className={styles.brandHeader}>
              <img src="/logos/logo-new.png" alt="" className={styles.brandLogo} width={52} height={52} />
              <div>
                <p className={styles.brandName}>Resourceful Learning</p>
                <p className={styles.brandTagline}>Learn Today. Build Tomorrow.</p>
              </div>
            </div>
            <h2 className={styles.headline}>
              Small steps lead to <span className={styles.headlineAccent}>big futures.</span>
            </h2>
            <p className={styles.lead}>
              Curriculum-aligned tools, quizzes and Skill Quest — built for students, parents, teachers and schools.
            </p>
            <ul className={styles.benefits}>
              {BENEFITS.map(({ icon: Icon, label }) => (
                <li key={label} className={styles.benefit}>
                  <span className={styles.benefitIcon}><Icon aria-hidden /></span>
                  {label}
                </li>
              ))}
            </ul>
            <p className={styles.scribble}>Learn today, build tomorrow.</p>
          </div>
        </aside>

        <main className={styles.panel}>
          <div className={styles.panelInner}>
            <div className={styles.topBar}>
              <Link to="/" className={styles.homeLink}>← Back to home</Link>
              {schoolMode ? (
                <Link to={personalHref} className={styles.schoolLink}>Personal account</Link>
              ) : (
                <Link to={schoolHref} className={styles.schoolLink}>
                  School / Tuition centre <IoArrowForward aria-hidden />
                </Link>
              )}
            </div>
            <h1 className={styles.title}>{title}</h1>
            <p className={styles.subtitle}>{subtitle}</p>
            <p className={styles.freeNote}>
              Creating an account is free. You can choose a subscription or plan after you sign in — no payment required here.
            </p>
            {children}
            {footer ? <div className={styles.footer}>{footer}</div> : null}
          </div>
        </main>
      </div>
    </div>
  );
}
