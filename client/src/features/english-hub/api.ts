import { uploadFile } from '../../utils/api';
import { BUNDLED_SLUG, bundled, localProgress } from './content/bundled';
import { conform, TEMPLATES, type ContentKey, type ImportableSection, type UploadTarget } from './content/templates';
import type {
  ActResponse,
  AdminQuiz,
  AdminQuizzesResponse,
  ActsResponse,
  ArticleShellResponse,
  CharacterResponse,
  CharactersResponse,
  ArticlesResponse,
  BlocksResponse,
  CategoriesResponse,
  ContextResponse,
  EnglishHubArticle,
  EnglishHubBlock,
  EnglishHubCategoryId,
  EnglishHubSection,
  EssayResponse,
  EssaysResponse,
  FullTextAdminResponse,
  FullTextContentsResponse,
  FullTextPreviewResponse,
  FullTextSceneResponse,
  MarkerTone,
  NavGroupId,
  QuizAttemptResult,
  QuizResponse,
  QuotationProgress,
  QuotationsResponse,
  SectionPageResponse,
  SectionsResponse,
  TextKind,
  ThemeResponse,
  ThemesResponse,
} from './types';

export class EnglishHubError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = 'EnglishHubError';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: init?.body && !(init.body instanceof FormData)
      ? { 'Content-Type': 'application/json', ...init.headers }
      : init?.headers,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw new EnglishHubError(
      response.status,
      body?.code ?? 'ENGLISH_HUB_REQUEST_FAILED',
      body?.message ?? `English hub request failed (${response.status})`,
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function getCategories(): Promise<CategoriesResponse> {
  return request('/api/english-hub/categories');
}

export function getArticles(options?: {
  category?: EnglishHubCategoryId | 'all';
  published?: 'true' | 'false' | 'all';
}): Promise<ArticlesResponse> {
  const params = new URLSearchParams();
  if (options?.category && options.category !== 'all') params.set('category', options.category);
  if (options?.published) params.set('published', options.published);
  const q = params.toString();
  return request(`/api/english-hub/articles${q ? `?${q}` : ''}`);
}

export function getArticleShell(slug: string): Promise<ArticleShellResponse> {
  return request(`/api/english-hub/articles/${encodeURIComponent(slug)}`);
}

export function getSectionPage(slug: string, sectionKey: string): Promise<SectionPageResponse> {
  return request(
    `/api/english-hub/articles/${encodeURIComponent(slug)}/sections/${encodeURIComponent(sectionKey)}`,
  );
}

function fullTextPath(slug: string): string {
  return `/api/english-hub/articles/${encodeURIComponent(slug)}/full-text`;
}

/** Contents + the learner's progress. 404 until the article's text is imported and published. */
export function getFullTextContents(slug: string): Promise<FullTextContentsResponse> {
  return request(fullTextPath(slug));
}

export function getFullTextScene(slug: string, sceneKey: string): Promise<FullTextSceneResponse> {
  return request(`${fullTextPath(slug)}/scenes/${encodeURIComponent(sceneKey)}`);
}

/** Signed-in learners only; callers ignore failures so reading never stops on a progress error. */
export function markFullTextSceneRead(slug: string, sceneKey: string): Promise<{ readSceneKeys: string[] }> {
  return request(`${fullTextPath(slug)}/progress`, {
    method: 'POST',
    body: JSON.stringify({ sceneKey }),
  });
}

function articlePath(slug: string): string {
  return `/api/english-hub/articles/${encodeURIComponent(slug)}`;
}

/** Act tabs + completed acts. 404 until the article's act content is published. */
export function getActs(slug: string): Promise<ActsResponse> {
  return request(`${articlePath(slug)}/acts`);
}

export function getAct(slug: string, actKey: string): Promise<ActResponse> {
  // An imported Act by Act (#961) comes from a model reading a document: make it safe to render.
  return request<ActResponse>(`${articlePath(slug)}/acts/${encodeURIComponent(actKey)}`).then((res) => ({
    act: fit<ActResponse['act']>('act-by-act', 'acts', res.act),
  }));
}

/** Character list + completed studies. 404 until the article's character content is published. */
/**
 * The server's answer, or — when it has none (404) — Macbeth's content shipped with the client
 * (#959). The server always wins once it has the page; only a 404 falls back.
 */
async function orBundled<T>(load: () => Promise<T>, fallback: () => T | null): Promise<T> {
  try {
    return await load();
  } catch (err) {
    if (err instanceof EnglishHubError && err.status === 404) {
      const local = fallback();
      if (local) return local;
    }
    throw err;
  }
}

/** One item of an imported section, made safe to render against the section's template (#961). */
function fit<T>(section: ImportableSection, field: string, value: unknown): T {
  const shape = (TEMPLATES[section][field] as unknown[] | undefined)?.[0];
  return (shape === undefined ? value : conform(value, shape)) as T;
}

export function getCharacters(slug: string): Promise<CharactersResponse> {
  return orBundled(
    () =>
      request<CharactersResponse>(`${articlePath(slug)}/characters`).then((res) => ({
        characters: res.characters.map((c) => fit<CharactersResponse['characters'][number]>('characters', 'characters', c)),
        progress: res.progress ?? { completedCharacterKeys: localProgress.completed(slug, 'character-') },
      })),
    () => bundled.characters(slug),
  );
}

export function getCharacter(slug: string, characterKey: string): Promise<CharacterResponse> {
  return orBundled(
    () =>
      request<CharacterResponse>(`${articlePath(slug)}/characters/${encodeURIComponent(characterKey)}`).then((res) => ({
        character: fit<CharacterResponse['character']>('characters', 'characters', res.character),
      })),
    () => bundled.character(slug, characterKey),
  );
}

/** Theme list, the suggested starting theme and mastered themes. */
export function getThemes(slug: string): Promise<ThemesResponse> {
  return orBundled(
    () =>
      request<ThemesResponse>(`${articlePath(slug)}/themes`).then((res) => ({
        themes: res.themes.map((t) => fit<ThemesResponse['themes'][number]>('themes', 'themes', t)),
        recommended: res.recommended ?? null,
        progress: res.progress ?? { completedThemeKeys: localProgress.completed(slug, 'theme-') },
      })),
    () => bundled.themes(slug),
  );
}

export function getTheme(slug: string, themeKey: string): Promise<ThemeResponse> {
  return orBundled(
    () =>
      request<ThemeResponse>(`${articlePath(slug)}/themes/${encodeURIComponent(themeKey)}`).then((res) => ({
        theme: fit<ThemeResponse['theme']>('themes', 'themes', res.theme),
      })),
    () => bundled.theme(slug, themeKey),
  );
}

/** A published quiz. Act checks and the final quiz are the server's only (#928). */
export function getQuiz(slug: string, quizKey: string): Promise<QuizResponse> {
  return orBundled(
    () => request(`${articlePath(slug)}/quizzes/${encodeURIComponent(quizKey)}`),
    () => {
      const quiz = bundled.quiz(slug, quizKey);
      return quiz ? { quiz } : null;
    },
  );
}

export function submitQuizAttempt(
  slug: string,
  quizKey: string,
  answers: { questionId: string; optionId: string }[],
): Promise<QuizAttemptResult> {
  return orBundled(
    () =>
      request(`${articlePath(slug)}/quizzes/${encodeURIComponent(quizKey)}/attempts`, {
        method: 'POST',
        body: JSON.stringify({ answers }),
      }),
    () => {
      const quiz = bundled.quiz(slug, quizKey);
      return quiz ? bundled.attempt(slug, quiz, answers) : null;
    },
  );
}

/** Context topics, the exam help and the quick check key. */
export function getContext(slug: string): Promise<ContextResponse> {
  return orBundled(
    () =>
      request<ContextResponse>(`${articlePath(slug)}/context`).then((res) => ({
        context: conform(res.context, TEMPLATES.context) as unknown as ContextResponse['context'],
        progress: res.progress ?? { completedKeys: localProgress.completedKeys(slug, 'context-') },
      })),
    () => bundled.context(slug),
  );
}

/** Every key quotation, the filters, practice sets and the learner's saved / learned quotes. */
export function getQuotations(slug: string): Promise<QuotationsResponse> {
  return orBundled(
    () =>
      request<QuotationsResponse>(`${articlePath(slug)}/quotations`).then((res) => ({
        ...(conform(res, TEMPLATES.quotations) as unknown as QuotationsResponse),
        progress: res.progress ?? localProgress.quotes(slug),
      })),
    () => bundled.quotations(slug),
  );
}

/** Save / unsave a quotation, or mark it learned / to revise. Answers with the learner's lists. */
export function setQuotationProgress(
  slug: string,
  quoteKey: string,
  change: { saved?: boolean; learned?: boolean },
): Promise<QuotationProgress> {
  return orBundled(
    () =>
      request(`${articlePath(slug)}/quotations/${encodeURIComponent(quoteKey)}/progress`, {
        method: 'PUT',
        body: JSON.stringify(change),
      }),
    () => (slug === BUNDLED_SLUG ? bundled.quotationProgress(slug, quoteKey, change) : null),
  );
}

export function getEssays(slug: string): Promise<EssaysResponse> {
  return orBundled(
    () =>
      request<EssaysResponse>(`${articlePath(slug)}/essay-plans`).then((res) => ({
        essays: res.essays.map((e) => fit<EssaysResponse['essays'][number]>('essay-plans', 'essays', e)),
        guidedKey: res.guidedKey ?? null,
        progress: res.progress ?? { completedKeys: localProgress.completed(slug, 'essay-') },
      })),
    () => bundled.essays(slug),
  );
}

export function getEssay(slug: string, essayKey: string): Promise<EssayResponse> {
  return orBundled(
    () =>
      request<EssayResponse>(`${articlePath(slug)}/essay-plans/${encodeURIComponent(essayKey)}`).then((res) => ({
        essay: fit<EssayResponse['essay']>('essay-plans', 'essays', res.essay),
      })),
    () => bundled.essay(slug, essayKey),
  );
}

// —— Admin: section content (#961) ——

export type SectionContentState = {
  sectionKey: ContentKey;
  /** After publishing the Overview: the parts it filled (#989). */
  applied?: string[];
  status: 'draft' | 'published';
  hasContent: boolean;
  /** Learners see a published version: this draft's own, or the last one published before it. */
  liveOnSite?: boolean;
  data: Record<string, unknown> | null;
  warnings: string[];
  publishedAt: string | null;
  import: {
    status: 'idle' | 'running' | 'succeeded' | 'failed';
    percent: number;
    stage: string;
    error: string | null;
    source: string | null;
  };
};

function sectionContentPath(articleId: string, section: ContentKey): string {
  return `/api/english-hub/admin/articles/${encodeURIComponent(articleId)}/section-content/${section}`;
}

/** The section's content and import state; polling this saves a finished import as a draft. */
export function getSectionContent(articleId: string, section: ContentKey): Promise<SectionContentState> {
  return request(sectionContentPath(articleId, section));
}

/** Multipart `file` or `text`; the section's template goes with it. Answers 202. */
export function importSectionContent(
  articleId: string,
  section: ContentKey,
  form: FormData,
): Promise<{ jobId: string }> {
  form.set('template', JSON.stringify(TEMPLATES[section]));
  return request(`${sectionContentPath(articleId, section)}/import`, { method: 'POST', body: form });
}

export function setSectionPublished(
  articleId: string,
  section: ContentKey,
  published: boolean,
): Promise<SectionContentState> {
  return request(sectionContentPath(articleId, section), { method: 'PATCH', body: JSON.stringify({ published }) });
}

export function setSectionImage(
  articleId: string,
  section: ContentKey,
  path: string,
  url: string,
): Promise<SectionContentState> {
  return request(`${sectionContentPath(articleId, section)}/image`, {
    method: 'PATCH',
    body: JSON.stringify({ path, url }),
  });
}

export function deleteSectionContent(articleId: string, section: ContentKey): Promise<void> {
  return request(sectionContentPath(articleId, section), { method: 'DELETE' });
}

/** The admin's edits to a page's content, saved whole (#989). */
export function saveSectionData(
  articleId: string,
  section: ContentKey,
  data: Record<string, unknown>,
): Promise<SectionContentState> {
  return request(`${sectionContentPath(articleId, section)}/data`, { method: 'PATCH', body: JSON.stringify({ data }) });
}

export type SectionDetection = {
  sectionKey: UploadTarget;
  confidence: number;
  reason: string;
  source: 'model' | 'keywords';
};

/** Which section a document is for (#989): multipart `file` or `text`. A suggestion only. */
export function detectSection(articleId: string, form: FormData): Promise<SectionDetection> {
  return request(`/api/english-hub/admin/articles/${encodeURIComponent(articleId)}/ai-upload/detect`, {
    method: 'POST',
    body: form,
  });
}

// —— Admin: full text (#952, server API #925) ——

function adminFullTextPath(articleId: string): string {
  return `/api/english-hub/admin/articles/${encodeURIComponent(articleId)}/full-text`;
}

/** The article's text as the admin sees it, drafts included. 404 when nothing has been imported. */
export function getAdminFullText(articleId: string): Promise<FullTextAdminResponse> {
  return request(adminFullTextPath(articleId));
}

/** Multipart: `file` or `text`, plus `kind` and `withNotes`. Answers 202 `{ jobId }`. */
export function startFullTextImport(articleId: string, form: FormData): Promise<{ jobId: string }> {
  return request(`${adminFullTextPath(articleId)}/import`, { method: 'POST', body: form });
}

/** Polls the import; the first poll after it finishes stores the draft. */
export function pollFullTextImport(articleId: string): Promise<FullTextAdminResponse> {
  return request(`${adminFullTextPath(articleId)}/import`);
}

/** The structure the import would find (no AI, nothing stored). */
export function previewFullText(articleId: string, form: FormData): Promise<FullTextPreviewResponse> {
  return request(`${adminFullTextPath(articleId)}/preview`, { method: 'POST', body: form });
}

export function setFullTextPublished(articleId: string, published: boolean): Promise<FullTextAdminResponse> {
  return request(adminFullTextPath(articleId), { method: 'PATCH', body: JSON.stringify({ published }) });
}

export function deleteFullText(articleId: string): Promise<void> {
  return request(adminFullTextPath(articleId), { method: 'DELETE' });
}

export function getAdminFullTextScene(articleId: string, sceneKey: string): Promise<FullTextSceneResponse> {
  return request(`${adminFullTextPath(articleId)}/scenes/${encodeURIComponent(sceneKey)}`);
}

export function patchFullTextScene(
  articleId: string,
  sceneKey: string,
  body: { title?: string; location?: string },
): Promise<{ scene: FullTextSceneResponse['scene'] }> {
  return request(`${adminFullTextPath(articleId)}/scenes/${encodeURIComponent(sceneKey)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

// —— Admin: quizzes (#928) ——

function adminQuizzesPath(articleId: string): string {
  return `/api/english-hub/admin/articles/${encodeURIComponent(articleId)}/quizzes`;
}

/** The article's quizzes and the state of their generation; polling this saves a finished job. */
export function getAdminQuizzes(articleId: string): Promise<AdminQuizzesResponse> {
  return request(adminQuizzesPath(articleId));
}

/** Write every act check (and the final quiz) from the imported text. Answers 202 `{ jobId }`. */
export function generateQuizzes(articleId: string, includeFinal = true): Promise<{ jobId: string }> {
  return request(`${adminQuizzesPath(articleId)}/generate`, {
    method: 'POST',
    body: JSON.stringify({ includeFinal }),
  });
}

export function getAdminQuiz(articleId: string, quizKey: string): Promise<{ quiz: AdminQuiz }> {
  return request(`${adminQuizzesPath(articleId)}/${encodeURIComponent(quizKey)}`);
}

export function setQuizPublished(articleId: string, quizKey: string, published: boolean): Promise<{ quiz: AdminQuiz }> {
  return request(`${adminQuizzesPath(articleId)}/${encodeURIComponent(quizKey)}`, {
    method: 'PATCH',
    body: JSON.stringify({ published }),
  });
}

export function deleteQuiz(articleId: string, quizKey: string): Promise<void> {
  return request(`${adminQuizzesPath(articleId)}/${encodeURIComponent(quizKey)}`, { method: 'DELETE' });
}

export type CreateArticleInput = {
  title: string;
  author: string;
  category: EnglishHubCategoryId;
  kind?: TextKind;
  summary?: string;
  quoteText?: string;
  quoteAttribution?: string;
  sectionCount?: number;
  fullTextIncluded?: boolean;
  sortOrder?: number;
  published?: boolean;
  slug?: string;
  file?: File | null;
};

/** Spaces and punctuation in a file name have tripped some upload paths; keep a simple name. */
export function sanitizeImageFile(file: File): File {
  const extMatch = file.name.match(/\.[a-z0-9]+$/i);
  const ext = (extMatch ? extMatch[0] : '.png').toLowerCase();
  const base = file.name
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9-_]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'image';
  return new File([file], `${base}${ext}`, { type: file.type || 'image/png' });
}

/** Same path as Content Manager: `POST /api/upload?folder=english-hub` → `server/uploads/english-hub`. */
export async function putInUploads(file: File): Promise<{ url: string; public_id: string }> {
  const saved = (await uploadFile(sanitizeImageFile(file), 'english-hub')) as {
    url?: string;
    public_id?: string;
  };
  const url = typeof saved?.url === 'string' ? saved.url : '';
  const public_id = typeof saved?.public_id === 'string' ? saved.public_id : '';
  if (!url) {
    throw new EnglishHubError(500, 'ENGLISH_HUB_UPLOAD_FAILED', 'Image did not save to server/uploads');
  }
  return { url, public_id };
}

export async function createArticle(input: CreateArticleInput): Promise<ArticleShellResponse> {
  const asset = input.file ? await putInUploads(input.file) : null;
  return request<ArticleShellResponse>('/api/english-hub/articles', {
    method: 'POST',
    body: JSON.stringify({
      title: input.title,
      author: input.author,
      category: input.category,
      kind: input.kind,
      summary: input.summary,
      quoteText: input.quoteText,
      quoteAttribution: input.quoteAttribution,
      slug: input.slug,
      sectionCount: input.sectionCount,
      fullTextIncluded: input.fullTextIncluded,
      sortOrder: input.sortOrder,
      published: input.published,
      imageUrl: asset?.url,
      imagePath: asset?.public_id,
    }),
  });
}

export function patchArticle(id: string, body: Record<string, unknown>): Promise<EnglishHubArticle> {
  return request(`/api/english-hub/articles/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function uploadArticleImage(id: string, file: File): Promise<EnglishHubArticle> {
  const asset = await putInUploads(file);
  return patchArticle(id, { imageUrl: asset.url, imagePath: asset.public_id });
}

/** The Music Video page's file (#1001): its own route, as videos are over the 10 MB image limit. */
export function uploadMusicVideoFile(id: string, file: File): Promise<EnglishHubArticle> {
  const form = new FormData();
  form.append('file', file);
  return request(`/api/english-hub/articles/${encodeURIComponent(id)}/music-video/file`, { method: 'POST', body: form });
}

export function removeMusicVideoFile(id: string): Promise<EnglishHubArticle> {
  return request(`/api/english-hub/articles/${encodeURIComponent(id)}/music-video/file`, { method: 'DELETE' });
}

export async function uploadQuoteImage(id: string, file: File): Promise<EnglishHubArticle> {
  const asset = await putInUploads(file);
  return patchArticle(id, { quoteImageUrl: asset.url, quoteImagePath: asset.public_id });
}

export function deleteArticle(id: string): Promise<void> {
  return request(`/api/english-hub/articles/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function getAdminSections(articleId: string): Promise<SectionsResponse> {
  return request(`/api/english-hub/admin/articles/${encodeURIComponent(articleId)}/sections`);
}

export function patchSection(id: string, body: Record<string, unknown>): Promise<EnglishHubSection> {
  return request(`/api/english-hub/admin/sections/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function uploadSectionBanner(id: string, file: File): Promise<EnglishHubSection> {
  const asset = await putInUploads(file);
  return patchSection(id, { bannerImageUrl: asset.url, bannerImagePath: asset.public_id });
}

export type CreateBlockInput = {
  title: string;
  marker?: string;
  markerTone?: MarkerTone;
  eyebrow?: string;
  description?: string;
  primaryLabel?: string;
  primaryHref?: string;
  secondaryLabel?: string;
  secondaryHref?: string;
  sortOrder?: number;
  file?: File | null;
};

export function getAdminBlocks(sectionId: string): Promise<BlocksResponse> {
  return request(`/api/english-hub/admin/sections/${encodeURIComponent(sectionId)}/blocks`);
}

export function patchBlock(id: string, body: Record<string, unknown>): Promise<EnglishHubBlock> {
  return request(`/api/english-hub/admin/blocks/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function createBlock(sectionId: string, input: CreateBlockInput): Promise<EnglishHubBlock> {
  const asset = input.file ? await putInUploads(input.file) : null;
  return request<EnglishHubBlock>(
    `/api/english-hub/admin/sections/${encodeURIComponent(sectionId)}/blocks`,
    {
      method: 'POST',
      body: JSON.stringify({
        title: input.title,
        marker: input.marker,
        markerTone: input.markerTone,
        eyebrow: input.eyebrow,
        description: input.description,
        primaryLabel: input.primaryLabel,
        primaryHref: input.primaryHref,
        secondaryLabel: input.secondaryLabel,
        secondaryHref: input.secondaryHref,
        sortOrder: input.sortOrder,
        imageUrl: asset?.url,
        imagePath: asset?.public_id,
      }),
    },
  );
}

export async function uploadBlockImage(id: string, file: File): Promise<EnglishHubBlock> {
  const asset = await putInUploads(file);
  return patchBlock(id, { imageUrl: asset.url, imagePath: asset.public_id });
}

export function deleteBlock(id: string): Promise<void> {
  return request(`/api/english-hub/admin/blocks/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export type { NavGroupId };
