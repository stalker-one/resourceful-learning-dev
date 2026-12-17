export type EnglishHubCategoryId =
  | 'shakespeare'
  | 'nineteenth-century'
  | 'modern'
  | 'poetry'
  | 'unseen'
  | 'language';

export type EnglishHubCategory = {
  id: EnglishHubCategoryId;
  label: string;
};

export type NavGroupId = 'overview' | 'the-text' | 'explore' | 'exam';

export type MarkerTone = 'violet' | 'blue' | 'indigo' | 'teal' | 'rose';

export type OverviewGlanceData = {
  heading: string;
  intro: string;
  about: string;
  genre: string;
  year: string;
  characters: string;
  signatureQuote: string;
  themes: string[];
  examWhy: string;
  revisionTip: string;
  plotBannerImageUrl: string;
  charactersBannerImageUrl: string;
  themesBannerImageUrl: string;
  /** Dark band header copy (plot / characters / themes). */
  plotBandTitle: string;
  plotBandDescription: string;
  charactersBandTitle: string;
  charactersBandDescription: string;
  themesBandTitle: string;
  themesBandDescription: string;
  contextHeading: string;
  contextBody: string;
  contextImageUrl: string;
  faqs: { q: string; a: string }[];
  /** "Top 5 quotes you must know for AO2" (#1132). Empty: the built-in quotes for the text. */
  topQuotes?: OverviewTopQuoteData[];
};

/** One top quote as the admin edits it and the server stores it (#1132). */
export type OverviewTopQuoteData = {
  theme: string;
  text: string;
  who: string;
  act: string;
  scene: string;
  meaning: string;
  analysis: string;
  why: string;
  /** An English Hub upload, or a picture the site ships (`/images/...`). */
  imageUrl: string;
  /** The upload's storage path; empty for a site picture. */
  imagePath: string;
};

export const MAX_TOP_QUOTES = 8;

export function emptyTopQuote(): OverviewTopQuoteData {
  return { theme: '', text: '', who: '', act: '', scene: '', meaning: '', analysis: '', why: '', imageUrl: '', imagePath: '' };
}

export type OverviewVideoHighlight = {
  title: string;
  description: string;
  icon: 'play' | 'book' | 'bulb';
};

export type OverviewVideoData = {
  enabled: boolean;
  title: string;
  description: string;
  youtubeUrl: string;
  highlights: OverviewVideoHighlight[];
};

/** A play (acts and scenes) or a novel (chapters, staves, books…), chosen by the admin (#964). */
export type TextKind = 'play' | 'novel';

export type EnglishHubArticle = {
  id: string;
  title: string;
  author: string;
  slug: string;
  category: EnglishHubCategoryId;
  /** Missing on older stories: a play. */
  kind?: TextKind;
  summary: string;
  imageUrl: string;
  quoteText: string;
  quoteAttribution: string;
  quoteImageUrl: string;
  overviewGlance?: OverviewGlanceData;
  overviewVideo?: OverviewVideoData;
  /** The Music Video page (#1001); missing on older payloads. */
  musicVideo?: MusicVideoData;
  sectionCount: number;
  fullTextIncluded: boolean;
  sortOrder: number;
  published: boolean;
  progressPct: number;
};

export function emptyOverviewGlance(): OverviewGlanceData {
  return {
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
    topQuotes: [],
  };
}

export function emptyOverviewVideo(): OverviewVideoData {
  return {
    enabled: false,
    title: '',
    description: '',
    youtubeUrl: '',
    highlights: [],
  };
}

/** The Music Video page (#1001): a YouTube / Vimeo link or an uploaded file, the admin's choice. */
export type MusicVideoData = {
  title: string;
  intro: string;
  source: 'link' | 'file';
  linkUrl: string;
  fileUrl: string;
};

export function emptyMusicVideo(): MusicVideoData {
  return { title: '', intro: '', source: 'link', linkUrl: '', fileUrl: '' };
}

/** Accept watch URLs, youtu.be, embed links, or a bare 11-char id. */
export function youtubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^[\w-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    const host = url.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0] || '';
      return /^[\w-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const v = url.searchParams.get('v');
      if (v && /^[\w-]{11}$/.test(v)) return v;
      const embed = url.pathname.match(/\/(?:embed|shorts|live)\/([\w-]{11})/);
      if (embed?.[1]) return embed[1];
    }
  } catch {
    return null;
  }
  return null;
}

export type EnglishHubNavItem = {
  key: string;
  navGroup: NavGroupId;
  navLabel: string;
  icon: string;
  sortOrder: number;
};

export type EnglishHubSection = {
  id: string;
  articleId: string;
  key: string;
  navGroup: NavGroupId;
  navLabel: string;
  icon: string;
  pageEyebrow: string;
  pageTitle: string;
  pageDescription: string;
  bannerImageUrl: string;
  sortOrder: number;
  published: boolean;
};

export type EnglishHubBlock = {
  id: string;
  sectionId: string;
  marker: string;
  markerTone: MarkerTone;
  eyebrow: string;
  title: string;
  description: string;
  imageUrl: string;
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel: string;
  secondaryHref: string;
  sortOrder: number;
  published: boolean;
};

export type ArticlesResponse = { articles: EnglishHubArticle[] };
export type CategoriesResponse = { categories: EnglishHubCategory[] };
export type ArticleShellResponse = { article: EnglishHubArticle; nav: EnglishHubNavItem[] };
export type SectionPageResponse = {
  article: EnglishHubArticle;
  nav: EnglishHubNavItem[];
  section: EnglishHubSection;
  blocks: EnglishHubBlock[];
};
export type SectionsResponse = { sections: EnglishHubSection[] };
export type BlocksResponse = { blocks: EnglishHubBlock[] };

/* ---- Read the Full Text (#926, contract in #923) ----
 * Generic so novels fit as well as plays: a *part* groups scenes (an act, or a book / stave),
 * a *scene* is one reading page (a scene, or a chapter). `label` is the wording the UI shows. */

export type FullTextLineKind = 'speech' | 'direction' | 'paragraph';

export type FullTextLine = {
  id: string;
  kind: FullTextLineKind;
  /** Set on the first line of a speech; later lines of the same speech leave it out. */
  speaker?: string;
  text: string;
  /** Links the line to a note in `scene.notes`. */
  noteId?: string;
};

export type FullTextRelatedKind = 'theme' | 'context' | 'quotation' | 'character';

export type FullTextNote = {
  id: string;
  quote: string;
  meaning: string;
  simpleEnglish: string;
  whyItMatters: string;
  analysis?: string;
  related: { kind: FullTextRelatedKind; label: string; sectionKey: string }[];
};

export type FullTextRecap = {
  whatHappened: string;
  whyItMatters: string;
  quote: string;
  /** Where "Check My Understanding" goes; the button is hidden without it. */
  checkHref?: string | null;
};

export type FullTextScene = {
  key: string;
  label: string;
  title: string;
  location: string;
  lines: FullTextLine[];
  notes: FullTextNote[];
  recap: FullTextRecap | null;
};

export type FullTextSceneSummary = { key: string; label: string; title: string };

export type FullTextPart = { key: string; label: string; scenes: FullTextSceneSummary[] };

export type FullTextContentsResponse = {
  parts: FullTextPart[];
  /** `null` when the learner is signed out. */
  progress: { readSceneKeys: string[] } | null;
};

export type FullTextSceneResponse = {
  scene: FullTextScene;
  prevSceneKey: string | null;
  nextSceneKey: string | null;
  /** 1-based position across the whole text. */
  index: number;
  total: number;
};

/* ---- Act by Act + quizzes (#926, contract in #923) ---- */

export type ActSummary = { key: string; label: string; title: string };

export type ActsResponse = {
  acts: ActSummary[];
  /** `null` when the learner is signed out. */
  progress: { completedActKeys: string[] } | null;
};

export type ActScene = {
  /** Same key as the full text, so "Read Original Scene" can open it. */
  sceneKey: string;
  label: string;
  title: string;
  blurb: string;
  imageUrl: string;
  whatHappens: string;
  whyItMatters: string;
  quote: { text: string; speaker: string } | null;
  keyAnalysis: string;
  themes: string[];
  characters: { name: string; imageUrl: string }[];
};

export type ActQuote = {
  text: string;
  speaker: string;
  sceneKey: string;
  sceneLabel: string;
  meaning: string;
  usefulFor: string[];
  imageUrl: string;
};

export type Act = {
  key: string;
  label: string;
  title: string;
  heading: string;
  tagline: string;
  imageUrl: string;
  summary: string;
  keyPoints: { title: string; text: string }[];
  scenes: ActScene[];
  quotes: ActQuote[];
  quoteTip: string;
  quizKey: string | null;
};

export type ActResponse = { act: Act };

export type QuizQuestion = {
  id: string;
  tag: string;
  prompt: string;
  options: { id: string; label: string }[];
  answerId: string;
  explanation: string;
  takeaway?: string;
};

export type Quiz = {
  key: string;
  kind: 'check' | 'final';
  title: string;
  questions: QuizQuestion[];
};

export type QuizResponse = { quiz: Quiz };

export type QuizAttemptResult = {
  correct: number;
  total: number;
  xpAwarded: number;
  /** Completed units of the quiz’s own kind: act, character or theme keys. */
  completedKeys: string[];
};

/* ---- Characters (#926, contract in #923) ---- */

export type CharacterSummary = {
  key: string;
  name: string;
  /** Short label under the name, e.g. "The Tragic Hero". */
  role: string;
  imageUrl: string;
  /** Sent with the list too; the line under the name falls back to them when `role` is empty. */
  tagline?: string;
  overview?: { whoIs?: string };
};

export type CharactersResponse = {
  characters: CharacterSummary[];
  /** `null` when the learner is signed out. */
  progress: { completedCharacterKeys: string[] } | null;
};

export type CharacterJourneyStage = {
  /** Act this stage belongs to, e.g. "act-3". */
  actKey: string;
  label: string;
  title: string;
  summary: string;
  imageUrl: string;
  whatHappens: string;
  whatItReveals: string;
  quote: { text: string; ref: string } | null;
  whyItMatters: string;
};

export type CharacterQuote = {
  text: string;
  sceneKey: string;
  sceneLabel: string;
  meaning: string;
  reveals: string;
  tags: string[];
  imageUrl: string;
};

export type CharacterRelationship = {
  key: string;
  /** Who the relationship is with, e.g. "Lady Macbeth". */
  withName: string;
  imageUrl: string;
  beginning: string;
  turningPoint: string;
  ending: string;
  quote: { text: string; ref: string } | null;
};

export type CharacterInsight = {
  title: string;
  bigIdea: string;
  evidence: string;
  method: string;
  deeperMeaning: string;
  imageUrl: string;
};

export type Character = CharacterSummary & {
  tagline: string;
  overview: {
    whoIs: string;
    fiveWords: string[];
    biggestConflict: string;
    keyPoints: { title: string; text: string; imageUrl: string }[];
  };
  journey: { intro: string; stages: CharacterJourneyStage[]; bigPicture: string[] };
  quotes: CharacterQuote[];
  relationships: CharacterRelationship[];
  /** Themes linked to the character; `themeKey` matches the Themes page. */
  themes: { themeKey: string; title: string; text: string }[];
  analysis: {
    insights: CharacterInsight[];
    stronger: { basic: string; stronger: string; why: string[] } | null;
  };
  exam: {
    board: string;
    question: string;
    marks: number;
    steps: { title: string; text: string }[];
    modelParagraph: string;
    modelGrade: string;
    quizKey: string | null;
  };
};

export type CharacterResponse = { character: Character };

/* ---- Themes (#926, contract in #923) ---- */

/** Picks the theme's badge icon and colour; anything unknown falls back to a light bulb. */
export type ThemeIcon =
  | 'ambition'
  | 'guilt'
  | 'power'
  | 'fate'
  | 'appearance'
  | 'supernatural'
  | 'violence'
  | 'gender'
  | 'nature'
  | 'idea';

export type ThemeSummary = {
  key: string;
  title: string;
  /** One sentence for the theme card. */
  summary: string;
  icon: ThemeIcon;
  imageUrl: string;
  /** Names of the characters most linked to the theme, shown as chips. */
  characters: string[];
};

export type ThemesResponse = {
  themes: ThemeSummary[];
  /** "Not sure where to start?" suggestion; `null` hides the banner. */
  recommended: { themeKey: string; reason: string } | null;
  /** `null` when the learner is signed out. */
  progress: { completedThemeKeys: string[] } | null;
};

export type ThemeTrackerStage = {
  actKey: string;
  label: string;
  title: string;
  text: string;
  /** How strongly the theme drives this act, 1 (quiet) to 5 (dominant). */
  level: number;
  sceneKey: string;
  sceneLabel: string;
};

export type ThemeQuote = {
  /** Where the quote sits in the theme's arc, e.g. "The Beginning". */
  stage: string;
  text: string;
  speaker: string;
  sceneKey: string;
  sceneLabel: string;
  meaning: string;
  method: string;
  whyItMatters: string;
  imageUrl: string;
};

export type Theme = ThemeSummary & {
  tagline: string;
  overview: {
    whatIs: string;
    imageUrl: string;
    /** The theme's arc in (usually three) steps, e.g. The Spark → Takes Control → The Destruction. */
    bigIdeas: { title: string; text: string; imageUrl: string }[];
    bigQuestion: string;
  };
  tracker: { intro: string; stages: ThemeTrackerStage[] };
  evidence: {
    quotes: ThemeQuote[];
    /** `characterKey` matches the Characters page. */
    characters: { characterKey: string; name: string; imageUrl: string }[];
    charactersNote: string;
    /** `themeKey` matches another theme on this page. */
    relatedThemes: { themeKey: string; title: string }[];
    context: string;
  };
  keyScenes: { sceneKey: string; label: string }[];
  exam: {
    board: string;
    question: string;
    marks: number;
    /** Scene the exam extract comes from; `null` when the question is whole-play. */
    extractSceneKey: string | null;
    stronger: { basic: string; stronger: string; why: string[] } | null;
    modelParagraph: string;
    takeaways: string[];
    quizKey: string | null;
  };
};

export type ThemeResponse = { theme: Theme };

/* ---- Shared by the Context, Key Quotations, Essay Plans and Extract Walkthrough pages (#926) ---- */

/** A labelled choice: a filter, a dropdown option or a tag. */
export type StudyOption = { key: string; label: string };

/* ---- Context (#926, contract in #923) ---- */

export type ContextTopic = {
  key: string;
  title: string;
  /** Icon key: `crown`, `witch`, `scales`, `barrel`, `leaf`, `theatre`; unknown keys fall back. */
  icon: string;
  /** Card text on Explore the Context. */
  summary: string;
  /** "In Macbeth:" line under the card. */
  inMacbeth: string;
  imageUrl: string;
  /** History Meets Macbeth: the real world on the left, the play on the right. */
  historical: { title: string; text: string; imageUrl: string };
  inside: { title: string; text: string; imageUrl: string };
  evidence: { quote: string; ref: string };
  connection: string;
  whyItMatters: string[];
  takeaway: string;
};

export type ContextStudy = {
  intro: string;
  topics: ContextTopic[];
  exam: {
    stronger: { basic: string; stronger: string }[];
    /** Context Connection Builder: three dropdowns and the written points they can make. */
    builder: {
      moments: StudyOption[];
      contexts: StudyOption[];
      links: StudyOption[];
      points: { moment: string; context: string; link: string; text: string }[];
    };
    tips: string[];
    starters: string[];
    practiceQuestion: string;
  };
  quizKey: string | null;
};

export type ContextResponse = { context: ContextStudy; progress: { completedKeys: string[] } };

/* ---- Key Quotations (#926, contract in #923) ---- */

/** One way of reading a quotation: Supernatural, Appearance vs Reality… */
export type QuotationLens = { key: string; label: string; icon: string; explanation: string; examUse: string };

export type Quotation = {
  key: string;
  text: string;
  speaker: string;
  /** Matches the Characters page. */
  characterKey: string;
  act: number;
  scene: number;
  ref: string;
  imageUrl: string;
  /** In the "Start With These 10 Quotes" set. */
  essential: boolean;
  simple: string;
  why: string;
  /** Tag chips: themes and ideas the quote supports. */
  usefulFor: string[];
  /** Matches the Themes page; drives the By Theme filter. */
  themeKeys: string[];
  /** Quote Power readings; empty when the quote has none. */
  lenses: QuotationLens[];
  connections: string[];
};

export type QuotationPractice = {
  key: string;
  title: string;
  description: string;
  /** `finish` | `meaning` | `exam`; unknown keys fall back. */
  icon: string;
  quizKey: string;
};

export type QuotationsResponse = {
  quotations: Quotation[];
  filters: { characters: StudyOption[]; themes: StudyOption[] };
  practice: QuotationPractice[];
  tip: string;
  progress: { learnedKeys: string[]; savedKeys: string[] };
};

/** `PUT …/quotations/:key/progress` with `{ saved?, learned? }` answers with the learner's lists. */
export type QuotationProgress = QuotationsResponse['progress'];

/* ---- Essay Plans (#926, contract in #923) ---- */

export type EssayCategory = 'characters' | 'themes' | 'relationships' | 'methods';

export type EssaySummary = {
  key: string;
  title: string;
  question: string;
  imageUrl: string;
  category: EssayCategory;
  tags: string[];
};

export type EssayParagraphPlan = {
  key: string;
  title: string;
  point: string;
  evidence: string;
  evidenceRef: string;
  analysis: string;
};

export type EssayPlan = {
  key: string;
  title: string;
  imageUrl: string;
  board: string;
  question: string;
  /** Scene the extract comes from (`1-7`); `null` for a whole-play question. */
  extractSceneKey: string | null;
  understand: {
    breakdown: { label: string; text: string }[];
    arguments: { level: string; text: string; recommended: boolean }[];
    takeaway: string;
    tips: string[];
    aoFocus: { code: string; text: string }[];
  };
  thesis: string;
  introduction: string;
  paragraphs: EssayParagraphPlan[];
  conclusion: string;
  paragraph: {
    steps: { title: string; text: string }[];
    /** Basic → Better → Stronger versions of one paragraph. */
    versions: { level: string; grade: string; text: string; why: string[] }[];
    breakdown: { point: string; evidence: string; analysis: string; significance: string };
    keyTerms: { term: string; meaning: string }[];
    tryIt: { point: string; quotation: string };
  };
  glance: { structure: string; focus: string; quotations: string; aoFocus: string; examBoard: string };
  extras: {
    alternativeQuotations: { quote: string; ref: string; use: string }[];
    differentArgument: string;
    modelAnswer: string;
  };
  quizKey: string | null;
};

export type EssaysResponse = {
  essays: EssaySummary[];
  /** Where "Start Guided Essay" goes. */
  guidedKey: string | null;
  progress: { completedKeys: string[] };
};

export type EssayResponse = { essay: EssayPlan };

/* ---- Extract Walkthrough (#926, contract in #923) ---- */

export type ExtractSummary = {
  key: string;
  title: string;
  ref: string;
  question: string;
  imageUrl: string;
  focus: string[];
};

export type ExtractAnnotationKind = 'language' | 'structure' | 'character' | 'context';

export type ExtractAnnotation = {
  id: string;
  /** Exact words in one of the extract's lines; the reader highlights them. */
  phrase: string;
  kind: ExtractAnnotationKind;
  label: string;
  note: string;
};

export type Extract = {
  key: string;
  title: string;
  ref: string;
  question: string;
  imageUrl: string;
  /** What is happening at this point in the play. */
  setting: string;
  sceneKey: string;
  lines: { speaker: string; text: string }[];
  annotations: ExtractAnnotation[];
  /** The guided route through the extract, in order. */
  walkthrough: { title: string; text: string; points: string[] }[];
  wholePlay: { title: string; text: string }[];
  modelParagraph: string;
  quizKey: string | null;
};

export type ExtractsResponse = { extracts: ExtractSummary[]; progress: { completedKeys: string[] } };

export type ExtractResponse = { extract: Extract };

/* ---- Admin: full text (#952, server API #925) ---- */

export type FullTextImportState = {
  status: 'idle' | 'running' | 'succeeded' | 'failed';
  jobId: string | null;
  percent: number;
  stage: string;
  error: string | null;
  /** The uploaded file's name, or `text` when it was pasted. */
  source: string | null;
};

export type FullTextAdminResponse = {
  status: 'draft' | 'published';
  kind: 'play' | 'novel';
  parts: FullTextPart[];
  stats: { parts: number; scenes: number; lines: number; notes: number };
  warnings: string[];
  publishedAt: string | null;
  import: FullTextImportState;
};

/** The engine's structure-only parse: what the import would find, before any AI runs. */
export type FullTextPreviewResponse = {
  parts: { key: string; label: string; scenes: { key: string; label: string; title: string; lines: unknown[] }[] }[];
  stats: { parts: number; scenes: number; lines: number; notes: number; skippedFrontMatter?: number };
  warnings: string[];
};

/* ---- Admin: quizzes (#928) ---- */

export type QuizGenerationState = {
  status: 'idle' | 'running' | 'succeeded' | 'failed';
  percent: number;
  stage: string;
  error: string | null;
  warnings: string[];
};

export type AdminQuizSummary = {
  key: string;
  kind: 'check' | 'final';
  title: string;
  status: 'draft' | 'published';
  questionCount: number;
};

export type AdminQuizzesResponse = { generation: QuizGenerationState; quizzes: AdminQuizSummary[] };

export type AdminQuiz = Quiz & {
  status: 'draft' | 'published';
  publishedAt: string | null;
  questions: (QuizQuestion & { sceneKey: string | null })[];
};
