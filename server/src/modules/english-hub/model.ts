/**
 * English Learning Hub data: articles (texts), sections (sidebar pages + banners),
 * and blocks (timeline / content rows). Images live under `server/uploads/english-hub`.
 */

import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import { ENGLISH_HUB_CATEGORY_IDS, type EnglishHubCategoryId } from './categories.js';
import type { NavGroupId } from './navDefaults.js';

/** A story is a play (acts and scenes) or a novel (chapters, staves, books…), chosen by the admin (#964). */
export const TEXT_KINDS = ['play', 'novel'] as const;
export type TextKind = (typeof TEXT_KINDS)[number];

export const MARKER_TONES = ['violet', 'blue', 'indigo', 'teal', 'rose'] as const;
export type MarkerTone = (typeof MARKER_TONES)[number];

/** Overview “at a glance” side boxes + cards (Key facts, revision tip, about, …). */
export type OverviewGlanceAttrs = {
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
  /** Dark band headers on Overview (plot / characters / themes). */
  plotBannerImageUrl: string;
  plotBannerImagePath: string;
  charactersBannerImageUrl: string;
  charactersBannerImagePath: string;
  themesBannerImageUrl: string;
  themesBannerImagePath: string;
  plotBandTitle: string;
  plotBandDescription: string;
  charactersBandTitle: string;
  charactersBandDescription: string;
  themesBandTitle: string;
  themesBandDescription: string;
  contextHeading: string;
  contextBody: string;
  contextImageUrl: string;
  contextImagePath: string;
  faqs: { q: string; a: string }[];
  /** "Top 5 quotes you must know for AO2" (#1132): empty means the built-in ones. */
  topQuotes: OverviewTopQuote[];
};

/** One of the Overview's top quotes, with its picture (#1132). */
export type OverviewTopQuote = {
  theme: string;
  text: string;
  who: string;
  act: string;
  scene: string;
  meaning: string;
  analysis: string;
  why: string;
  /** An english-hub upload, or a picture already on the site (`/images/...`). */
  imageUrl: string;
  /** The upload's storage path, so a replaced picture can be removed. Empty for site pictures. */
  imagePath: string;
};

export const MAX_TOP_QUOTES = 8;

export type OverviewVideoHighlightAttrs = {
  title: string;
  description: string;
  icon: 'play' | 'book' | 'bulb';
};

/** YouTube block under Overview FAQ. */
export type OverviewVideoAttrs = {
  enabled: boolean;
  title: string;
  description: string;
  youtubeUrl: string;
  highlights: OverviewVideoHighlightAttrs[];
};

/** The Music Video page (#1001): a YouTube / Vimeo link or an uploaded file, the admin's choice. */
export type MusicVideoSource = 'link' | 'file';
export const MUSIC_VIDEO_SOURCES: MusicVideoSource[] = ['link', 'file'];

export type MusicVideoAttrs = {
  title: string;
  intro: string;
  source: MusicVideoSource;
  linkUrl: string;
  fileUrl: string;
  filePath: string;
};

export type EnglishHubArticleAttrs = {
  title: string;
  author: string;
  slug: string;
  category: EnglishHubCategoryId;
  kind: TextKind;
  summary: string;
  imageUrl: string;
  imagePath: string;
  quoteText: string;
  quoteAttribution: string;
  quoteImageUrl: string;
  quoteImagePath: string;
  overviewGlance: OverviewGlanceAttrs;
  overviewVideo: OverviewVideoAttrs;
  musicVideo: MusicVideoAttrs;
  sectionCount: number;
  fullTextIncluded: boolean;
  sortOrder: number;
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type EnglishHubSectionAttrs = {
  articleId: Types.ObjectId;
  key: string;
  navGroup: NavGroupId;
  navLabel: string;
  icon: string;
  pageEyebrow: string;
  pageTitle: string;
  pageDescription: string;
  bannerImageUrl: string;
  bannerImagePath: string;
  sortOrder: number;
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type EnglishHubBlockAttrs = {
  articleId: Types.ObjectId;
  sectionId: Types.ObjectId;
  marker: string;
  markerTone: MarkerTone;
  eyebrow: string;
  title: string;
  description: string;
  imageUrl: string;
  imagePath: string;
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel: string;
  secondaryHref: string;
  sortOrder: number;
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type EnglishHubArticleDoc = HydratedDocument<EnglishHubArticleAttrs>;
export type EnglishHubSectionDoc = HydratedDocument<EnglishHubSectionAttrs>;
export type EnglishHubBlockDoc = HydratedDocument<EnglishHubBlockAttrs>;

const ArticleSchema = new Schema<EnglishHubArticleAttrs>(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    author: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 140 },
    category: { type: String, required: true, enum: ENGLISH_HUB_CATEGORY_IDS },
    summary: { type: String, default: '', maxlength: 500 },
    imageUrl: { type: String, default: '' },
    imagePath: { type: String, default: '' },
    quoteText: { type: String, default: '', maxlength: 280 },
    quoteAttribution: { type: String, default: '', maxlength: 120 },
    quoteImageUrl: { type: String, default: '' },
    quoteImagePath: { type: String, default: '' },
    overviewGlance: {
      heading: { type: String, default: '', maxlength: 120 },
      intro: { type: String, default: '', maxlength: 1000 },
      about: { type: String, default: '', maxlength: 2000 },
      genre: { type: String, default: '', maxlength: 80 },
      year: { type: String, default: '', maxlength: 40 },
      characters: { type: String, default: '', maxlength: 300 },
      signatureQuote: { type: String, default: '', maxlength: 280 },
      themes: { type: [String], default: [] },
      examWhy: { type: String, default: '', maxlength: 2000 },
      revisionTip: { type: String, default: '', maxlength: 800 },
      plotBannerImageUrl: { type: String, default: '' },
      plotBannerImagePath: { type: String, default: '' },
      charactersBannerImageUrl: { type: String, default: '' },
      charactersBannerImagePath: { type: String, default: '' },
      themesBannerImageUrl: { type: String, default: '' },
      themesBannerImagePath: { type: String, default: '' },
      plotBandTitle: { type: String, default: '', maxlength: 120 },
      plotBandDescription: { type: String, default: '', maxlength: 600 },
      charactersBandTitle: { type: String, default: '', maxlength: 120 },
      charactersBandDescription: { type: String, default: '', maxlength: 600 },
      themesBandTitle: { type: String, default: '', maxlength: 120 },
      themesBandDescription: { type: String, default: '', maxlength: 600 },
      contextHeading: { type: String, default: '', maxlength: 120 },
      contextBody: { type: String, default: '', maxlength: 8000 },
      contextImageUrl: { type: String, default: '' },
      contextImagePath: { type: String, default: '' },
      faqs: {
        type: [
          {
            q: { type: String, default: '', maxlength: 200 },
            a: { type: String, default: '', maxlength: 1200 },
          },
        ],
        default: [],
      },
      topQuotes: {
        type: [
          {
            _id: false,
            theme: { type: String, default: '', maxlength: 80 },
            text: { type: String, default: '', maxlength: 400 },
            who: { type: String, default: '', maxlength: 80 },
            act: { type: String, default: '', maxlength: 30 },
            scene: { type: String, default: '', maxlength: 30 },
            meaning: { type: String, default: '', maxlength: 800 },
            analysis: { type: String, default: '', maxlength: 1200 },
            why: { type: String, default: '', maxlength: 800 },
            imageUrl: { type: String, default: '' },
            imagePath: { type: String, default: '' },
          },
        ],
        default: [],
      },
    },
    overviewVideo: {
      enabled: { type: Boolean, default: false },
      title: { type: String, default: '', maxlength: 120 },
      description: { type: String, default: '', maxlength: 600 },
      youtubeUrl: { type: String, default: '', maxlength: 300 },
      highlights: {
        type: [
          {
            title: { type: String, default: '', maxlength: 80 },
            description: { type: String, default: '', maxlength: 200 },
            icon: { type: String, enum: ['play', 'book', 'bulb'], default: 'play' },
          },
        ],
        default: [],
      },
    },
    musicVideo: {
      title: { type: String, default: '', maxlength: 120 },
      intro: { type: String, default: '', maxlength: 600 },
      source: { type: String, enum: MUSIC_VIDEO_SOURCES, default: 'link' },
      linkUrl: { type: String, default: '', maxlength: 300 },
      fileUrl: { type: String, default: '', maxlength: 300 },
      filePath: { type: String, default: '', maxlength: 200 },
    },
    sectionCount: { type: Number, default: 0, min: 0, max: 200 },
    fullTextIncluded: { type: Boolean, default: false },
    kind: { type: String, enum: TEXT_KINDS, default: 'play' },
    sortOrder: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'english_hub_articles' },
);

ArticleSchema.index({ category: 1, sortOrder: 1, title: 1 });
ArticleSchema.index({ published: 1, category: 1 });

const SectionSchema = new Schema<EnglishHubSectionAttrs>(
  {
    articleId: { type: Schema.Types.ObjectId, required: true, index: true, ref: 'EnglishHubArticle' },
    key: { type: String, required: true, trim: true, lowercase: true, maxlength: 64 },
    navGroup: { type: String, required: true, enum: ['overview', 'the-text', 'explore', 'exam'] },
    navLabel: { type: String, required: true, trim: true, maxlength: 80 },
    icon: { type: String, default: 'document', maxlength: 32 },
    pageEyebrow: { type: String, default: '', maxlength: 64 },
    pageTitle: { type: String, required: true, trim: true, maxlength: 120 },
    pageDescription: { type: String, default: '', maxlength: 600 },
    bannerImageUrl: { type: String, default: '' },
    bannerImagePath: { type: String, default: '' },
    sortOrder: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'english_hub_sections' },
);

SectionSchema.index({ articleId: 1, key: 1 }, { unique: true });
SectionSchema.index({ articleId: 1, sortOrder: 1 });

const BlockSchema = new Schema<EnglishHubBlockAttrs>(
  {
    articleId: { type: Schema.Types.ObjectId, required: true, index: true, ref: 'EnglishHubArticle' },
    sectionId: { type: Schema.Types.ObjectId, required: true, index: true, ref: 'EnglishHubSection' },
    marker: { type: String, default: '', maxlength: 8 },
    markerTone: { type: String, default: 'violet', enum: MARKER_TONES },
    eyebrow: { type: String, default: '', maxlength: 40 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', maxlength: 800 },
    imageUrl: { type: String, default: '' },
    imagePath: { type: String, default: '' },
    primaryLabel: { type: String, default: '', maxlength: 60 },
    primaryHref: { type: String, default: '', maxlength: 300 },
    secondaryLabel: { type: String, default: 'Read more →', maxlength: 60 },
    secondaryHref: { type: String, default: '', maxlength: 300 },
    sortOrder: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'english_hub_blocks' },
);

BlockSchema.index({ sectionId: 1, sortOrder: 1 });

export type OverviewGlanceClient = {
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
  /** "Top 5 quotes you must know for AO2" (#1132): empty means the built-in ones. */
  topQuotes: OverviewTopQuote[];
};

export type OverviewVideoHighlightClient = {
  title: string;
  description: string;
  icon: 'play' | 'book' | 'bulb';
};

export type OverviewVideoClient = {
  enabled: boolean;
  title: string;
  description: string;
  youtubeUrl: string;
  highlights: OverviewVideoHighlightClient[];
};

export type MusicVideoClient = Omit<MusicVideoAttrs, 'filePath'>;

export function toMusicVideoClient(raw: Partial<MusicVideoAttrs> | null | undefined): MusicVideoClient {
  return {
    title: String(raw?.title || ''),
    intro: String(raw?.intro || ''),
    source: raw?.source === 'file' ? 'file' : 'link',
    linkUrl: String(raw?.linkUrl || ''),
    fileUrl: String(raw?.fileUrl || ''),
  };
}

export type EnglishHubArticleClient = {
  id: string;
  title: string;
  author: string;
  slug: string;
  category: EnglishHubCategoryId;
  kind: TextKind;
  summary: string;
  imageUrl: string;
  quoteText: string;
  quoteAttribution: string;
  quoteImageUrl: string;
  overviewGlance: OverviewGlanceClient;
  overviewVideo: OverviewVideoClient;
  musicVideo: MusicVideoClient;
  sectionCount: number;
  fullTextIncluded: boolean;
  sortOrder: number;
  published: boolean;
  progressPct: number;
};

export function emptyOverviewVideo(): OverviewVideoClient {
  return {
    enabled: false,
    title: '',
    description: '',
    youtubeUrl: '',
    highlights: [],
  };
}

export function toOverviewVideoClient(raw: Partial<OverviewVideoAttrs> | null | undefined): OverviewVideoClient {
  const base = emptyOverviewVideo();
  if (!raw) return base;
  const highlights = Array.isArray(raw.highlights)
    ? raw.highlights
        .filter((h) => h && (h.title || h.description))
        .slice(0, 6)
        .map((h) => ({
          title: String(h.title || '').slice(0, 80),
          description: String(h.description || '').slice(0, 200),
          icon: (h.icon === 'book' || h.icon === 'bulb' ? h.icon : 'play') as OverviewVideoHighlightClient['icon'],
        }))
    : [];
  return {
    enabled: Boolean(raw.enabled),
    title: raw.title || '',
    description: raw.description || '',
    youtubeUrl: raw.youtubeUrl || '',
    highlights,
  };
}

export function emptyOverviewGlance(): OverviewGlanceClient {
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

export function toOverviewGlanceClient(raw: Partial<OverviewGlanceAttrs> | null | undefined): OverviewGlanceClient {
  const base = emptyOverviewGlance();
  if (!raw) return base;
  return {
    heading: raw.heading || '',
    intro: raw.intro || '',
    about: raw.about || '',
    genre: raw.genre || '',
    year: raw.year || '',
    characters: raw.characters || '',
    signatureQuote: raw.signatureQuote || '',
    themes: Array.isArray(raw.themes) ? raw.themes.filter(Boolean).map(String) : [],
    examWhy: raw.examWhy || '',
    revisionTip: raw.revisionTip || '',
    plotBannerImageUrl: raw.plotBannerImageUrl || '',
    charactersBannerImageUrl: raw.charactersBannerImageUrl || '',
    themesBannerImageUrl: raw.themesBannerImageUrl || '',
    plotBandTitle: raw.plotBandTitle || '',
    plotBandDescription: raw.plotBandDescription || '',
    charactersBandTitle: raw.charactersBandTitle || '',
    charactersBandDescription: raw.charactersBandDescription || '',
    themesBandTitle: raw.themesBandTitle || '',
    themesBandDescription: raw.themesBandDescription || '',
    contextHeading: raw.contextHeading || '',
    contextBody: raw.contextBody || '',
    contextImageUrl: raw.contextImageUrl || '',
    faqs: Array.isArray(raw.faqs)
      ? raw.faqs
          .filter((item) => item && (item.q || item.a))
          .slice(0, 12)
          .map((item) => ({
            q: String(item.q || '').slice(0, 200),
            a: String(item.a || '').slice(0, 1200),
          }))
      : [],
    topQuotes: Array.isArray(raw.topQuotes)
      ? raw.topQuotes
          .filter((item) => item && String(item.text || '').trim())
          .slice(0, MAX_TOP_QUOTES)
          .map((item) => ({
            theme: String(item.theme || ''),
            text: String(item.text || ''),
            who: String(item.who || ''),
            act: String(item.act || ''),
            scene: String(item.scene || ''),
            meaning: String(item.meaning || ''),
            analysis: String(item.analysis || ''),
            why: String(item.why || ''),
            imageUrl: String(item.imageUrl || ''),
            imagePath: String(item.imagePath || ''),
          }))
      : [],
  };
}

export type EnglishHubNavItemClient = {
  key: string;
  navGroup: NavGroupId;
  navLabel: string;
  icon: string;
  sortOrder: number;
};

export type EnglishHubSectionClient = {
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

export type EnglishHubBlockClient = {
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

/** `progressPct`: the signed-in learner's progress through the text (#997), 0 when signed out. */
export function toArticleClient(doc: EnglishHubArticleDoc, progressPct = 0): EnglishHubArticleClient {
  return {
    id: doc._id.toString(),
    title: doc.title,
    author: doc.author,
    slug: doc.slug,
    category: doc.category,
    kind: doc.kind === 'novel' ? 'novel' : 'play',
    summary: doc.summary || '',
    imageUrl: doc.imageUrl || '',
    quoteText: doc.quoteText || '',
    quoteAttribution: doc.quoteAttribution || '',
    quoteImageUrl: doc.quoteImageUrl || '',
    overviewGlance: toOverviewGlanceClient(doc.overviewGlance),
    overviewVideo: toOverviewVideoClient(doc.overviewVideo),
    musicVideo: toMusicVideoClient(doc.musicVideo),
    sectionCount: doc.sectionCount,
    fullTextIncluded: doc.fullTextIncluded,
    sortOrder: doc.sortOrder,
    published: doc.published,
    progressPct,
  };
}

/** @deprecated use toArticleClient */
export const toClient = toArticleClient;

export function toNavItem(doc: EnglishHubSectionDoc): EnglishHubNavItemClient {
  return {
    key: doc.key,
    navGroup: doc.navGroup,
    navLabel: doc.navLabel,
    icon: doc.icon,
    sortOrder: doc.sortOrder,
  };
}

export function toSectionClient(doc: EnglishHubSectionDoc): EnglishHubSectionClient {
  return {
    id: doc._id.toString(),
    articleId: doc.articleId.toString(),
    key: doc.key,
    navGroup: doc.navGroup,
    navLabel: doc.navLabel,
    icon: doc.icon,
    pageEyebrow: doc.pageEyebrow || '',
    pageTitle: doc.pageTitle,
    pageDescription: doc.pageDescription || '',
    bannerImageUrl: doc.bannerImageUrl || '',
    sortOrder: doc.sortOrder,
    published: doc.published,
  };
}

export function toBlockClient(doc: EnglishHubBlockDoc): EnglishHubBlockClient {
  return {
    id: doc._id.toString(),
    sectionId: doc.sectionId.toString(),
    marker: doc.marker || '',
    markerTone: doc.markerTone,
    eyebrow: doc.eyebrow || '',
    title: doc.title,
    description: doc.description || '',
    imageUrl: doc.imageUrl || '',
    primaryLabel: doc.primaryLabel || '',
    primaryHref: doc.primaryHref || '',
    secondaryLabel: doc.secondaryLabel || '',
    secondaryHref: doc.secondaryHref || '',
    sortOrder: doc.sortOrder,
    published: doc.published,
  };
}

export const EnglishHubArticle: Model<EnglishHubArticleAttrs> =
  mongoose.models.EnglishHubArticle || mongoose.model<EnglishHubArticleAttrs>('EnglishHubArticle', ArticleSchema);

export const EnglishHubSection: Model<EnglishHubSectionAttrs> =
  mongoose.models.EnglishHubSection || mongoose.model<EnglishHubSectionAttrs>('EnglishHubSection', SectionSchema);

export const EnglishHubBlock: Model<EnglishHubBlockAttrs> =
  mongoose.models.EnglishHubBlock || mongoose.model<EnglishHubBlockAttrs>('EnglishHubBlock', BlockSchema);
