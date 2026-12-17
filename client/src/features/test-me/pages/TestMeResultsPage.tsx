import { useEffect, useState } from 'react';
import { IoCheckmarkCircle, IoCloseCircle, IoRefresh } from 'react-icons/io5';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, ButtonLink } from '../../../ui/Button/Button';
import { Card } from '../../../ui/Card/Card';
import { EmptyState } from '../../../ui/EmptyState/EmptyState';
import { MathText } from '../../../ui/MathText/MathText';
import { SkeletonCard } from '../../../ui/Skeleton/Skeleton';
import { cx } from '../../../ui/cx';
import { describeError, getResults } from '../api';
import { RecommendationCard } from '../components/RecommendationCard';
import { ResultsSummary } from '../components/ResultsSummary';
import styles from '../components/TestMe.module.css';
import type { TestResults } from '../types';

export default function TestMeResultsPage() {
  const { sessionId = '' } = useParams();
  const navigate = useNavigate();
  const [results, setResults] = useState<TestResults | null>(null);
  const [error, setError] = useState<{ title: string; message: string } | null>(null);

  useEffect(() => {
    getResults(sessionId)
      .then(setResults)
      .catch((err) => setError(describeError(err)));
  }, [sessionId]);

  if (error) {
    return (
      <div className={styles.runner}>
        <EmptyState
          tone="error"
          title={error.title}
          description={error.message}
          action={<Button variant="secondary" onClick={() => navigate('/test-me')}>Back to Test Me</Button>}
        />
      </div>
    );
  }

  if (!results) {
    return <div className={styles.runner}><SkeletonCard /></div>;
  }

  // What was tested, taken from the questions themselves — the results payload carries no
  // curriculum labels, and a topic name on each question is the real thing rather than a guess.
  const topics = [...new Set(results.questions.map((item) => item.topicName).filter(Boolean))];
  const what = results.mode === 'weaknesses'
    ? 'Your weak spots'
    : topics.length === 1
      ? topics[0]
      : topics.length > 1
        ? `${topics.length} topics`
        : '';

  return (
    <div className={styles.runner}>
      {/* "Results" said no more than the shell's own top bar already does. What was missing was
          which test this was — so the heading asks the question and the line under it answers
          what was tested (#306). The way out is the shell's Done button; a second one here
          would only be a second one. */}
      <header className={styles.runnerHead}>
        <div>
          <h1 className={styles.runnerTitle}>
            How did you do<span className={styles.titleNumber}>?</span>
          </h1>
          {what && <p className={styles.runnerWhat}>{what}</p>}
        </div>
      </header>

      <div className={styles.resultsLayout}>
        <div className={styles.resultsMain}>
      <section>
        <h2 className={styles.reviewTitle}>Question by question</h2>
        <ul className={styles.review}>
          {results.questions.map((item, position) => (
            <Card
              as="li"
              key={item.id}
              padding="md"
              className={cx(styles.reviewItem, item.correct ? styles.reviewCorrect : styles.reviewMissed)}
            >
              <div className={styles.reviewHead}>
                <span className={styles.reviewIcon} aria-hidden>
                  {item.correct ? <IoCheckmarkCircle /> : <IoCloseCircle />}
                </span>
                <p className={styles.reviewStem}>
                  <span className={styles.reviewNumber}>{`${position + 1}.`}</span>
                  <MathText value={item.stem} />
                </p>
              </div>
              <dl className={styles.answers}>
                <div>
                  <dt>You said</dt>
                  <dd>{item.given ? <MathText value={item.given} /> : '—'}</dd>
                </div>
                {!item.correct && (
                  <div>
                    <dt>Answer</dt>
                    <dd><MathText value={item.expected} /></dd>
                  </div>
                )}
              </dl>
              {item.explanation && <p className={styles.why}><MathText value={item.explanation} /></p>}
            </Card>
          ))}
        </ul>
      </section>
        </div>

        {/* The score, what to do next and the way on stay beside the review rather than waiting
            at the bottom of it. */}
        <aside className={styles.resultsRail}>
          <ResultsSummary results={results} />
          <RecommendationCard recommendation={results.recommendation} />
          <div className={styles.nav}>
            <ButtonLink to="/test-me" variant="primary" leadingIcon={<IoRefresh />}>Test me again</ButtonLink>
            <ButtonLink to="/tools" variant="ghost">Back to tools</ButtonLink>
          </div>
        </aside>
      </div>
    </div>
  );
}
