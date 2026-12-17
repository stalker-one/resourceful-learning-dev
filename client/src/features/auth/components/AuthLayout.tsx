import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { IoBookOutline, IoDocumentTextOutline, IoGameControllerOutline, IoSparklesOutline } from 'react-icons/io5';
import styles from './AuthLayout.module.css';

const FEATURES = [
  { icon: IoBookOutline, label: 'Skill Quest', hint: 'Structured learning' },
  { icon: IoDocumentTextOutline, label: 'Past Papers', hint: 'Exam practice' },
  { icon: IoGameControllerOutline, label: 'Tools & Games', hint: 'Learn in fun ways' },
  { icon: IoSparklesOutline, label: 'AI Tutor', hint: 'Personalised support' },
] as const;

type AuthLayoutProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  eyebrow?: ReactNode;
  toolbar?: ReactNode;
  note?: ReactNode;
};

export default function AuthLayout({ title, subtitle, children, footer, eyebrow, toolbar, note }: AuthLayoutProps) {
  return (
    <div className={styles.page}>
      <div className={styles.split}>
        <aside className={styles.brand} aria-hidden="true">
          <span className={styles.orbA} />
          <span className={styles.orbB} />
          <div className={styles.brandInner}>
            <div className={styles.brandHeader}>
              <img src="/logos/logo-new.png" alt="" width={56} height={56} className={styles.brandLogo} />
              <div>
                <p className={styles.brandName}>Resourceful Learning</p>
                <p className={styles.brandTag}>Learn today. Build tomorrow.</p>
              </div>
            </div>
            <p className={styles.tagline}>Small steps lead to</p>
            <h2 className={styles.brandTitle}>big futures.</h2>
            <p className={styles.brandCopy}>
              Curriculum-aligned tools, quizzes and Skill Quest — built for students, parents and teachers.
            </p>
            <ul className={styles.features}>
              {FEATURES.map(({ icon: Icon, label, hint }) => (
                <li key={label} className={styles.feature}>
                  <span className={styles.featureIcon}><Icon /></span>
                  <span>
                    <span className={styles.featureLabel}>{label}</span>
                    <span className={styles.featureHint}>{hint}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <main className={styles.panel}>
          <div className={styles.panelInner}>
            <div className={styles.topBar}>
              <Link to="/" className={styles.homeLink}>
                ← Back to home
              </Link>
              {toolbar ? <div className={styles.toolbar}>{toolbar}</div> : null}
            </div>
            <div className={styles.mobileBrand}>
              <img
                src="/logos/logo-new.png"
                alt="Resourceful Learning"
                width={44}
                height={44}
                className={styles.mobileLogo}
              />
              <span className={styles.mobileName}>Resourceful Learning</span>
            </div>
            <div className={styles.card}>
              {eyebrow ? <p className={styles.eyebrow}>{eyebrow}</p> : null}
              <h1 className={styles.title}>{title}</h1>
              <p className={styles.lead}>{subtitle}</p>
              {children}
              {footer ? <div className={styles.footer}>{footer}</div> : null}
            </div>
            {note ? <p className={styles.note}>{note}</p> : null}
          </div>
        </main>
      </div>
    </div>
  );
}
