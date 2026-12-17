import type { TopicEngagementRecord, TopicResourceFlags } from '../../core/skill-quest/topicEngagement';
import {
  isPartSatisfied,
  resolveRequiredParts,
  TOPIC_PART_MASTERY_PERCENT,
} from '../../core/skill-quest/topicEngagement';

export type TopicQuizStatus = {
  attempt?: { scorePct?: number; passed?: boolean } | null;
  status?: string;
};

export function topicMasteryView(
  quizStatus: TopicQuizStatus | null | undefined,
  engagement?: TopicEngagementRecord | null,
  resourceFlags?: TopicResourceFlags,
) {
  const rawScore = quizStatus?.attempt?.scorePct;
  const hasScore = typeof rawScore === 'number' && !Number.isNaN(rawScore);
  if (hasScore && rawScore >= 100) {
    return { progress: 100, label: 'Sub unit complete' };
  }

  const flags = resourceFlags || { hasVideos: false, hasSlides: false, hasWorksheets: false };
  const parts = resolveRequiredParts(engagement, flags);
  const satisfied = parts.filter((part) => isPartSatisfied(engagement, part)).length;
  const progress = Math.min(100, satisfied * TOPIC_PART_MASTERY_PERCENT);

  if (progress === 0) {
    return { progress: 0, label: 'Not yet tested' };
  }

  const allLessonsDone = parts.length > 0 && satisfied >= parts.length;
  if (allLessonsDone) {
    return {
      progress,
      label: hasScore ? `${Math.round(rawScore)}% on quiz — score 100% to finish` : 'Finish the quiz for 100%',
    };
  }

  return {
    progress,
    label: `${progress}% toward mastery`,
  };
}
