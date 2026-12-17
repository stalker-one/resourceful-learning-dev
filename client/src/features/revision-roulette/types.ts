export type RouletteSubject = {
  id: number;
  name: string;
  /** A short glyph for the wheel segment — the subject's initials when nothing better fits. */
  icon: string;
};

export type TaskKind =
  | '5 questions'
  | 'explain a concept'
  | 'watch something'
  | 'solve a problem'
  | 'flashcards'
  | 'mystery challenge';

/**
 * One segment of the wheel: something the learner chose to revise.
 *
 * The curriculum calls it a unit ("Algebra", "Forces"); the learner calls it a topic, which is
 * what the client's design says on screen (#198). The spin lands on a segment and the engine
 * picks a topic inside it — that is the pick on the result card.
 */
export type WheelSegment = {
  unitId: number;
  unitName: string;
  subjectId: number;
  subjectName: string;
};

export const MIN_SEGMENTS = 3;
/** Cap at five so wedges stay wide enough for upright readable labels (#456). */
export const MAX_SEGMENTS = 5;

export type RouletteDraft = {
  subjectIds: number[];
  /** What the learner put on the wheel; empty means "surprise me" from their subjects. */
  segments: WheelSegment[];
  minutes: 5 | 10 | 20;
  /** The learner's curriculum position; topics are drawn from what their year is offered. */
  keyStage: string;
  yearGroup: string;
  /** Topics spun in this sitting — "spin again" moves on rather than repeating. */
  seenTopicIds: number[];
};

export type RouletteResult = {
  /** The spin as stored by the server; completing a challenge quotes this id. */
  id: string;
  subjectId: number;
  subjectName: string;
  unitId: number;
  unitName: string;
  topicId: number;
  topic: string;
  minutes: number;
  status: 'spun' | 'completed';
  task: {
    kind: TaskKind;
    minutes: number;
    activity: { type: string; ref: string; url: string };
    blurb: string;
  };
  didYouKnow: string;
  /** Why the wheel landed here — weak topic, not practised yet, or a refresher. */
  reason: string;
  createdAt?: string;
};

export type SpinHistoryItem = RouletteResult;

export const EMPTY_DRAFT: RouletteDraft = {
  subjectIds: [],
  segments: [],
  minutes: 10,
  keyStage: '',
  yearGroup: '',
  seenTopicIds: [],
};

export const DRAFT_KEY = 'revision-roulette.draft';
