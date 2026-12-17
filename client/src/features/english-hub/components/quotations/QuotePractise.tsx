import { IoGameControllerOutline } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { cx } from '../../../../ui/cx';
import { useStudyQuiz } from '../../hooks/useStudyData';
import type { QuotationPractice } from '../../types';
import { QuickCheck } from '../quiz/QuickCheck';
import shared from '../study/shared.module.css';
import { StudyIcon } from '../study/StudyIcon';
import styles from './Quotations.module.css';

type Props = {
  slug: string;
  practice: QuotationPractice[];
  practiceKey: string | null;
  hrefFor: (practiceKey: string) => string;
  doneHref: string;
};

/** Practise Quotes: pick a practice type on the left, answer it on the right. */
export function QuotePractise({ slug, practice, practiceKey, hrefFor, doneHref }: Props) {
  const current = practice.find((p) => p.key === practiceKey) ?? practice[0];
  const { quiz, missing, submit } = useStudyQuiz(slug, current?.quizKey ?? null);

  if (!current) return <p className={shared.empty}>Quote practice is on its way.</p>;
  const position = practice.indexOf(current);
  const next = practice[position + 1];

  return (
    <div className={styles.powerLayout}>
      <nav className={cx(shared.card, styles.chooser)} aria-label="Choose a practice">
        <h2 className={styles.chooserTitle}>
          <IoGameControllerOutline aria-hidden />
          Choose a Practice
        </h2>
        <ul className={styles.chooserList}>
          {practice.map((p) => {
            const active = p.key === current.key;
            return (
              <li key={p.key}>
                <Link
                  to={hrefFor(p.key)}
                  className={cx(styles.practiceItem, active && styles.chooserItemOn)}
                  aria-current={active ? 'page' : undefined}
                >
                  <StudyIcon icon={p.icon} className={styles.practiceIcon} />
                  <span>
                    <strong>{p.title}</strong>
                    <span className={styles.practiceText}>{p.description}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className={styles.powerMain}>
        {quiz ? (
          <QuickCheck
            key={quiz.key}
            quiz={quiz}
            subject={current.title}
            completeTitle={`${current.title} Complete!`}
            progressNote="Quotes Added to Progress"
            imageUrl=""
            next={next ? { text: `Next: ${next.title}`, cta: `Try ${next.title}`, href: hrefFor(next.key) } : null}
            doneHref={doneHref}
            onSubmit={submit}
          />
        ) : (
          <p className={shared.empty}>{missing ? 'These questions are not ready yet. Try another practice, or come back soon.' : 'Loading the questions…'}</p>
        )}
      </div>
    </div>
  );
}
