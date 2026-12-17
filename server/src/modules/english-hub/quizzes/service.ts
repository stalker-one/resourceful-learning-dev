/**
 * English Hub quizzes and Act by Act (#928).
 *
 * Act by Act is built from the imported full text (#925) rather than a store of its own: an act
 * is a part of the text, its scenes are that part's scenes with their recaps, and its quotes are
 * the noted lines. So the page works as soon as a text is published, and stays in step with every
 * admin edit to it. Its quick check is the act's published quiz, when there is one.
 */

import type { Types } from 'mongoose';
import type { EngineGateway, EngineUserContext } from '../../../core/engineGateway/index.js';
import { AppError } from '../../../core/errors/index.js';
import { recordActivity, XP_PER_CORRECT } from '../../../core/learningProfile/index.js';
import { logger } from '../../../core/logger/index.js';
import { EnglishHubFullText, EnglishHubScene, type FullTextDoc, type SceneAttrs } from '../fullText/model.js';
import {
  EnglishHubQuiz,
  EnglishHubQuizAttempt,
  EnglishHubQuizGeneration,
  type QuizAttrs,
  type QuizGenerationDoc,
  type QuizKind,
} from './model.js';
import { quizSet } from './schemas.js';

export const QUIZZES_PATH = '/tools/english-hub/quizzes';
export const FINAL_KEY = 'final';

export const quizNotFound = () => new AppError('ENGLISH_HUB_QUIZ_NOT_FOUND', 404, 'This quiz is not available yet');

// —— learner views ——

/** The client's `Quiz` shape. The answer travels with the question: the page marks as you go. */
export function quizView(quiz: QuizAttrs) {
  return {
    key: quiz.key,
    kind: quiz.kind,
    title: quiz.title,
    questions: quiz.questions.map((q) => ({
      id: q.id,
      tag: q.tag,
      prompt: q.prompt,
      options: q.options.map((o) => ({ id: o.id, label: o.label })),
      answerId: q.answerId,
      explanation: q.explanation,
      ...(q.takeaway ? { takeaway: q.takeaway } : {}),
    })),
  };
}

/** The learner view plus what only an admin needs: status, and each question's source scene. */
export function adminQuizView(quiz: QuizAttrs) {
  const view = quizView(quiz);
  return {
    ...view,
    status: quiz.status,
    publishedAt: quiz.publishedAt,
    questions: view.questions.map((q, i) => ({ ...q, sceneKey: quiz.questions[i]?.sceneKey ?? null })),
  };
}

/** Quiz keys of `kind` this learner has sat for this article: what "completed" means. */
export async function completedKeys(userId: string, articleId: Types.ObjectId | string, kind: QuizKind) {
  const keys = (await EnglishHubQuizAttempt.distinct('quizKey', { userId, articleId, kind })) as string[];
  return keys.sort();
}

/** Grade on the server, award XP on the first sitting only, record the activity. */
export async function gradeAttempt(
  userId: string,
  articleId: Types.ObjectId | string,
  quiz: QuizAttrs,
  answers: { questionId: string; optionId: string }[],
) {
  const chosen = new Map(answers.map((a) => [a.questionId, a.optionId]));
  const correct = quiz.questions.filter((q) => chosen.get(q.id) === q.answerId).length;
  const total = quiz.questions.length;
  const firstTime = !(await EnglishHubQuizAttempt.exists({ userId, articleId, quizKey: quiz.key }));
  const xpAwarded = firstTime ? correct * XP_PER_CORRECT : 0;

  await EnglishHubQuizAttempt.create({
    userId,
    articleId,
    quizKey: quiz.key,
    kind: quiz.kind,
    correct,
    total,
    xpAwarded,
    answers: answers.filter((a) => quiz.questions.some((q) => q.id === a.questionId)),
  });
  recordActivity({
    userId,
    feature: 'english-hub',
    kind: 'english-hub.quiz',
    ref: quiz.key,
    meta: { correct, total, xp: xpAwarded },
  }).catch((error: unknown) => {
    logger.warn({ quiz: quiz.key, reason: String(error) }, 'english hub quiz activity not recorded');
  });

  return { correct, total, xpAwarded, completedKeys: await completedKeys(userId, articleId, quiz.kind) };
}

// —— Act by Act, from the full text ——

type SceneRow = Pick<SceneAttrs, 'key' | 'partKey' | 'label' | 'title' | 'lines' | 'notes' | 'recap'>;

function firstSentence(text: string): string {
  const match = text.match(/^.*?[.!?](\s|$)/);
  return (match ? match[0] : text).trim();
}

function speakerOf(scene: SceneRow, quote: string): string {
  const needle = quote.trim().toLowerCase();
  let speaker = '';
  for (const line of scene.lines) {
    if (line.speaker) speaker = line.speaker;
    if (needle && line.text.toLowerCase().includes(needle.slice(0, 40))) return speaker;
  }
  return '';
}

export function actSummaries(text: FullTextDoc) {
  return text.parts.map((part) => ({
    key: part.key,
    label: part.label,
    title: part.scenes[0]?.title ?? '',
  }));
}

/** One act in the client's `Act` shape, from its scenes. */
export function buildAct(
  text: FullTextDoc,
  partKey: string,
  scenes: SceneRow[],
  quizKey: string | null,
) {
  const part = text.parts.find((p) => p.key === partKey);
  if (!part) return null;
  const recaps = scenes.map((s) => s.recap).filter((r): r is NonNullable<SceneRow['recap']> => Boolean(r));
  const actScenes = scenes.map((scene) => {
    const note = scene.notes[0];
    const quote = scene.recap?.quote || note?.quote || '';
    return {
      sceneKey: scene.key,
      label: scene.label,
      title: scene.title,
      blurb: firstSentence(scene.recap?.whatHappened ?? ''),
      imageUrl: '',
      whatHappens: scene.recap?.whatHappened ?? '',
      whyItMatters: scene.recap?.whyItMatters ?? '',
      quote: quote ? { text: quote, speaker: speakerOf(scene, quote) } : null,
      keyAnalysis: note?.analysis || note?.meaning || '',
      themes: [...new Set(scene.notes.flatMap((n) => n.related.filter((r) => r.kind === 'theme').map((r) => r.label.replace(/^Themes?:\s*/i, ''))))],
      characters: [...new Set(scene.lines.map((l) => l.speaker).filter((s): s is string => Boolean(s)))]
        .slice(0, 6)
        .map((name) => ({ name, imageUrl: '' })),
    };
  });
  const quotes = scenes
    .flatMap((scene) =>
      scene.notes.map((note) => ({
        text: note.quote,
        speaker: speakerOf(scene, note.quote),
        sceneKey: scene.key,
        sceneLabel: scene.label,
        meaning: note.meaning,
        usefulFor: note.related.map((r) => r.label.replace(/^\w+:\s*/, '')),
        imageUrl: '',
      })),
    )
    .slice(0, 6);
  return {
    key: part.key,
    label: part.label,
    title: part.scenes[0]?.title ?? part.label,
    heading: part.label,
    tagline: firstSentence(recaps[0]?.whyItMatters ?? ''),
    imageUrl: '',
    summary: recaps.map((r) => firstSentence(r.whatHappened)).join(' '),
    keyPoints: scenes
      .filter((s) => s.recap)
      .slice(0, 4)
      .map((s) => ({ title: s.title || s.label, text: firstSentence(s.recap!.whyItMatters || s.recap!.whatHappened) })),
    scenes: actScenes,
    quotes,
    quoteTip: 'Learn a few quotes well: know who says them, when, and what they show.',
    quizKey,
  };
}

export async function scenesOfPart(articleId: Types.ObjectId | string, partKey: string) {
  return (await EnglishHubScene.find({ articleId, partKey })
    .sort({ order: 1 })
    .select('key partKey label title lines notes recap')
    .lean()) as SceneRow[];
}

// —— generation through the engine (#927) ——

export async function generationOf(articleId: Types.ObjectId | string): Promise<QuizGenerationDoc | null> {
  return (await EnglishHubQuizGeneration.findOne({ articleId }).exec()) as QuizGenerationDoc | null;
}

/** The stored text as the engine's `QuizPart[]`. */
export async function engineParts(text: FullTextDoc) {
  const scenes = (await EnglishHubScene.find({ articleId: text.articleId })
    .sort({ order: 1 })
    .select('key partKey label title lines notes recap')
    .lean()) as SceneRow[];
  return text.parts.map((part) => ({
    key: part.key,
    label: part.label,
    scenes: scenes
      .filter((s) => s.partKey === part.key)
      .map((s) => ({
        key: s.key,
        label: s.label,
        title: s.title,
        lines: s.lines.map((l) => ({ id: l.id, kind: l.kind, speaker: l.speaker ?? null, text: l.text, noteId: l.noteId ?? null })),
        notes: s.notes.map((n) => ({
          id: n.id,
          quote: n.quote,
          meaning: n.meaning,
          simpleEnglish: n.simpleEnglish,
          whyItMatters: n.whyItMatters,
          analysis: n.analysis ?? null,
          related: n.related.map((r) => ({ kind: r.kind, label: r.label, sectionKey: r.sectionKey })),
        })),
        recap: s.recap
          ? { whatHappened: s.recap.whatHappened, whyItMatters: s.recap.whyItMatters, quote: s.recap.quote, checkHref: null }
          : null,
      })),
  }));
}

export async function startGeneration(
  engine: EngineGateway,
  article: { _id: Types.ObjectId; title: string },
  includeFinal: boolean,
  user: EngineUserContext,
) {
  const text = (await EnglishHubFullText.findOne({ articleId: article._id }).exec()) as FullTextDoc | null;
  if (!text || text.parts.length === 0) {
    throw AppError.badRequest('ENGLISH_HUB_NO_TEXT', 'Import the full text before generating quizzes');
  }
  const accepted = await engine.post<{ jobId: string }>(QUIZZES_PATH, {
    body: { articleTitle: article.title, parts: await engineParts(text), includeFinal },
    user,
  });
  if (!accepted?.jobId) throw new AppError('ENGLISH_HUB_QUIZZES_FAILED', 502, 'Quiz generation could not be started');
  await EnglishHubQuizGeneration.updateOne(
    { articleId: article._id },
    { $set: { status: 'running', jobId: accepted.jobId, percent: 0, stage: 'queued', error: '', warnings: [] } },
    { upsert: true },
  );
  return accepted.jobId;
}

type EngineJob = {
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
  stage?: string | null;
  percent?: number | null;
  result?: { output?: unknown } | null;
  error?: { message?: string } | null;
};

/** Store the job's quizzes as drafts the first time it is seen finished. */
export async function pollGeneration(engine: EngineGateway, gen: QuizGenerationDoc, user: EngineUserContext) {
  if (gen.status !== 'running' || !gen.jobId) return gen;
  const job = await engine.get<EngineJob>(`/jobs/${encodeURIComponent(gen.jobId)}`, { user });
  if (job.status === 'succeeded') {
    const parsed = quizSet.safeParse(job.result?.output);
    if (!parsed.success) {
      gen.status = 'failed';
      gen.error = 'The quizzes came back in a shape the hub cannot store';
      await gen.save();
      return gen;
    }
    if (gen.savedJobId !== gen.jobId) {
      for (const quiz of parsed.data.quizzes) {
        await EnglishHubQuiz.updateOne(
          { articleId: gen.articleId, key: quiz.key },
          {
            $set: {
              kind: quiz.kind,
              title: quiz.title,
              status: 'draft',
              publishedAt: null,
              questions: quiz.questions.map((q) => ({ ...q, takeaway: q.takeaway ?? null, sceneKey: q.sceneKey ?? null })),
            },
          },
          { upsert: true },
        );
      }
      gen.savedJobId = gen.jobId;
    }
    gen.status = 'succeeded';
    gen.percent = 100;
    gen.stage = 'done';
    gen.warnings = parsed.data.warnings;
    await gen.save();
    return gen;
  }
  if (job.status === 'failed' || job.status === 'cancelled') {
    gen.status = 'failed';
    gen.error = job.error?.message || 'Quiz generation failed';
    await gen.save();
    return gen;
  }
  gen.percent = Number(job.percent ?? 0);
  gen.stage = String(job.stage ?? job.status);
  await gen.save();
  return gen;
}

export function generationView(gen: QuizGenerationDoc | null) {
  return gen
    ? { status: gen.status, percent: gen.percent, stage: gen.stage, error: gen.error || null, warnings: gen.warnings }
    : { status: 'idle', percent: 0, stage: '', error: null, warnings: [] };
}
