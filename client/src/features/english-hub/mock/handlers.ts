import { http, HttpResponse } from 'msw';
import { api } from '../../../mock/apiPath';
import type { EnglishHubArticle, EnglishHubBlock, EnglishHubSection } from '../types';
import {
  mockArticles,
  mockBlocks,
  mockCategories,
  mockNav,
  mockOverviewSection,
} from './fixtures';
import { mockAct, mockAct1Quiz, mockActSummaries } from './actFixtures';
import { mockCharacter, mockCharacterSummaries, mockMacbethQuiz } from './characterFixtures';
import { mockFullTextParts, mockFullTextScene, mockFullTextSceneKeys } from './fullTextFixtures';
import { mockAmbitionQuiz, mockTheme, mockThemeSummaries, mockThemesRecommended } from './themeFixtures';
import { mockContext, mockContextQuiz } from './contextFixtures';
import { mockAmbitionEssay, mockEssayQuiz, mockEssaySummaries } from './essayFixtures';
import { mockDaggerExtract, mockExtractQuiz, mockExtractSummaries } from './extractFixtures';
import { mockQuotationsResponse, mockQuoteQuizzes } from './quotationFixtures';

const articles: EnglishHubArticle[] = mockArticles.map((a) => ({ ...a }));
const sections: EnglishHubSection[] = [{ ...mockOverviewSection }];
const blocks: EnglishHubBlock[] = mockBlocks.map((b) => ({ ...b }));
/** Full text exists for Macbeth only, like an article whose import has been published. */
const FULL_TEXT_SLUG = 'macbeth';
let readSceneKeys: string[] = [];
/** Act 2 is already done in the mock so the "n / 5 Acts Completed" bar has something to show. */
let completedActKeys: string[] = ['act-2'];
let completedCharacterKeys: string[] = [];
let completedThemeKeys: string[] = [];
/** Context, essay and extract quizzes complete their own unit; quote practice completes nothing. */
let completedStudyKeys: string[] = [];
/** Two quotes saved and one learned, so My Saved Quotes has something to show. */
let quoteProgress = { savedKeys: ['fair-is-foul', 'unsex-me-here', 'vaulting-ambition'], learnedKeys: ['vaulting-ambition'] };
const quizzes = {
  [mockAct1Quiz.key]: mockAct1Quiz,
  [mockMacbethQuiz.key]: mockMacbethQuiz,
  [mockAmbitionQuiz.key]: mockAmbitionQuiz,
  [mockContextQuiz.key]: mockContextQuiz,
  [mockEssayQuiz.key]: mockEssayQuiz,
  [mockExtractQuiz.key]: mockExtractQuiz,
  ...Object.fromEntries(mockQuoteQuizzes.map((q) => [q.key, q])),
};

/** Admin full text (#952): one record per article id, as the #925 server keeps it. */
type AdminFullText = {
  status: 'draft' | 'published';
  kind: 'play' | 'novel';
  parts: typeof mockFullTextParts;
  titles: Record<string, string>;
  warnings: string[];
  publishedAt: string | null;
  import: { status: 'idle' | 'running' | 'succeeded' | 'failed'; jobId: string | null; percent: number; stage: string; error: string | null; source: string | null };
  polls: number;
};
const adminFullTexts = new Map<string, AdminFullText>();

/** Admin quizzes (#928), per article id: generation finishes on the second poll. */
type AdminQuizzes = {
  generation: { status: 'idle' | 'running' | 'succeeded' | 'failed'; percent: number; stage: string; error: string | null; warnings: string[] };
  polls: number;
  quizzes: Map<string, { status: 'draft' | 'published'; quiz: typeof mockAct1Quiz }>;
};
const adminQuizzes = new Map<string, AdminQuizzes>();

function quizzesOf(articleId: string): AdminQuizzes {
  let entry = adminQuizzes.get(articleId);
  if (!entry) {
    entry = { generation: { status: 'idle', percent: 0, stage: '', error: null, warnings: [] }, polls: 0, quizzes: new Map() };
    adminQuizzes.set(articleId, entry);
  }
  return entry;
}

function adminQuizView(entry: { status: 'draft' | 'published'; quiz: typeof mockAct1Quiz }) {
  return {
    ...entry.quiz,
    status: entry.status,
    publishedAt: entry.status === 'published' ? new Date().toISOString() : null,
    questions: entry.quiz.questions.map((q) => ({ ...q, sceneKey: '1-1' })),
  };
}

function adminFullTextView(t: AdminFullText) {
  const parts = t.parts.map((p) => ({ ...p, scenes: p.scenes.map((s) => ({ ...s, title: t.titles[s.key] ?? s.title })) }));
  const scenes = parts.reduce((n, p) => n + p.scenes.length, 0);
  return {
    status: t.status,
    kind: t.kind,
    parts,
    stats: { parts: parts.length, scenes, lines: scenes * 15, notes: scenes * 3 },
    warnings: t.warnings,
    publishedAt: t.publishedAt,
    import: t.import,
  };
}

/** Admin section content (#961), per article and section: an import finishes on the second poll. */
type SectionRow = {
  status: 'draft' | 'published';
  data: Record<string, unknown> | null;
  warnings: string[];
  importStatus: 'idle' | 'running' | 'succeeded' | 'failed';
  percent: number;
  source: string | null;
  template: Record<string, unknown> | null;
  polls: number;
};
const sectionRows = new Map<string, SectionRow>();

function sectionRow(articleId: string, section: string): SectionRow {
  const id = `${articleId}/${section}`;
  let row = sectionRows.get(id);
  if (!row) {
    row = { status: 'draft', data: null, warnings: [], importStatus: 'idle', percent: 0, source: null, template: null, polls: 0 };
    sectionRows.set(id, row);
  }
  return row;
}

function sectionView(section: string, row: SectionRow) {
  return {
    sectionKey: section,
    status: row.status,
    hasContent: Boolean(row.data),
    liveOnSite: row.status === 'published',
    data: row.data,
    warnings: row.warnings,
    publishedAt: null,
    import: { status: row.importStatus, percent: row.percent, stage: row.importStatus === 'running' ? 'draft' : '', error: null, source: row.source },
  };
}

const fullTextMissing = () =>
  HttpResponse.json({ code: 'NOT_FOUND', message: 'Full text not found' }, { status: 404 });

export const englishHubHandlers = [
  http.post(api('/api/upload'), async ({ request }) => {
    const url = new URL(request.url);
    const folder = url.searchParams.get('folder') || 'files';
    const filename = `mock-${Date.now()}.png`;
    return HttpResponse.json({
      success: true,
      public_id: `${folder}/${filename}`,
      url: `/api/uploads/${folder}/${filename}`,
      storage: 'local',
    });
  }),

  http.get(api('/api/english-hub/categories'), () =>
    HttpResponse.json({ categories: mockCategories }),
  ),

  http.get(api('/api/english-hub/articles'), ({ request }) => {
    const url = new URL(request.url);
    const category = url.searchParams.get('category');
    const published = url.searchParams.get('published') ?? 'true';
    let list = articles.slice();
    if (published !== 'all') {
      list = list.filter((a) => a.published === (published !== 'false'));
    }
    if (category) list = list.filter((a) => a.category === category);
    return HttpResponse.json({ articles: list });
  }),

  http.get(api('/api/english-hub/articles/:slug/full-text'), ({ params }) => {
    if (params.slug !== FULL_TEXT_SLUG) return fullTextMissing();
    return HttpResponse.json({ parts: mockFullTextParts, progress: { readSceneKeys } });
  }),

  http.get(api('/api/english-hub/articles/:slug/full-text/scenes/:sceneKey'), ({ params }) => {
    const sceneKey = String(params.sceneKey);
    const scene = params.slug === FULL_TEXT_SLUG ? mockFullTextScene(sceneKey) : null;
    if (!scene) return fullTextMissing();
    const i = mockFullTextSceneKeys.indexOf(sceneKey);
    return HttpResponse.json({
      scene,
      prevSceneKey: mockFullTextSceneKeys[i - 1] ?? null,
      nextSceneKey: mockFullTextSceneKeys[i + 1] ?? null,
      index: i + 1,
      total: mockFullTextSceneKeys.length,
    });
  }),

  http.post(api('/api/english-hub/articles/:slug/full-text/progress'), async ({ params, request }) => {
    if (params.slug !== FULL_TEXT_SLUG) return fullTextMissing();
    const body = (await request.clone().json().catch(() => ({}))) as { sceneKey?: string };
    if (body.sceneKey && !readSceneKeys.includes(body.sceneKey)) readSceneKeys = [...readSceneKeys, body.sceneKey];
    return HttpResponse.json({ readSceneKeys });
  }),

  http.get(api('/api/english-hub/articles/:slug/acts'), ({ params }) => {
    if (params.slug !== FULL_TEXT_SLUG) return fullTextMissing();
    return HttpResponse.json({ acts: mockActSummaries, progress: { completedActKeys } });
  }),

  http.get(api('/api/english-hub/articles/:slug/acts/:actKey'), ({ params }) => {
    const act = params.slug === FULL_TEXT_SLUG ? mockAct(String(params.actKey)) : null;
    return act ? HttpResponse.json({ act }) : fullTextMissing();
  }),

  http.get(api('/api/english-hub/articles/:slug/characters'), ({ params }) => {
    if (params.slug !== FULL_TEXT_SLUG) return fullTextMissing();
    return HttpResponse.json({ characters: mockCharacterSummaries, progress: { completedCharacterKeys } });
  }),

  http.get(api('/api/english-hub/articles/:slug/characters/:characterKey'), ({ params }) => {
    const character = params.slug === FULL_TEXT_SLUG ? mockCharacter(String(params.characterKey)) : null;
    return character ? HttpResponse.json({ character }) : fullTextMissing();
  }),

  http.get(api('/api/english-hub/articles/:slug/themes'), ({ params }) => {
    if (params.slug !== FULL_TEXT_SLUG) return fullTextMissing();
    return HttpResponse.json({
      themes: mockThemeSummaries,
      recommended: mockThemesRecommended,
      progress: { completedThemeKeys },
    });
  }),

  http.get(api('/api/english-hub/articles/:slug/themes/:themeKey'), ({ params }) => {
    const theme = params.slug === FULL_TEXT_SLUG ? mockTheme(String(params.themeKey)) : null;
    return theme ? HttpResponse.json({ theme }) : fullTextMissing();
  }),

  http.get(api('/api/english-hub/admin/articles/:articleId/full-text'), ({ params }) => {
    const t = adminFullTexts.get(String(params.articleId));
    return t ? HttpResponse.json(adminFullTextView(t)) : fullTextMissing();
  }),

  http.post(api('/api/english-hub/admin/articles/:articleId/full-text/preview'), () =>
    HttpResponse.json({
      parts: mockFullTextParts.map((p) => ({ ...p, scenes: p.scenes.map((s) => ({ ...s, lines: [] })) })),
      stats: { parts: 5, scenes: mockFullTextSceneKeys.length, lines: 2107, notes: 0, skippedFrontMatter: 12 },
      warnings: [],
    }),
  ),

  http.post(api('/api/english-hub/admin/articles/:articleId/full-text/import'), async ({ params, request }) => {
    const form = await request.clone().formData();
    const file = form.get('file');
    const current = adminFullTexts.get(String(params.articleId));
    adminFullTexts.set(String(params.articleId), {
      status: 'draft',
      kind: form.get('kind') === 'novel' ? 'novel' : 'play',
      parts: current?.parts ?? [],
      titles: current?.titles ?? {},
      warnings: [],
      publishedAt: null,
      import: { status: 'running', jobId: 'job-mock', percent: 0, stage: 'queued', error: null, source: file instanceof File ? file.name : 'text' },
      polls: 0,
    });
    return HttpResponse.json({ jobId: 'job-mock', status: 'running' }, { status: 202 });
  }),

  http.get(api('/api/english-hub/admin/articles/:articleId/full-text/import'), ({ params }) => {
    const t = adminFullTexts.get(String(params.articleId));
    if (!t) return fullTextMissing();
    if (t.import.status === 'running') {
      t.polls += 1;
      // Finishes on the second poll: enough to show the progress bar, quick enough to try.
      if (t.polls >= 2) {
        t.parts = mockFullTextParts;
        t.import = { ...t.import, status: 'succeeded', percent: 100, stage: 'done' };
      } else {
        t.import = { ...t.import, percent: 45, stage: 'draft' };
      }
    }
    return HttpResponse.json(adminFullTextView(t));
  }),

  http.patch(api('/api/english-hub/admin/articles/:articleId/full-text'), async ({ params, request }) => {
    const t = adminFullTexts.get(String(params.articleId));
    if (!t) return fullTextMissing();
    const body = (await request.clone().json().catch(() => ({}))) as { published?: boolean };
    t.status = body.published ? 'published' : 'draft';
    t.publishedAt = body.published ? new Date().toISOString() : null;
    return HttpResponse.json(adminFullTextView(t));
  }),

  http.delete(api('/api/english-hub/admin/articles/:articleId/full-text'), ({ params }) => {
    adminFullTexts.delete(String(params.articleId));
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(api('/api/english-hub/admin/articles/:articleId/full-text/scenes/:sceneKey'), ({ params }) => {
    const t = adminFullTexts.get(String(params.articleId));
    const sceneKey = String(params.sceneKey);
    const base = mockFullTextScene(sceneKey);
    if (!t || !base) return fullTextMissing();
    const i = mockFullTextSceneKeys.indexOf(sceneKey);
    return HttpResponse.json({
      scene: { ...base, title: t.titles[sceneKey] ?? base.title },
      prevSceneKey: mockFullTextSceneKeys[i - 1] ?? null,
      nextSceneKey: mockFullTextSceneKeys[i + 1] ?? null,
      index: i + 1,
      total: mockFullTextSceneKeys.length,
    });
  }),

  http.patch(api('/api/english-hub/admin/articles/:articleId/full-text/scenes/:sceneKey'), async ({ params, request }) => {
    const t = adminFullTexts.get(String(params.articleId));
    const sceneKey = String(params.sceneKey);
    const base = mockFullTextScene(sceneKey);
    if (!t || !base) return fullTextMissing();
    const body = (await request.clone().json().catch(() => ({}))) as { title?: string };
    if (body.title) t.titles[sceneKey] = body.title;
    return HttpResponse.json({ scene: { ...base, title: t.titles[sceneKey] ?? base.title } });
  }),

  http.get(api('/api/english-hub/admin/articles/:articleId/quizzes'), ({ params }) => {
    const entry = quizzesOf(String(params.articleId));
    if (entry.generation.status === 'running') {
      entry.polls += 1;
      if (entry.polls >= 2) {
        entry.generation = { status: 'succeeded', percent: 100, stage: 'done', error: null, warnings: [] };
        entry.quizzes.set(mockAct1Quiz.key, { status: 'draft', quiz: mockAct1Quiz });
        entry.quizzes.set('final', { status: 'draft', quiz: { ...mockAct1Quiz, key: 'final', kind: 'final', title: 'Final Quiz: Macbeth' } });
      } else {
        entry.generation = { ...entry.generation, percent: 50, stage: 'draft' };
      }
    }
    return HttpResponse.json({
      generation: entry.generation,
      quizzes: [...entry.quizzes.values()].map(({ status, quiz }) => ({
        key: quiz.key,
        kind: quiz.kind,
        title: quiz.title,
        status,
        questionCount: quiz.questions.length,
      })),
    });
  }),

  http.post(api('/api/english-hub/admin/articles/:articleId/quizzes/generate'), ({ params }) => {
    const entry = quizzesOf(String(params.articleId));
    entry.generation = { status: 'running', percent: 0, stage: 'queued', error: null, warnings: [] };
    entry.polls = 0;
    return HttpResponse.json({ jobId: 'quiz-job', status: 'running' }, { status: 202 });
  }),

  http.get(api('/api/english-hub/admin/articles/:articleId/quizzes/:quizKey'), ({ params }) => {
    const found = quizzesOf(String(params.articleId)).quizzes.get(String(params.quizKey));
    return found ? HttpResponse.json({ quiz: adminQuizView(found) }) : fullTextMissing();
  }),

  http.patch(api('/api/english-hub/admin/articles/:articleId/quizzes/:quizKey'), async ({ params, request }) => {
    const found = quizzesOf(String(params.articleId)).quizzes.get(String(params.quizKey));
    if (!found) return fullTextMissing();
    const body = (await request.clone().json().catch(() => ({}))) as { published?: boolean };
    if (body.published !== undefined) found.status = body.published ? 'published' : 'draft';
    return HttpResponse.json({ quiz: adminQuizView(found) });
  }),

  http.delete(api('/api/english-hub/admin/articles/:articleId/quizzes/:quizKey'), ({ params }) => {
    quizzesOf(String(params.articleId)).quizzes.delete(String(params.quizKey));
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(api('/api/english-hub/admin/articles/:articleId/section-content/:section'), ({ params }) => {
    const section = String(params.section);
    const row = sectionRow(String(params.articleId), section);
    if (row.importStatus === 'running') {
      row.polls += 1;
      if (row.polls >= 2) {
        // The mock "AI" hands back the template it was sent: the page's own shape.
        row.data = row.template;
        row.importStatus = 'succeeded';
        row.percent = 100;
        row.status = 'draft';
      } else {
        row.percent = 50;
      }
    }
    return HttpResponse.json(sectionView(section, row));
  }),

  http.post(api('/api/english-hub/admin/articles/:articleId/section-content/:section/import'), async ({ params, request }) => {
    const form = await request.clone().formData();
    const row = sectionRow(String(params.articleId), String(params.section));
    const file = form.get('file');
    row.template = JSON.parse(String(form.get('template') ?? '{}')) as Record<string, unknown>;
    row.importStatus = 'running';
    row.percent = 0;
    row.polls = 0;
    row.source = file instanceof File ? file.name : 'text';
    return HttpResponse.json({ jobId: 'section-job', status: 'running' }, { status: 202 });
  }),

  http.patch(api('/api/english-hub/admin/articles/:articleId/section-content/:section'), async ({ params, request }) => {
    const section = String(params.section);
    const row = sectionRow(String(params.articleId), section);
    const body = (await request.clone().json().catch(() => ({}))) as { published?: boolean };
    row.status = body.published ? 'published' : 'draft';
    // Publishing the Overview's draft writes it into the Overview's parts (#989).
    const applied = body.published && section === 'overview' ? { applied: ['Hero banner', 'Key facts'] } : {};
    return HttpResponse.json({ ...sectionView(section, row), ...applied });
  }),

  http.patch(api('/api/english-hub/admin/articles/:articleId/section-content/:section/data'), async ({ params, request }) => {
    const section = String(params.section);
    const row = sectionRow(String(params.articleId), section);
    const body = (await request.clone().json().catch(() => ({}))) as { data?: Record<string, unknown> };
    row.data = body.data ?? row.data;
    return HttpResponse.json(sectionView(section, row));
  }),

  // "Let AI decide" (#989): a pasted text that talks about themes is the Themes page; else Characters.
  http.post(api('/api/english-hub/admin/articles/:articleId/ai-upload/detect'), async ({ request }) => {
    const form = await request.clone().formData();
    const text = String(form.get('text') ?? '');
    const themes = /theme/i.test(text);
    return HttpResponse.json({
      sectionKey: themes ? 'themes' : 'characters',
      confidence: 0.9,
      reason: themes ? 'The headings are theme studies.' : 'The headings are character studies.',
      source: 'model',
    });
  }),

  http.patch(api('/api/english-hub/admin/articles/:articleId/section-content/:section/image'), async ({ params, request }) => {
    const section = String(params.section);
    const row = sectionRow(String(params.articleId), section);
    const body = (await request.clone().json().catch(() => ({}))) as { path?: string; url?: string };
    const parts = String(body.path ?? '').split('.');
    let node: unknown = row.data;
    for (const part of parts.slice(0, -1)) node = (node as Record<string, unknown> | null)?.[part];
    if (node && typeof node === 'object') (node as Record<string, unknown>)[parts[parts.length - 1]!] = body.url ?? '';
    return HttpResponse.json(sectionView(section, row));
  }),

  http.delete(api('/api/english-hub/admin/articles/:articleId/section-content/:section'), ({ params }) => {
    sectionRows.delete(`${String(params.articleId)}/${String(params.section)}`);
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(api('/api/english-hub/articles/:slug/context'), ({ params }) => {
    if (params.slug !== FULL_TEXT_SLUG) return fullTextMissing();
    return HttpResponse.json({ context: mockContext, progress: { completedKeys: completedStudyKeys } });
  }),

  http.get(api('/api/english-hub/articles/:slug/quotations'), ({ params }) => {
    if (params.slug !== FULL_TEXT_SLUG) return fullTextMissing();
    return HttpResponse.json({ ...mockQuotationsResponse, progress: quoteProgress });
  }),

  http.put(api('/api/english-hub/articles/:slug/quotations/:quoteKey/progress'), async ({ params, request }) => {
    const key = String(params.quoteKey);
    if (params.slug !== FULL_TEXT_SLUG || !mockQuotationsResponse.quotations.some((q) => q.key === key)) {
      return fullTextMissing();
    }
    const body = (await request.clone().json().catch(() => ({}))) as { saved?: boolean; learned?: boolean };
    const flip = (list: string[], on: boolean | undefined) =>
      on === undefined ? list : on ? [...new Set([...list, key])] : list.filter((k) => k !== key);
    quoteProgress = { savedKeys: flip(quoteProgress.savedKeys, body.saved), learnedKeys: flip(quoteProgress.learnedKeys, body.learned) };
    return HttpResponse.json(quoteProgress);
  }),

  http.get(api('/api/english-hub/articles/:slug/essay-plans'), ({ params }) => {
    if (params.slug !== FULL_TEXT_SLUG) return fullTextMissing();
    return HttpResponse.json({
      essays: mockEssaySummaries,
      guidedKey: mockAmbitionEssay.key,
      progress: { completedKeys: completedStudyKeys.filter((k) => k.startsWith('essay-')).map((k) => k.slice(6)) },
    });
  }),

  http.get(api('/api/english-hub/articles/:slug/essay-plans/:essayKey'), ({ params }) =>
    params.slug === FULL_TEXT_SLUG && params.essayKey === mockAmbitionEssay.key
      ? HttpResponse.json({ essay: mockAmbitionEssay })
      : fullTextMissing(),
  ),

  http.get(api('/api/english-hub/articles/:slug/extracts'), ({ params }) => {
    if (params.slug !== FULL_TEXT_SLUG) return fullTextMissing();
    return HttpResponse.json({
      extracts: mockExtractSummaries,
      progress: { completedKeys: completedStudyKeys.filter((k) => k.startsWith('extract-')).map((k) => k.slice(8)) },
    });
  }),

  http.get(api('/api/english-hub/articles/:slug/extracts/:extractKey'), ({ params }) =>
    params.slug === FULL_TEXT_SLUG && params.extractKey === mockDaggerExtract.key
      ? HttpResponse.json({ extract: mockDaggerExtract })
      : fullTextMissing(),
  ),

  http.get(api('/api/english-hub/articles/:slug/quizzes/:quizKey'), ({ params }) => {
    const quiz = params.slug === FULL_TEXT_SLUG ? quizzes[String(params.quizKey)] : undefined;
    return quiz ? HttpResponse.json({ quiz }) : fullTextMissing();
  }),

  http.post(api('/api/english-hub/articles/:slug/quizzes/:quizKey/attempts'), async ({ params, request }) => {
    const quiz = params.slug === FULL_TEXT_SLUG ? quizzes[String(params.quizKey)] : undefined;
    if (!quiz) return fullTextMissing();
    const body = (await request.clone().json().catch(() => ({}))) as {
      answers?: { questionId: string; optionId: string }[];
    };
    const chosen = new Map((body.answers ?? []).map((a) => [a.questionId, a.optionId]));
    const correct = quiz.questions.filter((q) => chosen.get(q.id) === q.answerId).length;
    // Act checks complete an act (`act-1`); character and theme checks complete their unit
    // (`character-macbeth` → `macbeth`, `theme-ambition` → `ambition`).
    if (/^(context|essay|extract|quotes)-/.test(quiz.key)) {
      // Quote practice can be repeated for ever; context, essay and extract checks complete once.
      const firstTime = !quiz.key.startsWith('quotes-') && !completedStudyKeys.includes(quiz.key);
      if (firstTime) completedStudyKeys = [...completedStudyKeys, quiz.key];
      return HttpResponse.json({
        correct,
        total: quiz.questions.length,
        xpAwarded: firstTime ? 20 : 0,
        completedKeys: completedStudyKeys,
      });
    }
    const kind = quiz.key.startsWith('character-') ? 'character' : quiz.key.startsWith('theme-') ? 'theme' : 'act';
    const unit = kind === 'act' ? quiz.key : quiz.key.slice(kind.length + 1);
    const done = kind === 'character' ? completedCharacterKeys : kind === 'theme' ? completedThemeKeys : completedActKeys;
    const firstTime = !done.includes(unit);
    const completedKeys = firstTime ? [...done, unit] : done;
    if (kind === 'character') completedCharacterKeys = completedKeys;
    else if (kind === 'theme') completedThemeKeys = completedKeys;
    else completedActKeys = completedKeys;
    return HttpResponse.json({ correct, total: quiz.questions.length, xpAwarded: firstTime ? 20 : 0, completedKeys });
  }),

  http.get(api('/api/english-hub/articles/:slug/sections/:sectionKey'), ({ params }) => {
    const article = articles.find((a) => a.slug === params.slug && a.published);
    if (!article) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Article not found' }, { status: 404 });
    }
    const navItem = mockNav.find((item) => item.key === params.sectionKey);
    const section =
      sections.find((s) => s.key === params.sectionKey && s.articleId === article.id)
      ?? (params.sectionKey === 'overview' ? { ...mockOverviewSection, articleId: article.id } : null)
      ?? (navItem
        ? {
            id: `sec_${navItem.key}`,
            articleId: article.id,
            key: navItem.key,
            navGroup: navItem.navGroup,
            navLabel: navItem.navLabel,
            icon: navItem.icon,
            pageEyebrow: '',
            pageTitle: navItem.navLabel,
            pageDescription: '',
            bannerImageUrl: '',
            sortOrder: navItem.sortOrder,
            published: true,
          }
        : null);
    if (!section) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Section not found' }, { status: 404 });
    }
    return HttpResponse.json({
      article,
      nav: mockNav,
      section,
      blocks: blocks.filter((b) => b.sectionId === section.id || section.key === 'overview'),
    });
  }),

  http.get(api('/api/english-hub/articles/:slug'), ({ params }) => {
    const article = articles.find((a) => a.slug === params.slug && a.published);
    if (!article) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Article not found' }, { status: 404 });
    }
    return HttpResponse.json({ article, nav: mockNav });
  }),

  http.post(api('/api/english-hub/articles'), async ({ request }) => {
    const contentType = request.headers.get('content-type') || '';
    let title = '';
    let author = '';
    let category: EnglishHubArticle['category'] = 'shakespeare';
    let summary = '';
    let quoteText = '';
    let quoteAttribution = '';
    let sectionCount = 0;
    let fullTextIncluded = false;
    let sortOrder = 0;
    let published = true;
    let hasFile = false;
    let imageUrl = '';
    if (contentType.includes('application/json')) {
      const body = (await request.json()) as Record<string, unknown>;
      title = String(body.title || '');
      author = String(body.author || '');
      category = String(body.category || 'shakespeare') as EnglishHubArticle['category'];
      summary = String(body.summary || '');
      quoteText = String(body.quoteText || '');
      quoteAttribution = String(body.quoteAttribution || '');
      sectionCount = Number(body.sectionCount || 0);
      fullTextIncluded = body.fullTextIncluded === true || body.fullTextIncluded === 'true';
      sortOrder = Number(body.sortOrder || 0);
      published = body.published !== false && body.published !== 'false';
      imageUrl = String(body.imageUrl || '');
    } else {
      const form = await request.formData();
      title = String(form.get('title') || '');
      author = String(form.get('author') || '');
      category = String(form.get('category') || 'shakespeare') as EnglishHubArticle['category'];
      summary = String(form.get('summary') || '');
      quoteText = String(form.get('quoteText') || '');
      quoteAttribution = String(form.get('quoteAttribution') || '');
      sectionCount = Number(form.get('sectionCount') || 0);
      fullTextIncluded = String(form.get('fullTextIncluded')) === 'true';
      sortOrder = Number(form.get('sortOrder') || 0);
      published = String(form.get('published') ?? 'true') !== 'false';
      hasFile = Boolean(form.get('file'));
    }
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const article: EnglishHubArticle = {
      id: `art_${Date.now()}`,
      title,
      author,
      slug,
      category,
      summary,
      imageUrl: imageUrl || (hasFile ? '/api/uploads/english-hub/mock.png' : ''),
      quoteText,
      quoteAttribution,
      quoteImageUrl: '',
      overviewGlance: {
        heading: '',
        intro: '',
        about: '',
        genre: '',
        year: '',
        characters: '',
        signatureQuote: '',
        themes: [],
        examWhy: '',
        revisionTip: '',
        plotBannerImageUrl: '',
        charactersBannerImageUrl: '',
        themesBannerImageUrl: '',
        plotBandTitle: '',
        plotBandDescription: '',
        charactersBandTitle: '',
        charactersBandDescription: '',
        themesBandTitle: '',
        themesBandDescription: '',
        contextHeading: '',
        contextBody: '',
        contextImageUrl: '',
        faqs: [],
      },
      overviewVideo: {
        enabled: false,
        title: '',
        description: '',
        youtubeUrl: '',
        highlights: [],
      },
      sectionCount,
      fullTextIncluded,
      sortOrder,
      published,
      progressPct: 0,
    };
    articles.push(article);
    return HttpResponse.json({ article, nav: mockNav }, { status: 201 });
  }),

  http.patch(api('/api/english-hub/articles/:id'), async ({ params, request }) => {
    const article = articles.find((a) => a.id === params.id);
    if (!article) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Article not found' }, { status: 404 });
    }
    const body = (await request.json()) as Record<string, unknown>;
    if (typeof body.imageUrl === 'string') article.imageUrl = body.imageUrl;
    if (typeof body.quoteImageUrl === 'string') article.quoteImageUrl = body.quoteImageUrl;
    if (typeof body.quoteText === 'string') article.quoteText = body.quoteText;
    if (typeof body.quoteAttribution === 'string') article.quoteAttribution = body.quoteAttribution;
    if (body.overviewGlance && typeof body.overviewGlance === 'object') {
      const g = body.overviewGlance as Record<string, unknown>;
      article.overviewGlance = {
        ...(article.overviewGlance || {
          heading: '',
          intro: '',
          about: '',
          genre: '',
          year: '',
          characters: '',
          signatureQuote: '',
          themes: [],
          examWhy: '',
          revisionTip: '',
          plotBannerImageUrl: '',
          charactersBannerImageUrl: '',
          themesBannerImageUrl: '',
          plotBandTitle: '',
          plotBandDescription: '',
          charactersBandTitle: '',
          charactersBandDescription: '',
          themesBandTitle: '',
          themesBandDescription: '',
          contextHeading: '',
          contextBody: '',
          contextImageUrl: '',
          faqs: [],
        }),
        ...(typeof g.heading === 'string' ? { heading: g.heading } : {}),
        ...(typeof g.intro === 'string' ? { intro: g.intro } : {}),
        ...(typeof g.about === 'string' ? { about: g.about } : {}),
        ...(typeof g.genre === 'string' ? { genre: g.genre } : {}),
        ...(typeof g.year === 'string' ? { year: g.year } : {}),
        ...(typeof g.characters === 'string' ? { characters: g.characters } : {}),
        ...(typeof g.signatureQuote === 'string' ? { signatureQuote: g.signatureQuote } : {}),
        ...(typeof g.examWhy === 'string' ? { examWhy: g.examWhy } : {}),
        ...(typeof g.revisionTip === 'string' ? { revisionTip: g.revisionTip } : {}),
        ...(typeof g.plotBannerImageUrl === 'string' ? { plotBannerImageUrl: g.plotBannerImageUrl } : {}),
        ...(typeof g.charactersBannerImageUrl === 'string' ? { charactersBannerImageUrl: g.charactersBannerImageUrl } : {}),
        ...(typeof g.themesBannerImageUrl === 'string' ? { themesBannerImageUrl: g.themesBannerImageUrl } : {}),
        ...(typeof g.plotBandTitle === 'string' ? { plotBandTitle: g.plotBandTitle } : {}),
        ...(typeof g.plotBandDescription === 'string' ? { plotBandDescription: g.plotBandDescription } : {}),
        ...(typeof g.charactersBandTitle === 'string' ? { charactersBandTitle: g.charactersBandTitle } : {}),
        ...(typeof g.charactersBandDescription === 'string' ? { charactersBandDescription: g.charactersBandDescription } : {}),
        ...(typeof g.themesBandTitle === 'string' ? { themesBandTitle: g.themesBandTitle } : {}),
        ...(typeof g.themesBandDescription === 'string' ? { themesBandDescription: g.themesBandDescription } : {}),
        ...(typeof g.contextHeading === 'string' ? { contextHeading: g.contextHeading } : {}),
        ...(typeof g.contextBody === 'string' ? { contextBody: g.contextBody } : {}),
        ...(typeof g.contextImageUrl === 'string' ? { contextImageUrl: g.contextImageUrl } : {}),
        ...(Array.isArray(g.faqs)
          ? {
              faqs: g.faqs.map((item) => {
                const row = item as { q?: string; a?: string };
                return { q: String(row.q || ''), a: String(row.a || '') };
              }),
            }
          : {}),
        ...(Array.isArray(g.themes) ? { themes: g.themes.map(String) } : {}),
      };
    }
    if (body.overviewVideo && typeof body.overviewVideo === 'object') {
      const v = body.overviewVideo as Record<string, unknown>;
      article.overviewVideo = {
        ...(article.overviewVideo || {
          enabled: false,
          title: '',
          description: '',
          youtubeUrl: '',
          highlights: [],
        }),
        ...(typeof v.enabled === 'boolean' ? { enabled: v.enabled } : {}),
        ...(typeof v.title === 'string' ? { title: v.title } : {}),
        ...(typeof v.description === 'string' ? { description: v.description } : {}),
        ...(typeof v.youtubeUrl === 'string' ? { youtubeUrl: v.youtubeUrl } : {}),
        ...(Array.isArray(v.highlights)
          ? {
              highlights: v.highlights.map((raw) => {
                const h = (raw || {}) as Record<string, unknown>;
                return {
                  title: String(h.title || ''),
                  description: String(h.description || ''),
                  icon: (h.icon === 'book' || h.icon === 'bulb' ? h.icon : 'play') as 'play' | 'book' | 'bulb',
                };
              }),
            }
          : {}),
      };
    }
    return HttpResponse.json(article);
  }),

  http.patch(api('/api/english-hub/admin/sections/:id'), async ({ params, request }) => {
    const section = sections.find((s) => s.id === params.id);
    if (!section) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Section not found' }, { status: 404 });
    }
    const body = (await request.json()) as Record<string, unknown>;
    if (typeof body.bannerImageUrl === 'string') section.bannerImageUrl = body.bannerImageUrl;
    if (typeof body.pageTitle === 'string') section.pageTitle = body.pageTitle;
    if (typeof body.navLabel === 'string') section.navLabel = body.navLabel;
    if (typeof body.pageEyebrow === 'string') section.pageEyebrow = body.pageEyebrow;
    if (typeof body.pageDescription === 'string') section.pageDescription = body.pageDescription;
    return HttpResponse.json(section);
  }),

  http.patch(api('/api/english-hub/admin/blocks/:id'), async ({ params, request }) => {
    const block = blocks.find((b) => b.id === params.id);
    if (!block) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Block not found' }, { status: 404 });
    }
    const body = (await request.json()) as Record<string, unknown>;
    if (typeof body.imageUrl === 'string') block.imageUrl = body.imageUrl;
    if (typeof body.title === 'string') block.title = body.title;
    if (typeof body.eyebrow === 'string') block.eyebrow = body.eyebrow;
    if (typeof body.description === 'string') block.description = body.description;
    if (typeof body.marker === 'string') block.marker = body.marker;
    if (typeof body.markerTone === 'string') block.markerTone = body.markerTone as typeof block.markerTone;
    if (typeof body.primaryLabel === 'string') block.primaryLabel = body.primaryLabel;
    if (typeof body.secondaryHref === 'string') block.secondaryHref = body.secondaryHref;
    return HttpResponse.json(block);
  }),

  http.post(api('/api/english-hub/articles/:id/image'), async ({ params }) => {
    const article = articles.find((a) => a.id === params.id);
    if (!article) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Article not found' }, { status: 404 });
    }
    article.imageUrl = '/api/uploads/english-hub/mock.png';
    return HttpResponse.json(article);
  }),

  http.delete(api('/api/english-hub/articles/:id'), ({ params }) => {
    const idx = articles.findIndex((a) => a.id === params.id);
    if (idx < 0) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Article not found' }, { status: 404 });
    }
    articles.splice(idx, 1);
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(api('/api/english-hub/admin/articles/:articleId/sections'), ({ params }) => {
    const list = sections
      .filter((s) => s.articleId === params.articleId)
      .map((s) => ({ ...s }));
    if (list.length === 0) {
      return HttpResponse.json({
        sections: [{ ...mockOverviewSection, articleId: String(params.articleId) }],
      });
    }
    return HttpResponse.json({ sections: list });
  }),

  http.get(api('/api/english-hub/admin/sections/:sectionId/blocks'), ({ params }) =>
    HttpResponse.json({
      blocks: blocks.filter((b) => b.sectionId === params.sectionId).map((b) => ({ ...b })),
    }),
  ),

  http.post(api('/api/english-hub/admin/sections/:sectionId/blocks'), async ({ params, request }) => {
    const contentType = request.headers.get('content-type') || '';
    let title = '';
    let eyebrow = '';
    let description = '';
    let marker = '';
    let markerTone: EnglishHubBlock['markerTone'] = 'violet';
    let primaryLabel = '';
    let primaryHref = '';
    let secondaryLabel = 'Coming soon';
    let secondaryHref = '';
    let sortOrder = 0;
    let imageUrl = '';
    if (contentType.includes('application/json')) {
      const raw = await request.text();
      const body = (raw ? JSON.parse(raw) : {}) as Record<string, unknown>;
      title = String(body.title || '');
      eyebrow = String(body.eyebrow || '');
      description = String(body.description || '');
      marker = String(body.marker || '');
      markerTone = String(body.markerTone || 'violet') as EnglishHubBlock['markerTone'];
      primaryLabel = String(body.primaryLabel || '');
      primaryHref = String(body.primaryHref || '');
      secondaryLabel = String(body.secondaryLabel || 'Coming soon');
      secondaryHref = String(body.secondaryHref || '');
      sortOrder = Number(body.sortOrder || 0);
      imageUrl = String(body.imageUrl || '');
    } else {
      const form = await request.formData();
      title = String(form.get('title') || '');
      eyebrow = String(form.get('eyebrow') || '');
      description = String(form.get('description') || '');
      marker = String(form.get('marker') || '');
      markerTone = String(form.get('markerTone') || 'violet') as EnglishHubBlock['markerTone'];
      primaryLabel = String(form.get('primaryLabel') || '');
      primaryHref = String(form.get('primaryHref') || '');
      secondaryLabel = String(form.get('secondaryLabel') || 'Coming soon');
      secondaryHref = String(form.get('secondaryHref') || '');
      sortOrder = Number(form.get('sortOrder') || 0);
    }
    const block: EnglishHubBlock = {
      id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      sectionId: String(params.sectionId),
      marker,
      markerTone,
      eyebrow,
      title,
      description,
      imageUrl,
      primaryLabel,
      primaryHref,
      secondaryLabel,
      secondaryHref,
      sortOrder,
      published: true,
    };
    blocks.push(block);
    return HttpResponse.json(block, { status: 201 });
  }),

  http.post(api('/api/english-hub/admin/blocks/:id/image'), async ({ params }) => {
    const block = blocks.find((b) => b.id === params.id);
    if (!block) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Block not found' }, { status: 404 });
    }
    block.imageUrl = '/api/uploads/english-hub/mock.png';
    return HttpResponse.json(block);
  }),

  http.delete(api('/api/english-hub/admin/blocks/:id'), ({ params }) => {
    const idx = blocks.findIndex((b) => b.id === params.id);
    if (idx < 0) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Block not found' }, { status: 404 });
    }
    blocks.splice(idx, 1);
    return new HttpResponse(null, { status: 204 });
  }),
];
