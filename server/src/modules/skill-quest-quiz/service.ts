/**
 * Turning a Skill Quest topic into a quiz (#638).
 *
 * The curriculum is the admin Content Manager's: Topic → Unit → SchoolSubject → Grade → KeyStage,
 * all in Mongo, which is what Skill Quest keeps (`CLAUDE.md`). The engine tool takes the names, so
 * this resolves them and holds the pool; the engine holds nothing.
 *
 * The one rule everything here serves: **a learner is marked against a question we have checked
 * and stored, never against anything the browser sends back.**
 */

import crypto from 'node:crypto';
import { isValidObjectId } from 'mongoose';
import type { EngineGateway, EngineUserContext } from '../../core/engineGateway/index.js';
import { AppError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import Grade from '../../legacy/models/Grade.js';
import KeyStage from '../../legacy/models/KeyStage.js';
import Quiz from '../../legacy/models/Quiz.js';
import SchoolSubject from '../../legacy/models/SchoolSubject.js';
import Topic from '../../legacy/models/Topic.js';
import Unit from '../../legacy/models/Unit.js';
import { canonicalQuizSubject } from '../../legacy/utils/canonicalSubject.js';
import { TopicQuizPool, TopicQuizSession, type GeneratedQuestion } from './model.js';
import { isAnswerable, usableOptionCounts, usableVisual } from '../../core/visuals/index.js';

const ENGINE_TOOL = '/tools/skill-quest-quiz';

/**
 * Questions in one quiz.
 *
 * Ten, not the five Skill Quest started with: five is a warm-up, and the topic pages already
 * promise "10 MCQs" in their own titles. Everything below is a multiple of this rather than a
 * number of its own, so the next change is one line.
 */
export const QUESTIONS_PER_QUIZ = 10;

/**
 * A pool this size gives a retake different questions without generating every time.
 *
 * Three quizzes' worth. At two, a learner who sat the quiz twice would see every question they
 * had just answered the second time round, which is the one thing a pool exists to avoid.
 */
export const POOL_TARGET = QUESTIONS_PER_QUIZ * 3;

/** Below this, the pool is topped up — in the background, once there is enough to serve. */
export const POOL_MIN = QUESTIONS_PER_QUIZ * 2;

/** How many to ask for in one top-up. Enough variety, short enough that nobody waits twice. */
export const BATCH_SIZE = 10;

/**
 * What a cold topic generates **before the learner sees anything** (#698).
 *
 * Exactly what the quiz needs, plus two. Asking for a full pool made the first learner on a topic
 * wait for work they were not about to do, to fill a pool the background top-up fills just as
 * well once they are already answering. The two spare cover a question or two failing validation,
 * which is the only reason to ask for more than the quiz needs — ask for exactly ten and one
 * rejection turns into `QUIZ_NOT_READY` for somebody who was about to sit a quiz.
 */
export const COLD_BATCH = QUESTIONS_PER_QUIZ + 2;

/** How long an unfinished quiz stays markable. */
export const SESSION_HOURS = 6;

export type Band = 'foundation' | 'mixed' | 'higher';

export type QuizTarget = {
  /** The id in the url — an admin `Quiz` or a `Topic`. Returned so the client keeps its own. */
  id: string;
  topicId: string;
  title: string;
  subject: string;
  unit: string;
  passThresholdPct: number;
  labels: {
    keyStage: string;
    yearGroup: string;
    subject: string;
    unit: string;
    topic: string;
  };
};

/** A topic's position, in the words an admin typed into the Content Manager. */
async function labelsFor(topicDoc: Record<string, unknown>): Promise<QuizTarget['labels']> {
  const [unit, subject, grade] = await Promise.all([
    topicDoc.unitId ? Unit.findById(topicDoc.unitId).lean() : null,
    topicDoc.subjectId ? SchoolSubject.findById(topicDoc.subjectId).lean() : null,
    topicDoc.gradeId ? Grade.findById(topicDoc.gradeId).lean() : null,
  ]);
  const keyStage = grade?.keyStageId ? await KeyStage.findById(grade.keyStageId).lean() : null;
  return {
    // A quiz pitched at the wrong key stage is the one mistake a learner notices immediately, so
    // the stage falls back to the grade's name rather than to nothing.
    keyStage: String(keyStage?.name || keyStage?.key || grade?.name || 'KS3').trim(),
    yearGroup: String(grade?.name || '').trim(),
    subject: String(subject?.name || subject?.key || '').trim() || 'General',
    unit: String(unit?.name || '').trim(),
    topic: String(topicDoc.name || '').trim(),
  };
}

/**
 * What the id in `/quiz/:id` refers to.
 *
 * An admin `Quiz` first, so every link, bookmark and progress row that already exists keeps
 * working — its questions are ignored, its position is not. Otherwise a `Topic` straight off,
 * which is how a topic nobody has hand-built a quiz for gets one.
 */
export async function resolveTarget(id: string): Promise<QuizTarget | null> {
  if (!isValidObjectId(id)) return null;

  const quiz = (await Quiz.findById(id).lean()) as Record<string, unknown> | null;
  const topicId = quiz?.topicId ? String(quiz.topicId) : id;
  const topic = (await Topic.findById(topicId).lean()) as Record<string, unknown> | null;
  if (!topic) return null;

  const labels = await labelsFor(topic);
  const subject = canonicalQuizSubject(labels.subject) || 'maths';
  return {
    id,
    topicId: String(topic._id),
    title: String(quiz?.title || `${labels.topic} quiz`),
    subject,
    unit: labels.unit,
    passThresholdPct: Number(quiz?.passThresholdPct ?? 70),
    labels,
  };
}

/** A renamed topic or a moved unit is a different question set, so the key covers all of it. */
function labelsKey(labels: QuizTarget['labels']): string {
  return crypto
    .createHash('sha256')
    .update([labels.keyStage, labels.yearGroup, labels.subject, labels.unit, labels.topic].join('|'))
    .digest('hex')
    .slice(0, 24);
}

type EngineQuestion = {
  id: string;
  stem: string;
  options?: string[] | null;
  correctIndex?: number | null;
  explanation?: string;
  difficulty?: string;
  visual?: unknown;
  optionCounts?: number[];
  optionObject?: string;
};

function stored(question: EngineQuestion): GeneratedQuestion | null {
  const choices = (question.options ?? []).map((choice) => String(choice));
  const correctIndex = Number(question.correctIndex);
  // The engine checks all of this before answering; checking it again here is cheap, and the
  // alternative is marking a child against a question with no right answer.
  if (choices.length < 2 || !Number.isInteger(correctIndex)) return null;
  if (correctIndex < 0 || correctIndex >= choices.length) return null;
  const text = String(question.stem || '').trim();
  if (!text) return null;

  const visual = usableVisual(question.visual);
  const optionCounts = usableOptionCounts(question.optionCounts, choices.length);
  // A question that tells the learner to look at something, with nothing to look at, is not a
  // hard question — it has no answer. It does not go in the pool (#911).
  if (!isAnswerable({ text, visual, optionCounts })) return null;

  return {
    questionId: String(question.id),
    text,
    choices,
    correctIndex,
    explanation: String(question.explanation || ''),
    difficulty: String(question.difficulty || 'foundation'),
    visual,
    optionCounts,
    optionObject: String(question.optionObject || 'circle'),
  };
}

export type PoolDeps = {
  engine: EngineGateway | null;
  user: EngineUserContext;
  /**
   * How work that outlives the request is run (#698).
   *
   * Topping the pool up happens after the learner already has their quiz, so it must not be
   * awaited and must not be able to fail their request. Injected rather than detached inline so a
   * test can await it instead of racing it — unawaited promises leaking between test files is its
   * own kind of bug.
   */
  background?: (work: () => Promise<void>) => void;
};

/** Detached, and loud in the log rather than silent, because nobody is waiting to be told. */
function detach(work: () => Promise<void>): void {
  void work().catch((err: unknown) => {
    logger.warn(
      { reason: err instanceof Error ? err.message : String(err) },
      'skill quest quiz background top-up failed',
    );
  });
}

let backgroundRunner: (work: () => Promise<void>) => void = detach;

/**
 * Replace how detached work is run. **Tests only.**
 *
 * A request that returns before its top-up finishes is the whole point in production, and a
 * menace in a test: the write lands after the case that triggered it has moved on, in whatever
 * file runs next. Tests set a collector here and await it, so the top-up is observed rather than
 * raced.
 */
export function setBackgroundRunner(runner: (work: () => Promise<void>) => void): void {
  backgroundRunner = runner;
}

/**
 * Which generation the pool holds. Must match `prompts.VERSION` in the engine tool.
 *
 * The pool is keyed on this, so a bump is also a clean sweep: @1 wrote questions that asked a
 * learner to count objects it never described, and rather than hunt for them in Mongo, @2 simply
 * never reads that row again (#911). The old questions stay where they are and stop being served.
 */
const PROMPT_VERSION = 'skill-quest-quiz.topic@3';

const notReady = () =>
  new AppError('QUIZ_NOT_READY', 503, 'This quiz is not ready yet. Please try again shortly.');

/**
 * The questions this topic currently has.
 *
 * Read lean, and every write below is a single atomic update rather than hydrate-mutate-save.
 * Two learners can open a cold topic at the same moment, and the background top-up runs while
 * other requests are touching the same row — loading a document, holding it across an engine call
 * and then saving it loses one of those writes, or fails the save outright on the version check.
 */
async function questionsFor(target: QuizTarget, band: Band): Promise<GeneratedQuestion[]> {
  const key = labelsKey(target.labels);
  const where = { topicId: target.topicId, band, promptVersion: PROMPT_VERSION };
  const row = (await TopicQuizPool.findOne(where).lean()) as {
    labelsKey?: string;
    questions?: GeneratedQuestion[];
  } | null;
  if (!row) return [];

  if (row.labelsKey && row.labelsKey !== key) {
    // The topic moved or was renamed under us; its old questions are about somewhere else.
    await TopicQuizPool.updateOne(where, { $set: { questions: [], labelsKey: key } });
    return [];
  }
  // Checked on the way out as well as the way in: a pool is shared and long-lived, and the
  // invariant we actually care about is that no learner is shown an unanswerable question —
  // not that we were careful on the day it was written (#911).
  return (row.questions ?? []).filter(isAnswerable);
}

/**
 * One generation call, folded into the pool. Returns the pool's questions afterwards.
 *
 * Re-read inside rather than trusted from the caller: this also runs in the background, by which
 * time another request may have added to the same pool.
 */
async function generateInto(
  target: QuizTarget,
  band: Band,
  deps: PoolDeps,
  count: number,
): Promise<GeneratedQuestion[]> {
  const engine = deps.engine;
  if (!engine) return questionsFor(target, band);

  const existing = await questionsFor(target, band);
  const batch = await engine.post<{ questions: EngineQuestion[] }>(`${ENGINE_TOOL}/generate`, {
    body: {
      labels: target.labels,
      count,
      difficulty: band,
      // Never write a question the pool already holds.
      avoid: existing.slice(0, 40).map((question) => question.text),
    },
    user: deps.user,
  });

  const seen = new Set(existing.map((question) => question.text.trim().toLowerCase()));
  const fresh = (batch.questions || [])
    .map(stored)
    .filter((question): question is GeneratedQuestion => question !== null)
    .filter((question) => !seen.has(question.text.trim().toLowerCase()));
  if (fresh.length === 0) return existing;

  // `$push` with `$slice` keeps the newest `POOL_TARGET` in one step, so a concurrent write adds
  // to this one rather than replacing it.
  const updated = (await TopicQuizPool.findOneAndUpdate(
    { topicId: target.topicId, band, promptVersion: PROMPT_VERSION },
    {
      $set: { labelsKey: labelsKey(target.labels), lastGeneratedAt: new Date() },
      $push: { questions: { $each: fresh, $slice: -POOL_TARGET } },
    },
    { upsert: true, new: true },
  ).lean()) as { questions?: GeneratedQuestion[] } | null;
  return updated?.questions ?? [];
}

/**
 * Enough questions to serve a quiz, generating only what the learner is waiting for (#698).
 *
 * The shape of it:
 *
 * - **Pool already full** (`POOL_MIN` or more): return it, generate nothing.
 * - **Enough to serve but thin**: return it *now* and top up behind the learner's back, so the
 *   person who found the pool half-empty is not the one who pays to fill it.
 * - **Cold**: generate `COLD_BATCH` — five questions plus two spare, not the twenty the pool
 *   wants — then hand over and let the background fill the rest.
 *
 * A generation failure with enough already banked is not an error; the learner gets their quiz.
 * It is only an error when there is nothing to serve.
 */
export async function ensurePool(
  target: QuizTarget,
  band: Band,
  deps: PoolDeps,
): Promise<GeneratedQuestion[]> {
  const background = deps.background ?? backgroundRunner;
  const existing = await questionsFor(target, band);
  if (existing.length >= POOL_MIN) return existing;

  if (!deps.engine) {
    if (existing.length >= QUESTIONS_PER_QUIZ) return existing;
    throw notReady();
  }

  /** Fill the pool the rest of the way, for the next learner and for the retake. */
  const topUpLater = () =>
    background(async () => {
      const held = await questionsFor(target, band);
      const wanted = POOL_TARGET - held.length;
      if (wanted <= 0) return;
      await generateInto(target, band, deps, Math.min(BATCH_SIZE, wanted));
    });

  // Already enough to ask: serve it and fill up afterwards.
  if (existing.length >= QUESTIONS_PER_QUIZ) {
    topUpLater();
    return existing;
  }

  let questions = existing;
  try {
    questions = await generateInto(target, band, deps, COLD_BATCH);
  } catch (err) {
    logger.warn(
      { topicId: target.topicId, reason: err instanceof Error ? err.message : String(err) },
      'skill quest quiz generation failed',
    );
    // A pool with enough to ask is better than an error; an empty one has nothing to offer.
    if (existing.length >= QUESTIONS_PER_QUIZ) return existing;
    throw notReady();
  }

  if (questions.length < QUESTIONS_PER_QUIZ) {
    throw notReady();
  }
  topUpLater();
  return questions;
}

/** Fisher-Yates over a copy: a retake should not be the same five in the same order. */
export function pick<T>(items: T[], count: number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

/** A fresh set of questions for this learner, stored with its answers for marking. */
export async function startSession(
  target: QuizTarget,
  band: Band,
  userId: string,
  pool: GeneratedQuestion[],
) {
  return TopicQuizSession.create({
    userId,
    targetId: target.id,
    topicId: target.topicId,
    subject: target.subject,
    unit: target.unit,
    title: target.title,
    band,
    passThresholdPct: target.passThresholdPct,
    questions: pick(pool, QUESTIONS_PER_QUIZ),
    expiresAt: new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000),
  });
}

/** The quiz this learner is in the middle of, if it is still live. */
export async function openSession(targetId: string, userId: string) {
  return TopicQuizSession.findOne({
    userId,
    targetId,
    submittedAt: null,
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });
}

/** The last quiz this learner finished on this target, for the topic page's mastery badge. */
export async function lastSubmittedSession(targetId: string, userId: string) {
  return TopicQuizSession.findOne({ userId, targetId, submittedAt: { $ne: null } }).sort({
    submittedAt: -1,
  });
}

export type Marked = {
  correct: number;
  total: number;
  scorePct: number;
  passed: boolean;
  review: Array<{
    qi: number;
    isCorrect: boolean;
    correctIndex: number;
    correctText: string;
    yourIndex: number | null;
    yourText: string;
    explanation: string;
  }>;
};

/**
 * Mark a submission against the stored questions.
 *
 * The same `review` shape the results screen reads: one row per question, in the order asked.
 */
export function mark(questions: GeneratedQuestion[], answers: unknown[], passThresholdPct: number): Marked {
  const total = questions.length;
  let correct = 0;
  const review = questions.map((question, index) => {
    const given = answers[index];
    const yourIndex = Number.isInteger(given) ? Number(given) : null;
    const isCorrect = yourIndex === question.correctIndex;
    if (isCorrect) correct += 1;
    return {
      qi: index,
      isCorrect,
      correctIndex: question.correctIndex,
      correctText: question.choices[question.correctIndex] ?? '',
      yourIndex,
      yourText: yourIndex === null ? '' : (question.choices[yourIndex] ?? ''),
      explanation: question.explanation,
    };
  });
  const scorePct = total > 0 ? Math.round((correct / total) * 100) : 0;
  return { correct, total, scorePct, passed: scorePct >= passThresholdPct, review };
}
