/**
 * Everything the Learning Assistant can recommend (#1254), read from what is live on the site.
 *
 * Every entry is something that exists and opens: a Skill Quest topic in any year (with the
 * parts it really has: video, slides, practice, quiz), a public study pack, a set of past papers,
 * a published English Hub text, or a help page. Tools come from the client, which knows which
 * ones are switched on. The index is rebuilt at most every few minutes, so a topic an admin adds
 * is findable shortly after, and a search never waits on a dozen queries.
 */

import type { Types } from 'mongoose';
import { isFeatureOn } from '../../core/features/index.js';
import Grade from '../../legacy/models/Grade.js';
import KeyStage from '../../legacy/models/KeyStage.js';
import PastPaper from '../../legacy/models/PastPaper.js';
import Quiz from '../../legacy/models/Quiz.js';
import Resource from '../../legacy/models/Resource.js';
import SchoolSubject from '../../legacy/models/SchoolSubject.js';
import StudyPack from '../../legacy/models/StudyPack.js';
import Topic from '../../legacy/models/Topic.js';
import Unit from '../../legacy/models/Unit.js';
import { EnglishHubArticle } from '../english-hub/model.js';
import { HELP_PAGES } from './help.js';
import { indexEntries, type Entry, type Indexed } from './search.js';

/** How long a built index is used before it is read again. */
export const INDEX_TTL_MS = 5 * 60 * 1000;

type Id = Types.ObjectId;
type Named = { _id: Id; name?: string; key?: string; keyStageId?: Id | null };

/** "Key Stage 3" → "KS3"; anything else as it is, tidied. */
export function shortStage(name: string): string {
  const m = /key\s*stage\s*(\d)/i.exec(name);
  return m ? `KS${m[1]}` : tidy(name);
}

/** Names typed into the Content Manager can carry stray spaces ("A Levels "); show them clean. */
export function tidy(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Every line a card shows, tidied once for all kinds of entry. */
export function tidyEntry(entry: Entry): Entry {
  return {
    ...entry,
    title: tidy(entry.title),
    subtitle: tidy(entry.subtitle),
    subject: tidy(entry.subject),
    yearGroup: tidy(entry.yearGroup),
    keyStage: tidy(entry.keyStage),
  };
}

function byId<T extends { _id: Id }>(rows: T[]): Map<string, T> {
  return new Map(rows.map((r) => [String(r._id), r]));
}

const SLIDES_URL = /docs\.google\.com\/presentation|slides\.google|\.pptx?(\?|$)/i;
const YOUTUBE_ID = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;

/** A YouTube video's own poster, so a card shows what the video is. */
export function youtubePoster(url: string | undefined | null): string {
  const id = YOUTUBE_ID.exec(url ?? '')?.[1];
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '';
}

async function topicEntries(): Promise<Entry[]> {
  const [topics, units, subjects, grades, stages, quizTopicIds, tagged] = await Promise.all([
    Topic.find({})
      .select('name unitId subjectId gradeId videoUrl overviewImageUrl resources')
      .lean() as Promise<
      (Named & {
        unitId: Id;
        subjectId: Id;
        gradeId: Id;
        videoUrl?: string;
        overviewImageUrl?: string;
        resources?: { videos?: { url?: string }[]; worksheets?: { url?: string }[] };
      })[]
    >,
    Unit.find({}).select('name').lean() as Promise<Named[]>,
    SchoolSubject.find({}).select('name key').lean() as Promise<Named[]>,
    Grade.find({}).select('name keyStageId').lean() as Promise<Named[]>,
    KeyStage.find({}).select('name').lean() as Promise<Named[]>,
    Quiz.distinct('topicId') as Promise<Id[]>,
    Resource.find({ isPublic: true, tags: { $regex: '^topic:' } })
      .select('tags type url')
      .lean() as Promise<{ tags?: string[]; type?: string; url?: string }[]>,
  ]);
  const unitOf = byId(units);
  const subjectOf = byId(subjects);
  const gradeOf = byId(grades);
  const stageOf = byId(stages);
  // A generated quiz means every topic has one (#638); otherwise only those an admin wrote.
  const everyTopicHasQuiz = isFeatureOn('skill-quest-quiz');
  const quizzes = new Set(quizTopicIds.map(String));
  const slides = new Set<string>();
  const extraVideos = new Map<string, string>();
  for (const r of tagged) {
    const topicTags = (r.tags ?? []).filter((t) => t.startsWith('topic:')).map((t) => t.slice(6));
    const isSlides = r.type === 'google_slide' || SLIDES_URL.test(r.url ?? '');
    const isVideo = r.type === 'video' || r.type === 'youtube_video';
    for (const id of topicTags) {
      if (isSlides) slides.add(id);
      if (isVideo && !extraVideos.has(id)) extraVideos.set(id, r.url ?? '');
    }
  }

  return topics.map((t) => {
    const id = String(t._id);
    const subject = subjectOf.get(String(t.subjectId))?.name ?? '';
    const grade = gradeOf.get(String(t.gradeId));
    const year = grade?.name ?? '';
    const stage = shortStage(stageOf.get(String(grade?.keyStageId ?? ''))?.name ?? '');
    const unit = unitOf.get(String(t.unitId))?.name ?? '';
    const href = `/skill-quest/topic/${id}`;
    const links: Entry['links'] = [];
    if (t.videoUrl || t.resources?.videos?.some((v) => v?.url) || extraVideos.has(id)) {
      links.push({ label: 'Video', href: `${href}?section=video` });
    }
    if (slides.has(id)) links.push({ label: 'Slides', href: `${href}?section=slides` });
    if (t.resources?.worksheets?.some((w) => w?.url)) links.push({ label: 'Practice', href: `${href}?section=worksheet` });
    if (everyTopicHasQuiz || quizzes.has(id)) links.push({ label: 'Quiz', href: `${href}?section=quizzes` });
    return {
      id: `topic:${id}`,
      kind: 'topic' as const,
      title: t.name ?? 'Topic',
      subtitle: [subject, [year, stage && `(${stage})`].filter(Boolean).join(' ')].filter(Boolean).join(' · '),
      subject,
      yearGroup: year,
      keyStage: stage,
      href,
      imageUrl:
        t.overviewImageUrl ||
        youtubePoster(t.videoUrl) ||
        youtubePoster(t.resources?.videos?.find((v) => v?.url)?.url) ||
        youtubePoster(extraVideos.get(id)),
      links,
      state: { gradeId: String(t.gradeId), subjectId: String(t.subjectId), unitId: String(t.unitId) },
      keywords: unit,
    };
  });
}

async function packEntries(): Promise<Entry[]> {
  const [packs, subjects, grades] = await Promise.all([
    StudyPack.find({ isPublic: true })
      .select('title description gradeId subjectId coverImageUrl')
      .lean() as Promise<{ _id: Id; title: string; description?: string; gradeId: Id; subjectId: Id; coverImageUrl?: string }[]>,
    SchoolSubject.find({}).select('name').lean() as Promise<Named[]>,
    Grade.find({}).select('name').lean() as Promise<Named[]>,
  ]);
  const subjectOf = byId(subjects);
  const gradeOf = byId(grades);
  return packs.map((p) => {
    const subject = subjectOf.get(String(p.subjectId))?.name ?? '';
    const year = gradeOf.get(String(p.gradeId))?.name ?? '';
    return {
      id: `pack:${String(p._id)}`,
      kind: 'pack' as const,
      title: p.title,
      subtitle: ['Study pack', subject, year].filter(Boolean).join(' · '),
      subject,
      yearGroup: year,
      keyStage: '',
      href: `/packs/${String(p._id)}`,
      imageUrl: p.coverImageUrl ?? '',
      links: [],
      keywords: `pack revision ${p.description ?? ''}`.slice(0, 300),
    };
  });
}

function titleCase(text: string): string {
  return text.replace(/\b\w/g, (c) => c.toUpperCase());
}

/** One entry per exam stage, subject and board: "AQA GCSE Maths past papers". */
async function paperEntries(): Promise<Entry[]> {
  const [groups, stages] = await Promise.all([
    PastPaper.aggregate<{ _id: { subject: string; board: string; keyStageId: Id | null }; count: number }>([
      { $match: { isPublic: true } },
      { $group: { _id: { subject: '$subject', board: '$board', keyStageId: '$keyStageId' }, count: { $sum: 1 } } },
    ]),
    KeyStage.find({}).select('name').lean() as Promise<Named[]>,
  ]);
  const stageOf = byId(stages);
  return groups
    .filter((g) => g._id.subject)
    .map((g) => {
      const { subject, board, keyStageId } = g._id;
      const stage = keyStageId ? shortStage(stageOf.get(String(keyStageId))?.name ?? '') : '';
      const boardName = board && board !== 'General' ? board : '';
      const query = new URLSearchParams({
        ...(keyStageId ? { keyStage: String(keyStageId) } : {}),
        subject,
        ...(boardName ? { board: boardName } : {}),
      });
      return {
        id: `papers:${String(keyStageId ?? '')}:${subject}:${board}`,
        kind: 'past-paper' as const,
        title: [boardName, stage, titleCase(subject), 'past papers'].filter(Boolean).join(' '),
        subtitle: `${g.count} paper${g.count === 1 ? '' : 's'} with mark schemes`,
        subject: titleCase(subject),
        yearGroup: '',
        keyStage: stage,
        href: `/past-papers?${query.toString()}`,
        imageUrl: '',
        links: [],
        keywords: 'past paper exam papers mark scheme revision',
      };
    });
}

/**
 * Pages the English Hub always has. Macbeth's study pages ship with the client and open even
 * when no article row is published yet (#959). A published article with the same id wins, so the
 * live title, author and image are what Riley shows.
 */
const STANDING_ENGLISH: Entry[] = [
  {
    id: 'english:macbeth',
    kind: 'english',
    title: 'Macbeth',
    subtitle: 'English Hub · William Shakespeare',
    subject: 'English',
    yearGroup: '',
    keyStage: 'GCSE',
    href: '/english-hub/macbeth',
    imageUrl: '',
    links: [],
    keywords:
      'english literature gcse shakespeare play macbeth lady macbeth witches banquo macduff ambition quotes characters themes essay',
  },
  {
    id: 'english:hub',
    kind: 'english',
    title: 'English Hub',
    subtitle: 'GCSE English literature',
    subject: 'English',
    yearGroup: '',
    keyStage: 'GCSE',
    href: '/english-hub',
    imageUrl: '',
    links: [],
    keywords: 'english literature gcse texts plays poems shakespeare hub',
  },
];

async function englishEntries(): Promise<Entry[]> {
  if (!isFeatureOn('english-hub')) return [];
  const articles = (await EnglishHubArticle.find({ published: true })
    .select('title author slug imageUrl category')
    .lean()) as { title: string; author?: string; slug: string; imageUrl?: string; category?: string }[];
  const published = articles.map((a) => ({
    id: `english:${a.slug}`,
    kind: 'english' as const,
    title: a.title,
    subtitle: ['English Hub', a.author].filter(Boolean).join(' · '),
    subject: 'English',
    yearGroup: '',
    keyStage: 'GCSE',
    href: `/english-hub/${a.slug}`,
    imageUrl: a.imageUrl ?? '',
    links: [],
    keywords: `english literature ${a.author ?? ''} ${a.category ?? ''} quotes characters themes essay`,
  }));
  const have = new Set(published.map((entry) => entry.id));
  return [...published, ...STANDING_ENGLISH.filter((entry) => !have.has(entry.id))];
}

/** Reads every source; one that fails leaves the rest searchable. */
export async function buildEntries(): Promise<Entry[]> {
  const parts = await Promise.allSettled([topicEntries(), packEntries(), paperEntries(), englishEntries()]);
  return [...parts.flatMap((p) => (p.status === 'fulfilled' ? p.value : [])), ...HELP_PAGES];
}

let cached: { at: number; index: Indexed[] } | null = null;
let building: Promise<Indexed[]> | null = null;

/** The site's search index, rebuilt when older than {@link INDEX_TTL_MS}. */
export async function siteIndex(now = Date.now()): Promise<Indexed[]> {
  if (cached && now - cached.at < INDEX_TTL_MS) return cached.index;
  if (!building) {
    building = buildEntries()
      .then((entries) => {
        const index = indexEntries(entries.map(tidyEntry));
        cached = { at: Date.now(), index };
        return index;
      })
      .finally(() => {
        building = null;
      });
  }
  return building;
}

/** For tests: forget the built index. */
export function resetSiteIndex(): void {
  cached = null;
  building = null;
}
