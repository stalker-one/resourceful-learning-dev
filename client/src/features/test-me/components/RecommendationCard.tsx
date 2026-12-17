import { IoArrowForward, IoTelescopeOutline } from 'react-icons/io5';
import { ButtonLink } from '../../../ui/Button/Button';
import { Card, CardHeader } from '../../../ui/Card/Card';
import type { Recommendation } from '../types';
import styles from './TestMe.module.css';

/**
 * What to do next. The server picks the learner's weakest topic — or the one they just missed —
 * so this is the only decision the results page asks anyone to make.
 */
export function RecommendationCard({ recommendation }: { recommendation: Recommendation | null }) {
  if (!recommendation) return null;
  return (
    <Card className={styles.recommendation} padding="lg">
      <CardHeader
        title={(
          <span className={styles.recommendationTitle}>
            <IoTelescopeOutline aria-hidden />
            Next for you
          </span>
        )}
        subtitle="Based on everything you have answered so far."
      />
      <p className={styles.recommendationTopic}>{recommendation.label}</p>
      <ButtonLink to={recommendation.url} variant="primary" trailingIcon={<IoArrowForward />}>
        Practise this topic
      </ButtonLink>
    </Card>
  );
}
