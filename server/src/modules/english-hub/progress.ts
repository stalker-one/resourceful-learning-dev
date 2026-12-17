/**
 * A learner's progress through each English Hub text (#997): the share of its study units they
 * have done. A unit is a scene of the published full text (done once read) or a published quiz,
 * act checks and the final quiz alike (done once sat). A text with nothing published yet is 0%.
 */

import type { Types } from 'mongoose';
import { EnglishHubFullText, EnglishHubReadProgress, EnglishHubScene } from './fullText/model.js';
import { EnglishHubQuiz, EnglishHubQuizAttempt } from './quizzes/model.js';
import { EnglishHubSectionContent } from './sections/model.js';

type Row = { articleId: Types.ObjectId };

function bucket(map: Map<string, Set<string>>, articleId: Types.ObjectId, key: string) {
  const id = String(articleId);
  if (!map.has(id)) map.set(id, new Set());
  map.get(id)!.add(key);
}

/** Percent done (0–100) per article id for one learner. */
export async function progressByArticle(
  userId: string,
  articleIds: Types.ObjectId[],
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (!userId || articleIds.length === 0) return result;
  const ids = { $in: articleIds };

  const [texts, quizzes, finals, reads, attempts] = await Promise.all([
    EnglishHubFullText.find({ articleId: ids, status: 'published' }).select('articleId').lean() as Promise<Row[]>,
    EnglishHubQuiz.find({ articleId: ids, status: 'published' }).select('articleId key').lean() as Promise<
      (Row & { key: string })[]
    >,
    EnglishHubSectionContent.find({ articleId: ids, sectionKey: 'final-quiz', status: 'published' })
      .select('articleId data')
      .lean() as Promise<(Row & { data?: { quiz?: { questions?: unknown[] } } | null })[]>,
    EnglishHubReadProgress.find({ userId, articleId: ids }).select('articleId readSceneKeys').lean() as Promise<
      (Row & { readSceneKeys?: string[] })[]
    >,
    EnglishHubQuizAttempt.find({ userId, articleId: ids }).select('articleId quizKey').lean() as Promise<
      (Row & { quizKey: string })[]
    >,
  ]);

  const scenes = (await EnglishHubScene.find({ articleId: { $in: texts.map((t) => t.articleId) } })
    .select('articleId key')
    .lean()) as (Row & { key: string })[];

  const units = new Map<string, Set<string>>();
  for (const s of scenes) bucket(units, s.articleId, `scene:${s.key}`);
  for (const q of quizzes) bucket(units, q.articleId, `quiz:${q.key}`);
  // An imported Final Quiz document is the `final` quiz when no generated one is published.
  for (const f of finals) {
    if (Array.isArray(f.data?.quiz?.questions) && f.data.quiz.questions.length > 0) bucket(units, f.articleId, 'quiz:final');
  }

  const done = new Map<string, Set<string>>();
  for (const r of reads) for (const key of r.readSceneKeys ?? []) bucket(done, r.articleId, `scene:${key}`);
  for (const a of attempts) bucket(done, a.articleId, `quiz:${a.quizKey}`);

  for (const [id, all] of units) {
    const mine = done.get(id);
    const count = mine ? [...all].filter((u) => mine.has(u)).length : 0;
    result.set(id, Math.round((count / all.size) * 100));
  }
  return result;
}
