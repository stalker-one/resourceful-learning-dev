export const TOPIC_PART_MIN_SECONDS = 90;

/** Sidebar mastery increment per completed lesson section (video, slides, worksheet). */
export const TOPIC_PART_MASTERY_PERCENT = 25;

export type TopicPart = 'video' | 'slides' | 'worksheet';

export type TopicPartProgress = {
  seconds: number;
  completed: boolean;
};

export type TopicEngagementRecord = {
  requiredParts?: TopicPart[];
  video?: TopicPartProgress;
  slides?: TopicPartProgress;
  worksheet?: TopicPartProgress;
  updatedAt?: number;
};

export type TopicResourceFlags = {
  hasVideos: boolean;
  hasSlides: boolean;
  hasWorksheets: boolean;
};

export function requiredTopicParts(flags: TopicResourceFlags): TopicPart[] {
  const parts: TopicPart[] = [];
  if (flags.hasVideos) parts.push('video');
  if (flags.hasSlides) parts.push('slides');
  if (flags.hasWorksheets) parts.push('worksheet');
  return parts;
}

/** Human label for the minimum time on a lesson section (e.g. "1 min 30 sec"). */
export function topicPartMinTimeLabel(minSeconds = TOPIC_PART_MIN_SECONDS): string {
  const mins = Math.floor(minSeconds / 60);
  const secs = minSeconds % 60;
  if (mins > 0 && secs > 0) return `${mins} min ${secs} sec`;
  if (mins > 0) return `${mins} min`;
  return `${secs} sec`;
}

export function isPartSatisfied(
  record: TopicEngagementRecord | null | undefined,
  part: TopicPart,
  minSeconds = TOPIC_PART_MIN_SECONDS,
): boolean {
  const row = record?.[part];
  if (!row) return false;
  if (row.completed) return true;
  return Number(row.seconds || 0) >= minSeconds;
}

const PART_NAV_LABELS: Record<TopicPart, string> = {
  video: 'Watch Video',
  slides: 'Read Slides',
  worksheet: 'Practice',
};

/** Lesson sections that still need the minimum active time before the quiz unlocks. */
export function unsatisfiedTopicParts(
  record: TopicEngagementRecord | null | undefined,
  fallbackFlags: TopicResourceFlags,
  minSeconds = TOPIC_PART_MIN_SECONDS,
): TopicPart[] {
  return resolveRequiredParts(record, fallbackFlags).filter(
    (part) => !isPartSatisfied(record, part, minSeconds),
  );
}

export function topicQuizGateMessage(
  record: TopicEngagementRecord | null | undefined,
  fallbackFlags: TopicResourceFlags,
  minSeconds = TOPIC_PART_MIN_SECONDS,
): string {
  const pending = unsatisfiedTopicParts(record, fallbackFlags, minSeconds);
  if (!pending.length) return '';
  const labels = pending.map((part) => PART_NAV_LABELS[part]);
  if (labels.length === 1) {
    return `Spend time on ${labels[0]} before starting the quiz.`;
  }
  const last = labels.pop();
  return `Spend time on ${labels.join(', ')} and ${last} before starting the quiz.`;
}

export function resolveRequiredParts(
  record: TopicEngagementRecord | null | undefined,
  fallbackFlags: TopicResourceFlags,
): TopicPart[] {
  if (Array.isArray(record?.requiredParts) && record.requiredParts.length > 0) {
    return record.requiredParts;
  }
  return requiredTopicParts(fallbackFlags);
}

export function isTopicEngagementComplete(
  record: TopicEngagementRecord | null | undefined,
  fallbackFlags: TopicResourceFlags,
  minSeconds = TOPIC_PART_MIN_SECONDS,
): boolean {
  const parts = resolveRequiredParts(record, fallbackFlags);
  if (parts.length === 0) return true;
  return parts.every((part) => isPartSatisfied(record, part, minSeconds));
}

export function topicQuizStatusCountsForUnit(status: string): boolean {
  return status === 'stronger' || status === 'champion';
}

/**
 * Unit board progress matches the topic row "Done" badge: quiz mastery (stronger/champion).
 * Lesson engagement still gates starting the topic quiz; once mastery is earned it must count
 * toward N/N and Final Challenge unlock even if local engagement flags are incomplete (#806).
 */
export function topicCountsTowardUnitProgress(
  status: string,
  _record?: TopicEngagementRecord | null,
  _fallbackFlags?: TopicResourceFlags,
): boolean {
  return topicQuizStatusCountsForUnit(status);
}

export function skillResourceFlags(skill: {
  resources?: {
    videoUrl?: string;
    videos?: unknown[];
    worksheets?: unknown[];
  };
}): TopicResourceFlags {
  const videos = skill?.resources?.videos;
  const worksheets = skill?.resources?.worksheets;
  const hasVideos = Boolean(skill?.resources?.videoUrl)
    || (Array.isArray(videos) && videos.length > 0);
  const hasWorksheets = Array.isArray(worksheets) && worksheets.length > 0;
  return { hasVideos, hasSlides: false, hasWorksheets };
}
