import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { IoCloseOutline, IoEyeOutline } from 'react-icons/io5';
import { resolveAssetUrl } from '../../../utils/api';
import { Modal } from '../../../ui/Modal/Modal';
import {
  createArticle,
  createBlock,
  deleteArticle,
  deleteBlock,
  getAdminBlocks,
  getAdminSections,
  getArticles,
  patchArticle,
  patchBlock,
  patchSection,
  putInUploads,
  sanitizeImageFile,
  uploadBlockImage,
  uploadQuoteImage,
  uploadSectionBanner,
} from '../api';
import { ENGLISH_HUB_CATEGORIES } from '../categories';
import { FullTextAdmin } from '../components/admin/FullTextAdmin';
import { SectionContentAdmin } from '../components/admin/SectionContentAdmin';
import { IMPORTABLE_SECTIONS, type ImportableSection, type UploadTarget } from '../content/templates';
import { AiUploadAdmin } from '../components/admin/AiUploadAdmin';
import { MusicVideoAdmin } from '../components/admin/MusicVideoAdmin';
import { ArticleCard } from '../components/ArticleCard';
import { OverviewCharacters } from '../components/OverviewCharacters';
import { OverviewContext } from '../components/OverviewContext';
import { OverviewFaq } from '../components/OverviewFaq';
import { OverviewQuotes } from '../components/OverviewQuotes';
import { TopQuotesEditor } from '../components/admin/TopQuotesEditor';
import { usePicturePreviews } from '../components/admin/usePicturePreviews';
import {
  KeyFactsBox,
  OverviewGlance,
  RevisionTipBox,
} from '../components/OverviewGlance';
import { OverviewThemes, themeCardFromBlock } from '../components/OverviewThemes';
import { OverviewVideo } from '../components/OverviewVideo';
import { SectionHero } from '../components/SectionHero';
import { TimelineBlock } from '../components/TimelineBlock';
import {
  encodeOverviewBand,
  overviewBandOf,
  type OverviewBand,
} from '../overviewBands';
import {
  glanceFromArticle,
  isSeedBlockId,
  quoteFromData,
  resolveOverviewContent,
  seedBlocksFromOverview,
  type OverviewGlance as GlanceCopy,
} from '../overviewContent';
import type {
  EnglishHubArticle,
  EnglishHubBlock,
  EnglishHubCategoryId,
  EnglishHubSection,
  MarkerTone,
  OverviewGlanceData,
  OverviewTopQuoteData,
  OverviewVideoData,
  OverviewVideoHighlight,
  TextKind,
} from '../types';
import { emptyOverviewGlance, emptyOverviewVideo, youtubeVideoId } from '../types';
import styles from './AdminEnglishHubPage.module.css';

const TONES: MarkerTone[] = ['violet', 'blue', 'indigo', 'teal', 'rose'];

type ContentSectionId =
  | 'hero'
  | 'key-facts'
  | 'about'
  | 'glance-themes'
  | 'exam'
  | 'revision-tip'
  | 'plot'
  | 'characters'
  | 'theme-cards'
  | 'historical-context'
  | 'faq'
  | 'top-quotes'
  | 'sidebar-quote'
  | 'youtube-video'
  | 'full-text'
  | 'music-video'
  | 'ai-upload'
  | `content:${ImportableSection}`;

type RailGroup = 'ai' | 'overview' | 'study';

const RAIL_GROUPS: { id: RailGroup; title: string }[] = [
  { id: 'ai', title: 'AI' },
  { id: 'overview', title: 'Overview page' },
  { id: 'study', title: 'Study pages' },
];

const CONTENT_SECTIONS: { id: ContentSectionId; label: string; hint: string; group: RailGroup }[] = [
  // The one place a content document is uploaded (#989); every section below is then edited
  // from its own link.
  { id: 'ai-upload', label: 'Upload Content with AI', hint: 'Upload a doc — AI fills its section', group: 'ai' },
  { id: 'hero', label: 'Hero banner', hint: 'Top hero + wide image', group: 'overview' },
  { id: 'key-facts', label: 'Key facts', hint: 'Side box — genre, year, quote', group: 'overview' },
  { id: 'about', label: 'About card', hint: '“What is it about?”', group: 'overview' },
  { id: 'glance-themes', label: 'Theme chips', hint: 'Key themes list', group: 'overview' },
  { id: 'exam', label: 'Exam importance', hint: 'Why it matters for exams', group: 'overview' },
  { id: 'revision-tip', label: 'Revision tip', hint: 'Orange side box', group: 'overview' },
  // Its pictures used to be fixed in the code, with nowhere to change them (#1132).
  { id: 'top-quotes', label: 'Top quotes', hint: 'Top 5 AO2 quotes + pictures', group: 'overview' },
  { id: 'plot', label: 'Plot section', hint: 'Dark banner image + beats', group: 'overview' },
  { id: 'characters', label: 'Characters', hint: 'Banner image + portraits', group: 'overview' },
  { id: 'theme-cards', label: 'Theme cards', hint: 'Banner image + cards', group: 'overview' },
  { id: 'historical-context', label: 'Historical context', hint: 'Context card near the end', group: 'overview' },
  { id: 'faq', label: 'FAQ', hint: 'Frequently asked questions', group: 'overview' },
  { id: 'sidebar-quote', label: 'Sidebar quote', hint: 'Learner left rail', group: 'overview' },
  { id: 'youtube-video', label: 'YouTube video', hint: 'Below FAQ — paste a link', group: 'overview' },
  { id: 'full-text', label: 'Read the Full Text', hint: 'Review, edit and publish', group: 'study' },
  // Every other study page: what the AI filled, to edit and publish (#989).
  ...IMPORTABLE_SECTIONS.map((s) => ({
    id: `content:${s.key}` as ContentSectionId,
    label: s.label,
    hint: s.hint,
    group: 'study' as RailGroup,
  })),
  { id: 'music-video', label: 'Music Video', hint: 'Link or uploaded video', group: 'study' },
];

/** The sidebar entry that edits what an upload filled. The Overview opens at its first part. */
function sectionForTarget(target: UploadTarget): ContentSectionId {
  if (target === 'overview') return 'hero';
  if (target === 'full-text') return 'full-text';
  return `content:${target}`;
}

type BandBannerKey = 'plot' | 'characters' | 'themes';

const BAND_BANNER_URL: Record<BandBannerKey, keyof OverviewGlanceData> = {
  plot: 'plotBannerImageUrl',
  characters: 'charactersBannerImageUrl',
  themes: 'themesBannerImageUrl',
};

const BAND_BANNER_PATH: Record<BandBannerKey, string> = {
  plot: 'plotBannerImagePath',
  characters: 'charactersBannerImagePath',
  themes: 'themesBannerImagePath',
};

/** Preview as a data URL so CSP `img-src` (which allows `data:` / `blob:`) can show the file (#585). */
function usePreviewUrl(file: File | null): string {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!file) {
      setUrl('');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setUrl(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.readAsDataURL(file);
  }, [file]);
  return url;
}

function themesToLines(themes: string[]): string {
  return themes.join('\n');
}

function linesToThemes(text: string): string[] {
  return text
    .split(/[\n,]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 20);
}

export default function AdminEnglishHubPage() {
  const [articles, setArticles] = useState<EnglishHubArticle[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sections, setSections] = useState<EnglishHubSection[]>([]);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<EnglishHubBlock[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [contentSection, setContentSection] = useState<ContentSectionId>('hero');
  // A section the upload page should start on, when opened from that section's own editor.
  const [uploadFor, setUploadFor] = useState<UploadTarget | 'auto'>('auto');

  function openUpload(target: UploadTarget | 'auto') {
    setUploadFor(target);
    setContentSection('ai-upload');
  }
  const [previewOpen, setPreviewOpen] = useState(false);
  const [dismissedSeedIds, setDismissedSeedIds] = useState<string[]>([]);

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState<EnglishHubCategoryId>('shakespeare');
  const [kind, setKind] = useState<TextKind>('play');
  const [sectionCount, setSectionCount] = useState(0);
  const [fullTextIncluded, setFullTextIncluded] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  const [quoteText, setQuoteText] = useState('');
  const [quoteAttribution, setQuoteAttribution] = useState('');
  const [quoteFile, setQuoteFile] = useState<File | null>(null);

  const [pageTitle, setPageTitle] = useState('');
  const [pageEyebrow, setPageEyebrow] = useState('');
  const [pageDescription, setPageDescription] = useState('');
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bandBannerFiles, setBandBannerFiles] = useState<Record<BandBannerKey, File | null>>({
    plot: null,
    characters: null,
    themes: null,
  });
  const [contextImageFile, setContextImageFile] = useState<File | null>(null);
  /** A new picture chosen for each top quote, uploaded when the quotes are saved (#1132). */
  const [quoteFiles, setQuoteFiles] = useState<(File | null)[]>([]);
  const quoteFilePreviews = usePicturePreviews(quoteFiles);

  const [glance, setGlance] = useState<OverviewGlanceData>(emptyOverviewGlance);
  const [themesText, setThemesText] = useState('');
  const [video, setVideo] = useState<OverviewVideoData>(emptyOverviewVideo);

  const [blockTitle, setBlockTitle] = useState('');
  const [blockEyebrow, setBlockEyebrow] = useState('');
  const [blockDescription, setBlockDescription] = useState('');
  const [blockMarker, setBlockMarker] = useState('');
  const [blockTone, setBlockTone] = useState<MarkerTone>('violet');
  const [blockBand, setBlockBand] = useState<OverviewBand>('plot');
  const [blockPrimary, setBlockPrimary] = useState('Coming soon');
  const [blockFile, setBlockFile] = useState<File | null>(null);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);

  const coverPreviewUrl = usePreviewUrl(file);
  const quotePreviewUrl = usePreviewUrl(quoteFile);
  const bannerPreviewUrl = usePreviewUrl(bannerFile);
  const plotBannerPreview = usePreviewUrl(bandBannerFiles.plot);
  const charactersBannerPreview = usePreviewUrl(bandBannerFiles.characters);
  const themesBannerPreview = usePreviewUrl(bandBannerFiles.themes);
  const contextImagePreview = usePreviewUrl(contextImageFile);
  const blockPreviewUrl = usePreviewUrl(blockFile);

  const selected = articles.find((a) => a.id === selectedId) ?? null;
  const selectedSection = sections.find((s) => s.id === selectedSectionId) ?? null;

  const plotBlocks = useMemo(() => blocks.filter((b) => overviewBandOf(b) === 'plot'), [blocks]);
  const characterBlocks = useMemo(() => blocks.filter((b) => overviewBandOf(b) === 'characters'), [blocks]);
  const characterSeeds = useMemo(() => {
    if (!selected || !selectedSection) return [] as EnglishHubBlock[];
    const seeds = seedBlocksFromOverview(selected.slug, 'characters', selectedSection.id);
    const existing = new Set(characterBlocks.map((block) => block.title.trim().toLowerCase()));
    const dismissed = new Set(dismissedSeedIds);
    return seeds.filter(
      (seed) => !existing.has(seed.title.trim().toLowerCase()) && !dismissed.has(seed.id),
    );
  }, [selected, selectedSection, characterBlocks, dismissedSeedIds]);
  const characterRows = useMemo(
    () => [...characterBlocks, ...characterSeeds],
    [characterBlocks, characterSeeds],
  );
  const themeBlocks = useMemo(() => blocks.filter((b) => overviewBandOf(b) === 'themes'), [blocks]);
  const themeSeeds = useMemo(() => {
    if (!selected || !selectedSection) return [] as EnglishHubBlock[];
    const seeds = seedBlocksFromOverview(selected.slug, 'themes', selectedSection.id);
    const existing = new Set(themeBlocks.map((block) => block.title.trim().toLowerCase()));
    const dismissed = new Set(dismissedSeedIds);
    return seeds.filter(
      (seed) => !existing.has(seed.title.trim().toLowerCase()) && !dismissed.has(seed.id),
    );
  }, [selected, selectedSection, themeBlocks, dismissedSeedIds]);
  const themeRows = useMemo(
    () => [...themeBlocks, ...themeSeeds],
    [themeBlocks, themeSeeds],
  );
  const editingBlock = editingBlockId
    ? blocks.find((block) => block.id === editingBlockId)
      ?? characterSeeds.find((block) => block.id === editingBlockId)
      ?? themeSeeds.find((block) => block.id === editingBlockId)
      ?? null
    : null;

  const draftArticle: EnglishHubArticle = {
    id: 'draft',
    title: title.trim() || 'Article title',
    author: author.trim() || 'Author name',
    slug: 'preview',
    category,
    summary: '',
    imageUrl: coverPreviewUrl,
    quoteText: '',
    quoteAttribution: '',
    quoteImageUrl: '',
    overviewGlance: emptyOverviewGlance(),
    sectionCount,
    fullTextIncluded,
    sortOrder: 0,
    published: true,
    progressPct: 0,
  };

  const draftSection: EnglishHubSection | null = selectedSection
    ? {
        ...selectedSection,
        pageEyebrow: pageEyebrow.trim() || selectedSection.pageEyebrow,
        pageTitle: pageTitle.trim() || selectedSection.pageTitle || 'Section title',
        pageDescription: pageDescription,
        bannerImageUrl: bannerPreviewUrl || selectedSection.bannerImageUrl,
      }
    : null;

  const draftGlance: GlanceCopy = useMemo(() => {
    const shell = selected || {
      id: 'draft',
      title: 'Article',
      author: '',
      slug: '',
      category: 'shakespeare' as const,
      summary: '',
      imageUrl: '',
      quoteText: '',
      quoteAttribution: '',
      quoteImageUrl: '',
      sectionCount: 0,
      fullTextIncluded: false,
      sortOrder: 0,
      published: true,
      progressPct: 0,
    };
    const resolved = resolveOverviewContent(shell.slug, {
      ...shell,
      overviewGlance: {
        ...glance,
        themes: linesToThemes(themesText),
      },
    });
    const base = resolved?.glance || {
      heading: glance.heading,
      intro: glance.intro,
      about: glance.about,
      themes: linesToThemes(themesText),
      ask: [] as string[],
      genre: glance.genre,
      year: glance.year,
      characters: glance.characters,
      signatureQuote: glance.signatureQuote,
      examWhy: glance.examWhy,
      revisionTip: glance.revisionTip,
      plotBannerImageUrl: glance.plotBannerImageUrl,
      charactersBannerImageUrl: glance.charactersBannerImageUrl,
      themesBannerImageUrl: glance.themesBannerImageUrl,
      plotBandTitle: glance.plotBandTitle,
      plotBandDescription: glance.plotBandDescription,
      charactersBandTitle: glance.charactersBandTitle,
      charactersBandDescription: glance.charactersBandDescription,
      themesBandTitle: glance.themesBandTitle,
      themesBandDescription: glance.themesBandDescription,
      contextHeading: glance.contextHeading,
      contextBody: glance.contextBody,
      contextImageUrl: glance.contextImageUrl,
    };
    return {
      ...base,
      plotBannerImageUrl: plotBannerPreview || base.plotBannerImageUrl,
      charactersBannerImageUrl: charactersBannerPreview || base.charactersBannerImageUrl,
      themesBannerImageUrl: themesBannerPreview || base.themesBannerImageUrl,
      contextImageUrl: contextImagePreview || base.contextImageUrl,
    };
  }, [
    selected,
    glance,
    themesText,
    plotBannerPreview,
    charactersBannerPreview,
    themesBannerPreview,
    contextImagePreview,
  ]);

  const draftBlock: EnglishHubBlock | null = selectedSection
    ? {
        id: 'draft-block',
        sectionId: selectedSection.id,
        marker: blockBand === 'plot' ? (blockMarker.trim() || '1') : '',
        markerTone: blockTone,
        eyebrow: blockEyebrow.trim() || (blockBand === 'plot' ? 'ACT 1' : blockBand === 'characters' ? 'Role' : ''),
        title: blockTitle.trim() || (blockBand === 'characters' ? 'Character name' : blockBand === 'themes' ? 'Theme' : 'Plot beat'),
        description: blockDescription.trim() || 'Short description learners see under the title.',
        imageUrl: blockPreviewUrl || editingBlock?.imageUrl || '',
        primaryLabel: blockBand === 'plot' ? (blockPrimary.trim() || 'Coming soon') : '',
        primaryHref: '',
        secondaryLabel: '',
        secondaryHref: encodeOverviewBand(blockBand),
        sortOrder: 0,
        published: true,
      }
    : null;

  async function refreshArticles() {
    const res = await getArticles({ published: 'all' });
    setArticles(res.articles);
  }

  async function loadSections(articleId: string) {
    const res = await getAdminSections(articleId);
    setSections(res.sections);
    const overview = res.sections.find((s) => s.key === 'overview') ?? res.sections[0] ?? null;
    setSelectedSectionId(overview?.id ?? null);
  }

  async function loadBlocks(sectionId: string) {
    const res = await getAdminBlocks(sectionId);
    setBlocks(res.blocks);
  }

  useEffect(() => {
    refreshArticles().catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Failed to load articles');
    });
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setSections([]);
      setSelectedSectionId(null);
      setBlocks([]);
      clearBlockForm();
      setGlance(emptyOverviewGlance());
      setThemesText('');
      setVideo(emptyOverviewVideo());
      return;
    }
    const article = articles.find((a) => a.id === selectedId);
    if (article) {
      setQuoteText(article.quoteText || '');
      setQuoteAttribution(article.quoteAttribution || '');
      const g = glanceFromArticle(article);
      setGlance(g);
      setQuoteFiles([]);
      setThemesText(themesToLines(g.themes));
      setVideo({ ...emptyOverviewVideo(), ...(article.overviewVideo || {}) });
    }
    loadSections(selectedId).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Failed to load sections');
    });
  }, [selectedId, articles]);

  useEffect(() => {
    clearBlockForm();
  }, [selectedId]);

  useEffect(() => {
    if (!selectedSectionId) {
      setBlocks([]);
      return;
    }
    const section = sections.find((s) => s.id === selectedSectionId);
    if (section) {
      setPageTitle(section.pageTitle);
      setPageEyebrow(section.pageEyebrow);
      setPageDescription(section.pageDescription);
    }
    loadBlocks(selectedSectionId).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Failed to load blocks');
    });
  }, [selectedSectionId, sections]);

  useEffect(() => {
    if (contentSection === 'plot') setBlockBand('plot');
    if (contentSection === 'characters') setBlockBand('characters');
    if (contentSection === 'theme-cards') setBlockBand('themes');
  }, [contentSection]);

  async function onCreateArticle(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const created = await createArticle({
        title,
        author,
        category,
        kind,
        sectionCount,
        fullTextIncluded,
        file,
      });
      setTitle('');
      setAuthor('');
      setSectionCount(0);
      setKind('play');
      setFullTextIncluded(false);
      setFile(null);
      setCreating(false);
      await refreshArticles();
      setSelectedId(created.article.id);
      setContentSection('hero');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not create article');
    } finally {
      setSaving(false);
    }
  }

  /** Play or novel (#964): changes the words the learner pages use, and the full-text import's default. */
  async function onKindChange(next: TextKind) {
    if (!selected) return;
    setSaving(true);
    setError(null);
    try {
      await patchArticle(selected.id, { kind: next });
      await refreshArticles();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save the story type');
    } finally {
      setSaving(false);
    }
  }

  async function onSaveQuote(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError(null);
    try {
      await patchArticle(selected.id, { quoteText, quoteAttribution });
      if (quoteFile) await uploadQuoteImage(selected.id, sanitizeImageFile(quoteFile));
      setQuoteFile(null);
      await refreshArticles();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save quote');
    } finally {
      setSaving(false);
    }
  }

  async function onSaveSection(event: FormEvent) {
    event.preventDefault();
    if (!selectedSection) return;
    setSaving(true);
    setError(null);
    try {
      await patchSection(selectedSection.id, { pageTitle, pageEyebrow, pageDescription });
      if (bannerFile) await uploadSectionBanner(selectedSection.id, sanitizeImageFile(bannerFile));
      setBannerFile(null);
      if (selectedId) await loadSections(selectedId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save section');
    } finally {
      setSaving(false);
    }
  }

  async function onSaveGlance(event: FormEvent, fields?: (keyof OverviewGlanceData)[]) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError(null);
    try {
      const next: OverviewGlanceData = {
        ...glance,
        themes: linesToThemes(themesText),
      };
      const payload = fields
        ? Object.fromEntries(fields.map((key) => [key, next[key]]))
        : next;
      await patchArticle(selected.id, { overviewGlance: payload });
      setGlance(next);
      await refreshArticles();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save glance content');
    } finally {
      setSaving(false);
    }
  }

  async function onSaveVideo(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError(null);
    try {
      const cleaned: OverviewVideoData = {
        enabled: video.enabled,
        title: video.title.trim(),
        description: video.description.trim(),
        youtubeUrl: video.youtubeUrl.trim(),
        highlights: video.highlights
          .filter((h) => h.title.trim())
          .slice(0, 6)
          .map((h) => ({
            title: h.title.trim(),
            description: h.description.trim(),
            icon: h.icon,
          })),
      };
      if (cleaned.enabled && !youtubeVideoId(cleaned.youtubeUrl)) {
        setError('Paste a valid YouTube link (or 11-character video id) before enabling the section.');
        setSaving(false);
        return;
      }
      await patchArticle(selected.id, { overviewVideo: cleaned });
      setVideo(cleaned);
      await refreshArticles();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save YouTube video');
    } finally {
      setSaving(false);
    }
  }

  function updateHighlight(index: number, patch: Partial<OverviewVideoHighlight>) {
    setVideo((prev) => ({
      ...prev,
      highlights: prev.highlights.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  }

  function addHighlight() {
    setVideo((prev) => {
      if (prev.highlights.length >= 6) return prev;
      return {
        ...prev,
        highlights: [...prev.highlights, { title: '', description: '', icon: 'play' }],
      };
    });
  }

  function removeHighlight(index: number) {
    setVideo((prev) => ({
      ...prev,
      highlights: prev.highlights.filter((_, i) => i !== index),
    }));
  }

  async function onSaveBandBanner(band: BandBannerKey) {
    if (!selected) return;
    const file = bandBannerFiles[band];
    if (!file) return;
    setSaving(true);
    setError(null);
    try {
      const asset = await putInUploads(sanitizeImageFile(file));
      const urlKey = BAND_BANNER_URL[band];
      const pathKey = BAND_BANNER_PATH[band];
      await patchArticle(selected.id, {
        overviewGlance: {
          [urlKey]: asset.url,
          [pathKey]: asset.public_id,
        },
      });
      setGlance((prev) => ({ ...prev, [urlKey]: asset.url }));
      setBandBannerFiles((prev) => ({ ...prev, [band]: null }));
      await refreshArticles();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save banner image');
    } finally {
      setSaving(false);
    }
  }

  /** Upload any newly chosen pictures, then save the quotes in their order (#1132). */
  async function onSaveTopQuotes(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError(null);
    try {
      const quotes = glance.topQuotes ?? [];
      const saved: OverviewTopQuoteData[] = [];
      for (let index = 0; index < quotes.length; index += 1) {
        const quote = { ...quotes[index]! };
        const file = quoteFiles[index];
        if (file) {
          const asset = await putInUploads(sanitizeImageFile(file));
          quote.imageUrl = asset.url;
          quote.imagePath = asset.public_id;
        }
        if (!quote.text.trim()) continue;
        saved.push(quote);
      }
      await patchArticle(selected.id, { overviewGlance: { topQuotes: saved } });
      setGlance((prev) => ({ ...prev, topQuotes: saved }));
      setQuoteFiles([]);
      await refreshArticles();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save the top quotes');
    } finally {
      setSaving(false);
    }
  }

  async function onSaveContextImage() {
    if (!selected || !contextImageFile) return;
    setSaving(true);
    setError(null);
    try {
      const asset = await putInUploads(sanitizeImageFile(contextImageFile));
      await patchArticle(selected.id, {
        overviewGlance: {
          contextImageUrl: asset.url,
          contextImagePath: asset.public_id,
        },
      });
      setGlance((prev) => ({ ...prev, contextImageUrl: asset.url }));
      setContextImageFile(null);
      await refreshArticles();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save context image');
    } finally {
      setSaving(false);
    }
  }

  function bandTitleKey(band: BandBannerKey): keyof OverviewGlanceData {
    if (band === 'plot') return 'plotBandTitle';
    if (band === 'characters') return 'charactersBandTitle';
    return 'themesBandTitle';
  }

  function bandDescriptionKey(band: BandBannerKey): keyof OverviewGlanceData {
    if (band === 'plot') return 'plotBandDescription';
    if (band === 'characters') return 'charactersBandDescription';
    return 'themesBandDescription';
  }

  function renderBandBannerEditor(band: BandBannerKey, label: string) {
    const urlKey = BAND_BANNER_URL[band];
    const titleKey = bandTitleKey(band);
    const descriptionKey = bandDescriptionKey(band);
    const currentUrl = glance[urlKey] as string;
    const preview =
      band === 'plot'
        ? plotBannerPreview
        : band === 'characters'
          ? charactersBannerPreview
          : themesBannerPreview;
    return (
      <form
        className={styles.form}
        onSubmit={(e) => onSaveGlance(e, [titleKey, descriptionKey])}
      >
        <h2 className={styles.sectionTitle}>{label} section banner</h2>
        <p className={styles.formLead}>
          Dark Overview header — title, supporting text, and optional image on the right.
        </p>
        <label className={styles.field}>
          <span>Banner title</span>
          <input
            value={String(glance[titleKey] || '')}
            onChange={(e) => setGlance({ ...glance, [titleKey]: e.target.value })}
            maxLength={120}
            placeholder={band === 'characters' ? 'Main characters' : band === 'themes' ? 'Key themes' : 'Plot summary'}
          />
        </label>
        <label className={styles.fieldWide}>
          <span>Banner text</span>
          <textarea
            value={String(glance[descriptionKey] || '')}
            onChange={(e) => setGlance({ ...glance, [descriptionKey]: e.target.value })}
            rows={3}
            maxLength={600}
          />
        </label>
        <button type="submit" className={styles.submit} disabled={saving}>
          {saving ? 'Saving…' : `Save ${label.toLowerCase()} banner text`}
        </button>
        <label className={styles.imageDrop}>
          <span className={styles.imageDropTitle}>Banner image</span>
          {(preview || currentUrl) ? (
            <img
              src={preview || resolveAssetUrl(currentUrl)}
              alt=""
              className={styles.imageDropPreviewWide}
            />
          ) : (
            <span className={styles.imageDropPlaceholder}>Upload banner image</span>
          )}
          <input
            type="file"
            accept="image/*"
            aria-label={`${label} banner image`}
            onChange={(e) => {
              const next = e.target.files?.[0] ?? null;
              setBandBannerFiles((prev) => ({ ...prev, [band]: next }));
            }}
          />
        </label>
        <button
          type="button"
          className={styles.submit}
          disabled={saving || !bandBannerFiles[band]}
          onClick={() => void onSaveBandBanner(band)}
        >
          {saving ? 'Saving…' : `Save ${label.toLowerCase()} banner image`}
        </button>
      </form>
    );
  }

  function clearBlockForm() {
    setEditingBlockId(null);
    setBlockTitle('');
    setBlockEyebrow('');
    setBlockDescription('');
    setBlockMarker('');
    setBlockTone('violet');
    setBlockPrimary('Coming soon');
    setBlockFile(null);
  }

  function startEditBlock(block: EnglishHubBlock) {
    const band = overviewBandOf(block);
    setEditingBlockId(block.id);
    setBlockBand(band);
    setBlockTitle(block.title);
    setBlockEyebrow(block.eyebrow);
    setBlockDescription(block.description);
    setBlockMarker(block.marker);
    setBlockTone(block.markerTone);
    setBlockPrimary(block.primaryLabel || 'Coming soon');
    setBlockFile(null);
    if (band === 'characters') setContentSection('characters');
    else if (band === 'themes') setContentSection('theme-cards');
    else setContentSection('plot');
  }

  async function onSaveBlock(event: FormEvent) {
    event.preventDefault();
    if (!selectedSection) return;
    setSaving(true);
    setError(null);
    try {
      const editingSeed = Boolean(editingBlockId && isSeedBlockId(editingBlockId));
      if (editingBlockId && !editingSeed) {
        await patchBlock(editingBlockId, {
          title: blockTitle,
          eyebrow: blockEyebrow,
          description: blockDescription,
          marker: blockBand === 'plot' ? blockMarker : '',
          markerTone: blockTone,
          primaryLabel: blockBand === 'plot' ? blockPrimary : '',
          primaryHref: '',
          secondaryLabel: 'Coming soon',
          secondaryHref: encodeOverviewBand(blockBand),
        });
        if (blockFile) await uploadBlockImage(editingBlockId, sanitizeImageFile(blockFile));
      } else {
        await createBlock(selectedSection.id, {
          title: blockTitle,
          eyebrow: blockEyebrow,
          description: blockDescription,
          marker: blockBand === 'plot' ? blockMarker : '',
          markerTone: blockTone,
          primaryLabel: blockBand === 'plot' ? blockPrimary : '',
          primaryHref: '',
          secondaryLabel: 'Coming soon',
          secondaryHref: encodeOverviewBand(blockBand),
          sortOrder: blocks.length + 1,
          file: blockFile,
        });
        if (editingSeed && editingBlockId) {
          setDismissedSeedIds((prev) => [...prev, editingBlockId]);
        }
      }
      clearBlockForm();
      await loadBlocks(selectedSection.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : editingBlockId ? 'Could not save row' : 'Could not create block');
    } finally {
      setSaving(false);
    }
  }

  async function importSeedBlocks(band: OverviewBand, seeds: EnglishHubBlock[]) {
    if (!selectedSection || seeds.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      let order = blocks.length;
      const importedIds: string[] = [];
      for (const seed of seeds) {
        order += 1;
        await createBlock(selectedSection.id, {
          title: seed.title,
          eyebrow: seed.eyebrow,
          description: seed.description,
          marker: seed.marker,
          markerTone: seed.markerTone,
          primaryLabel: seed.primaryLabel,
          primaryHref: '',
          secondaryLabel: 'Coming soon',
          secondaryHref: encodeOverviewBand(band),
          sortOrder: order,
        });
        importedIds.push(seed.id);
      }
      setDismissedSeedIds((prev) => [...prev, ...importedIds]);
      clearBlockForm();
      await loadBlocks(selectedSection.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not import Overview rows');
    } finally {
      setSaving(false);
    }
  }

  async function onDelete(id: string) {
    setError(null);
    try {
      await deleteArticle(id);
      if (selectedId === id) setSelectedId(null);
      await refreshArticles();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not delete article');
    }
  }

  async function onDeleteBlock(id: string) {
    if (isSeedBlockId(id)) {
      setError('Save these Overview characters to CMS first (Import button), or edit and save one row.');
      return;
    }
    setError(null);
    try {
      await deleteBlock(id);
      if (editingBlockId === id) clearBlockForm();
      if (selectedSectionId) await loadBlocks(selectedSectionId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not delete block');
    }
  }

  async function onBlockImage(id: string, nextFile: File | null) {
    if (!nextFile || !selectedSection) return;
    if (isSeedBlockId(id)) {
      setError('Import or save the character to CMS before adding a portrait image.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await uploadBlockImage(id, sanitizeImageFile(nextFile));
      if (selectedSectionId) await loadBlocks(selectedSectionId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save image');
    } finally {
      setSaving(false);
    }
  }

  function selectArticle(id: string) {
    setCreating(false);
    setSelectedId(id);
    setContentSection('hero');
    setDismissedSeedIds([]);
  }

  function renderBlockForm(band: OverviewBand) {
    const imageField = (
      <label className={styles.imageDrop}>
        <span className={styles.imageDropTitle}>
          {band === 'characters' ? 'Character portrait image' : band === 'themes' ? 'Theme image' : 'Picture'}
        </span>
        <span className={styles.hint}>
          {band === 'characters'
            ? 'Required for a polished Overview card — upload now or use Add image on a saved row.'
            : 'Optional picture for this row.'}
        </span>
        {(blockPreviewUrl || editingBlock?.imageUrl) ? (
          <img
            src={blockPreviewUrl || resolveAssetUrl(editingBlock?.imageUrl || '')}
            alt=""
            className={styles.imageDropPreview}
          />
        ) : (
          <span className={styles.imageDropPlaceholder}>
            {band === 'characters' ? 'Click to upload character portrait' : 'Upload image'}
          </span>
        )}
        <input
          aria-label="Picture"
          type="file"
          accept="image/*"
          onChange={(e) => setBlockFile(e.target.files?.[0] ?? null)}
        />
      </label>
    );

    return (
      <form className={styles.form} onSubmit={onSaveBlock} id="english-hub-block-form">
        <h2 className={styles.sectionTitle}>
          {editingBlock
            ? `Edit ${editingBlock.title}`
            : band === 'characters'
              ? 'Add character'
              : band === 'themes'
                ? 'Add theme card'
                : 'Add plot beat'}
        </h2>
        {(band === 'characters' || band === 'themes') ? imageField : null}
        {band === 'plot' && (
          <>
            <label className={styles.field}>
              <span>Marker</span>
              <input value={blockMarker} onChange={(e) => setBlockMarker(e.target.value)} maxLength={8} placeholder="1" />
            </label>
            <label className={styles.field}>
              <span>Tone</span>
              <select value={blockTone} onChange={(e) => setBlockTone(e.target.value as MarkerTone)}>
                {TONES.map((tone) => (
                  <option key={tone} value={tone}>{tone}</option>
                ))}
              </select>
            </label>
          </>
        )}
        <label className={styles.field}>
          <span>{band === 'characters' ? 'Role' : 'Eyebrow'}</span>
          <input
            value={blockEyebrow}
            onChange={(e) => setBlockEyebrow(e.target.value)}
            placeholder={band === 'plot' ? 'ACT 1' : band === 'characters' ? 'Tragic hero' : ''}
            maxLength={40}
          />
        </label>
        <label className={styles.field}>
          <span>{band === 'characters' ? 'Name' : 'Title'}</span>
          <input value={blockTitle} onChange={(e) => setBlockTitle(e.target.value)} required maxLength={120} />
        </label>
        <label className={styles.fieldWide}>
          <span>Description</span>
          <textarea value={blockDescription} onChange={(e) => setBlockDescription(e.target.value)} rows={2} maxLength={800} />
        </label>
        {band === 'plot' && (
          <label className={styles.field}>
            <span>Button label</span>
            <input value={blockPrimary} onChange={(e) => setBlockPrimary(e.target.value)} placeholder="Coming soon" />
          </label>
        )}
        {band === 'plot' ? imageField : null}
        <div className={styles.formActions}>
          <button type="submit" className={styles.submit} disabled={saving}>
            {editingBlock ? 'Save changes' : band === 'characters' ? 'Add character' : band === 'themes' ? 'Add theme' : 'Add beat'}
          </button>
          {editingBlock ? (
            <button type="button" className={styles.cancel} onClick={clearBlockForm} disabled={saving}>
              Cancel edit
            </button>
          ) : null}
        </div>
      </form>
    );
  }

  function previewTitle(): string {
    if (creating) return 'Preview — Hub card';
    const item = CONTENT_SECTIONS.find((s) => s.id === contentSection);
    return item ? `Preview — ${item.label}` : 'Preview';
  }

  function renderSectionPreview() {
    if (creating) {
      return (
        <div className={styles.previewCard}>
          <ArticleCard article={draftArticle} preview />
        </div>
      );
    }
    if (!selected) return <p className={styles.emptyHint}>Select an article first.</p>;

    switch (contentSection) {
      case 'hero':
        return draftSection ? (
          <div className={styles.heroPreview}>
            <SectionHero section={draftSection} />
          </div>
        ) : null;
      case 'key-facts':
        return <KeyFactsBox glance={draftGlance} />;
      case 'about':
        return <OverviewGlance title={selected.title} glance={draftGlance} highlight="about" />;
      case 'glance-themes':
        return <OverviewGlance title={selected.title} glance={draftGlance} highlight="themes" />;
      case 'exam':
        return <OverviewGlance title={selected.title} glance={draftGlance} highlight="exam" />;
      case 'revision-tip':
        return <RevisionTipBox tip={draftGlance.revisionTip} />;
      case 'plot':
        return (
          <div className={styles.previewStack}>
            <div className={styles.bandBannerPreview}>
              <div className={styles.bandBannerCopy}>
                <p>01 | {pageEyebrow || 'Overview'}</p>
                <h3>{pageTitle || 'Plot summary'}</h3>
                {pageDescription ? <p>{pageDescription}</p> : null}
              </div>
              {draftGlance.plotBannerImageUrl ? (
                <img src={resolveAssetUrl(draftGlance.plotBannerImageUrl)} alt="" />
              ) : (
                <div className={styles.bandBannerEmpty} aria-hidden />
              )}
            </div>
            {draftBlock && blockBand === 'plot' ? (
              <ul className={styles.timelinePreview}>
                <TimelineBlock block={draftBlock} isLast />
              </ul>
            ) : null}
          </div>
        );
      case 'characters':
        return (
          <OverviewCharacters
            title={selected.title}
            bannerImageUrl={draftGlance.charactersBannerImageUrl}
            bandTitle={draftGlance.charactersBandTitle}
            bandDescription={draftGlance.charactersBandDescription}
            characters={
              (editingBlock || draftBlock
                ? [{
                    id: (editingBlock || draftBlock)!.id,
                    name: blockTitle || (editingBlock || draftBlock)!.title,
                    role: blockEyebrow || (editingBlock || draftBlock)!.eyebrow,
                    blurb: blockDescription || (editingBlock || draftBlock)!.description,
                    imageUrl: blockPreviewUrl || (editingBlock || draftBlock)!.imageUrl,
                  }]
                : characterRows.map((block) => ({
                    id: block.id,
                    name: block.title,
                    role: block.eyebrow,
                    blurb: block.description,
                    imageUrl: block.imageUrl,
                  })))
            }
          />
        );
      case 'theme-cards':
        return (
          <OverviewThemes
            title={selected.title}
            bannerImageUrl={draftGlance.themesBannerImageUrl}
            bandTitle={draftGlance.themesBandTitle}
            bandDescription={draftGlance.themesBandDescription}
            themes={
              draftBlock && blockBand === 'themes'
                ? [themeCardFromBlock(draftBlock)]
                : themeRows.map(themeCardFromBlock)
            }
          />
        );
      case 'historical-context':
        return (
          <OverviewContext
            heading={glance.contextHeading || 'Historical context'}
            body={glance.contextBody || 'Context copy appears here.'}
            imageUrl={
              draftGlance.contextImageUrl
              || selected.quoteImageUrl
              || selected.imageUrl
            }
          />
        );
      case 'top-quotes':
        return (
          <OverviewQuotes
            title={selected.title}
            quotes={(glance.topQuotes ?? [])
              .map((quote, index) => quoteFromData({ ...quote, imageUrl: quoteFilePreviews[index] || quote.imageUrl }))
              .filter((quote) => quote.text.trim())}
          />
        );
      case 'faq':
        return (
          <OverviewFaq
            title={selected.title}
            faqs={
              glance.faqs.length > 0
                ? glance.faqs
                : [{ q: 'Add a question', a: 'Answer appears here.' }]
            }
          />
        );
      case 'sidebar-quote':
        return (
          <div className={styles.quoteCard}>
            {(quotePreviewUrl || selected.quoteImageUrl) ? (
              <img
                src={quotePreviewUrl || resolveAssetUrl(selected.quoteImageUrl)}
                alt=""
                className={styles.quoteImage}
              />
            ) : (
              <div className={styles.quoteImageEmpty} aria-hidden />
            )}
            <blockquote className={styles.quoteText}>
              {quoteText.trim() || '“Your quote appears here.”'}
            </blockquote>
            <p className={styles.quoteAttr}>{quoteAttribution.trim() || 'Attribution'}</p>
          </div>
        );
      case 'youtube-video':
        return video.enabled && youtubeVideoId(video.youtubeUrl) ? (
          <OverviewVideo video={video} />
        ) : (
          <p className={styles.emptyHint}>Enable the section and paste a valid YouTube link to preview.</p>
        );
      default:
        return null;
    }
  }

  function renderBlockList(list: EnglishHubBlock[], emptyLabel: string) {
    if (list.length === 0) {
      return <p className={styles.emptyHint}>{emptyLabel}</p>;
    }
    return (
      <ul className={styles.list}>
        {list.map((block) => (
          <li key={block.id} className={editingBlockId === block.id ? styles.itemSelected : styles.item}>
            {block.imageUrl ? (
              <img src={resolveAssetUrl(block.imageUrl)} alt="" className={styles.thumb} />
            ) : (
              <div className={styles.thumbEmpty} aria-hidden />
            )}
            <div className={styles.meta}>
              <strong>
                {block.eyebrow ? `${block.eyebrow}: ` : ''}{block.title}
              </strong>
              <span>{block.description}</span>
            </div>
            <button
              type="button"
              className={styles.edit}
              aria-label={`Edit ${block.title}`}
              onClick={() => startEditBlock(block)}
            >
              Edit
            </button>
            <label className={styles.imageAction}>
              <span>{block.imageUrl ? 'Change image' : 'Add image'}</span>
              <input
                type="file"
                accept="image/*"
                aria-label={`${block.imageUrl ? 'Change' : 'Add'} image for ${block.title}`}
                disabled={saving}
                onChange={(e) => {
                  void onBlockImage(block.id, e.target.files?.[0] ?? null);
                  e.currentTarget.value = '';
                }}
              />
            </label>
            <button type="button" className={styles.delete} onClick={() => onDeleteBlock(block.id)}>
              Delete
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className={styles.workspace}>
      <aside className={styles.rail} aria-label="Articles">
        <div className={styles.railHeader}>
          <p className={styles.railTitle}>Articles</p>
        </div>

        <div className={styles.railBody}>
          <button
            type="button"
            className={styles.newArticleBtn}
            onClick={() => {
              setSelectedId(null);
              setCreating(true);
              setPreviewOpen(false);
            }}
          >
            New article
          </button>

          <ul className={styles.railList}>
            {articles.map((article) => (
              <li key={article.id}>
                <button
                  type="button"
                  className={selectedId === article.id ? styles.railItemActive : styles.railItem}
                  onClick={() => selectArticle(article.id)}
                  aria-pressed={selectedId === article.id}
                >
                  {article.imageUrl ? (
                    <img src={resolveAssetUrl(article.imageUrl)} alt="" className={styles.railThumb} />
                  ) : (
                    <span className={styles.railThumbEmpty} aria-hidden />
                  )}
                  <span className={styles.railMeta}>
                    <strong>{article.title}</strong>
                    <span>{article.author}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {selected && !creating ? (
            <nav className={styles.railSections} aria-label="Overview content sections">
              {RAIL_GROUPS.map((group) => (
                <div key={group.id} className={styles.railGroup}>
                  <p className={styles.railTitle}>{group.title}</p>
                  {CONTENT_SECTIONS.filter((item) => item.group === group.id).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={contentSection === item.id ? styles.railSectionActive : styles.railSectionItem}
                      onClick={() => {
                        clearBlockForm();
                        if (item.id === 'ai-upload') setUploadFor('auto');
                        setContentSection(item.id);
                        setPreviewOpen(false);
                      }}
                      aria-pressed={contentSection === item.id}
                    >
                      <strong>{item.label}</strong>
                      <span>{item.hint}</span>
                    </button>
                  ))}
                </div>
              ))}
            </nav>
          ) : null}
        </div>
      </aside>

      <div className={styles.main}>
        <div className={styles.headerRow}>
          <header className={styles.header}>
            <h1 className={styles.title}>English Learning Hub</h1>
            <p className={styles.lead}>
              Edit each Overview section separately — Key facts, revision tip, characters with images, and more.
            </p>
          </header>
          <div className={styles.headerActions}>
            <a className={styles.viewSite} href="/english-hub" target="_blank" rel="noreferrer">
              Open hub
            </a>
          </div>
        </div>

        {error && <p className={styles.error} role="alert">{error}</p>}

        {creating && (
          <div className={styles.editorStack}>
            <div className={styles.editorBar}>
              <button type="button" className={styles.previewBtn} onClick={() => setPreviewOpen(true)}>
                <IoEyeOutline aria-hidden />
                Preview hub card
              </button>
            </div>
            <form className={styles.form} onSubmit={onCreateArticle}>
              <div className={styles.formHeader}>
                <h2 className={styles.sectionTitle}>New article</h2>
                <button
                  type="button"
                  className={styles.iconClose}
                  onClick={() => setCreating(false)}
                  aria-label="Close new article form"
                >
                  <IoCloseOutline aria-hidden />
                </button>
              </div>
              <label className={styles.field}>
                <span>Title</span>
                <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} />
              </label>
              <label className={styles.field}>
                <span>Author</span>
                <input value={author} onChange={(e) => setAuthor(e.target.value)} required maxLength={120} />
              </label>
              <label className={styles.field}>
                <span>Category</span>
                <select value={category} onChange={(e) => setCategory(e.target.value as EnglishHubCategoryId)}>
                  {ENGLISH_HUB_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.label}</option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                <span>Story type</span>
                <select value={kind} onChange={(e) => setKind(e.target.value as TextKind)}>
                  <option value="play">Play (acts and scenes)</option>
                  <option value="novel">Novel (chapters, staves…)</option>
                </select>
              </label>
              <label className={styles.field}>
                <span>Sections (hub badge)</span>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={sectionCount}
                  onChange={(e) => setSectionCount(Number(e.target.value) || 0)}
                />
              </label>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={fullTextIncluded}
                  onChange={(e) => setFullTextIncluded(e.target.checked)}
                />
                Full text included
              </label>
              <label className={styles.imageDrop}>
                <span className={styles.imageDropTitle}>Cover image</span>
                {coverPreviewUrl ? (
                  <img src={coverPreviewUrl} alt="" className={styles.imageDropPreview} />
                ) : (
                  <span className={styles.imageDropPlaceholder}>Choose an image</span>
                )}
                <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </label>
              <button type="submit" className={styles.submit} disabled={saving}>
                {saving ? 'Saving…' : 'Add article'}
              </button>
            </form>
          </div>
        )}

        {!creating && !selected && (
          <div className={styles.emptyState}>
            <p>Select an article in the sidebar to edit Overview sections and images.</p>
            <p className={styles.emptyHint}>Use New article only when you need a new text on the hub.</p>
          </div>
        )}

        {selected && !creating && (
          <>
            <div className={styles.toolbar}>
              <div>
                <h2 className={styles.sectionTitle}>Editing — {selected.title}</h2>
                <p className={styles.toolbarLead}>
                  Pick a section in the sidebar. Use Preview to see how it looks on the learner page.
                </p>
                <label className={styles.field}>
                  <span>Story type</span>
                  <select
                    value={selected.kind === 'novel' ? 'novel' : 'play'}
                    disabled={saving}
                    onChange={(e) => void onKindChange(e.target.value as TextKind)}
                  >
                    <option value="play">Play (acts and scenes)</option>
                    <option value="novel">Novel (chapters, staves…)</option>
                  </select>
                </label>
              </div>
              <div className={styles.itemActions}>
                <button
                  type="button"
                  className={styles.previewBtn}
                  onClick={() => setPreviewOpen(true)}
                >
                  <IoEyeOutline aria-hidden />
                  Preview
                </button>
                <a
                  className={styles.viewSite}
                  href={`/english-hub/${selected.slug}/overview`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open overview
                </a>
                <button type="button" className={styles.delete} onClick={() => onDelete(selected.id)}>
                  Delete
                </button>
              </div>
            </div>

            {contentSection === 'ai-upload' && (
              <AiUploadAdmin
                key={`${selected.id}:${uploadFor}`}
                article={selected}
                initialChoice={uploadFor}
                onOpen={(target) => setContentSection(sectionForTarget(target))}
              />
            )}
            {contentSection === 'full-text' && <FullTextAdmin article={selected} onUpload={() => openUpload('full-text')} />}
            {contentSection === 'music-video' && (
              <MusicVideoAdmin key={selected.id} article={selected} onSaved={() => void refreshArticles()} />
            )}
            {contentSection.startsWith('content:') && (
              <SectionContentAdmin
                key={contentSection}
                article={selected}
                section={contentSection.slice('content:'.length) as ImportableSection}
                onUpload={(s) => openUpload(s)}
              />
            )}

            {contentSection === 'hero' && selectedSection && draftSection && (
              <div className={styles.sectionLayout}>
                <form className={styles.form} onSubmit={onSaveSection}>
                  <h2 className={styles.sectionTitle}>Hero banner</h2>
                  <p className={styles.formLead}>Learner Overview hero — eyebrow, title, copy and wide image.</p>
                  <label className={styles.field}>
                    <span>Eyebrow</span>
                    <input value={pageEyebrow} onChange={(e) => setPageEyebrow(e.target.value)} maxLength={64} placeholder="GCSE ENGLISH LITERATURE" />
                  </label>
                  <label className={styles.field}>
                    <span>Page title</span>
                    <input value={pageTitle} onChange={(e) => setPageTitle(e.target.value)} required maxLength={120} placeholder="Macbeth at a Glance" />
                  </label>
                  <label className={styles.fieldWide}>
                    <span>Description</span>
                    <textarea value={pageDescription} onChange={(e) => setPageDescription(e.target.value)} rows={3} maxLength={600} />
                  </label>
                  <label className={styles.imageDrop}>
                    <span className={styles.imageDropTitle}>Banner image</span>
                    {(bannerPreviewUrl || selectedSection.bannerImageUrl) ? (
                      <img
                        src={bannerPreviewUrl || resolveAssetUrl(selectedSection.bannerImageUrl)}
                        alt=""
                        className={styles.imageDropPreviewWide}
                      />
                    ) : (
                      <span className={styles.imageDropPlaceholder}>Upload section banner</span>
                    )}
                    <input type="file" accept="image/*" onChange={(e) => setBannerFile(e.target.files?.[0] ?? null)} />
                  </label>
                  <button type="submit" className={styles.submit} disabled={saving}>Save hero banner</button>
                </form>
              </div>
            )}

            {contentSection === 'key-facts' && (
              <div className={styles.sectionLayout}>
                <form className={styles.form} onSubmit={(e) => onSaveGlance(e, ['genre', 'year', 'characters', 'signatureQuote'])}>
                  <h2 className={styles.sectionTitle}>Key facts</h2>
                  <p className={styles.formLead}>Dark side box beside “What is it about?”</p>
                  <label className={styles.field}>
                    <span>Genre</span>
                    <input value={glance.genre} onChange={(e) => setGlance({ ...glance, genre: e.target.value })} maxLength={80} placeholder="Tragedy" />
                  </label>
                  <label className={styles.field}>
                    <span>Year</span>
                    <input value={glance.year} onChange={(e) => setGlance({ ...glance, year: e.target.value })} maxLength={40} placeholder="c. 1606" />
                  </label>
                  <label className={styles.fieldWide}>
                    <span>Main characters (list)</span>
                    <textarea
                      value={glance.characters}
                      onChange={(e) => setGlance({ ...glance, characters: e.target.value })}
                      rows={2}
                      maxLength={300}
                      placeholder="Macbeth, Lady Macbeth, Banquo…"
                    />
                  </label>
                  <label className={styles.fieldWide}>
                    <span>Signature quote</span>
                    <textarea
                      value={glance.signatureQuote}
                      onChange={(e) => setGlance({ ...glance, signatureQuote: e.target.value })}
                      rows={2}
                      maxLength={280}
                    />
                  </label>
                  <button type="submit" className={styles.submit} disabled={saving}>Save key facts</button>
                </form>
              </div>
            )}

            {contentSection === 'about' && (
              <div className={styles.sectionLayout}>
                <form className={styles.form} onSubmit={(e) => onSaveGlance(e, ['about', 'intro', 'heading'])}>
                  <h2 className={styles.sectionTitle}>About card</h2>
                  <label className={styles.fieldWide}>
                    <span>About text</span>
                    <textarea
                      value={glance.about}
                      onChange={(e) => setGlance({ ...glance, about: e.target.value })}
                      rows={5}
                      maxLength={2000}
                    />
                  </label>
                  <button type="submit" className={styles.submit} disabled={saving}>Save about</button>
                </form>
              </div>
            )}

            {contentSection === 'glance-themes' && (
              <div className={styles.sectionLayout}>
                <form className={styles.form} onSubmit={(e) => onSaveGlance(e, ['themes'])}>
                  <h2 className={styles.sectionTitle}>Theme chips</h2>
                  <p className={styles.formLead}>One theme per line (or comma-separated).</p>
                  <label className={styles.fieldWide}>
                    <span>Themes</span>
                    <textarea value={themesText} onChange={(e) => setThemesText(e.target.value)} rows={6} />
                  </label>
                  <button type="submit" className={styles.submit} disabled={saving}>Save theme chips</button>
                </form>
              </div>
            )}

            {contentSection === 'exam' && (
              <div className={styles.sectionLayout}>
                <form className={styles.form} onSubmit={(e) => onSaveGlance(e, ['examWhy'])}>
                  <h2 className={styles.sectionTitle}>Exam importance</h2>
                  <label className={styles.fieldWide}>
                    <span>Why it matters for exams</span>
                    <textarea
                      value={glance.examWhy}
                      onChange={(e) => setGlance({ ...glance, examWhy: e.target.value })}
                      rows={5}
                      maxLength={2000}
                    />
                  </label>
                  <button type="submit" className={styles.submit} disabled={saving}>Save exam copy</button>
                </form>
              </div>
            )}

            {contentSection === 'revision-tip' && (
              <div className={styles.sectionLayout}>
                <form className={styles.form} onSubmit={(e) => onSaveGlance(e, ['revisionTip'])}>
                  <h2 className={styles.sectionTitle}>Revision tip</h2>
                  <p className={styles.formLead}>Orange side box next to the exam card.</p>
                  <label className={styles.fieldWide}>
                    <span>Tip</span>
                    <textarea
                      value={glance.revisionTip}
                      onChange={(e) => setGlance({ ...glance, revisionTip: e.target.value })}
                      rows={4}
                      maxLength={800}
                    />
                  </label>
                  <button type="submit" className={styles.submit} disabled={saving}>Save revision tip</button>
                </form>
              </div>
            )}

            {contentSection === 'plot' && selectedSection && (
              <div className={styles.editorStack}>
                {renderBandBannerEditor('plot', 'Plot')}
                <h3 className={styles.listHeading}>Saved plot beats</h3>
                {renderBlockList(plotBlocks, 'No plot beats yet — add one below.')}
                {renderBlockForm('plot')}
              </div>
            )}

            {contentSection === 'characters' && selectedSection && (
              <div className={styles.editorStack}>
                {renderBandBannerEditor('characters', 'Characters')}
                <h3 className={styles.listHeading}>
                  {characterBlocks.length > 0 ? 'Characters' : 'Characters on Overview'}
                </h3>
                <p className={styles.listLead}>
                  {characterSeeds.length > 0
                    ? 'Rows without a portrait yet are live Overview defaults. Import them to CMS, or Edit one and Save changes.'
                    : 'Click Edit to change name/role/description, or Add/Change image for a portrait.'}
                </p>
                {characterSeeds.length > 0 ? (
                  <button
                    type="button"
                    className={styles.submit}
                    disabled={saving}
                    onClick={() => void importSeedBlocks('characters', characterSeeds)}
                  >
                    {saving ? 'Saving…' : 'Import Overview characters to CMS'}
                  </button>
                ) : null}
                {renderBlockList(
                  characterRows,
                  'No characters yet — use Add character below (include a portrait image).',
                )}
                {renderBlockForm('characters')}
              </div>
            )}

            {contentSection === 'theme-cards' && selectedSection && (
              <div className={styles.editorStack}>
                {renderBandBannerEditor('themes', 'Themes')}
                <h3 className={styles.listHeading}>
                  {themeBlocks.length > 0 ? 'Theme cards' : 'Themes on Overview'}
                </h3>
                <p className={styles.listLead}>
                  {themeSeeds.length > 0
                    ? 'Rows without CMS yet are live Overview defaults. Import them, or Edit one and Save changes.'
                    : 'Click Edit to change title/description, or Add/Change image for a card picture.'}
                </p>
                {themeSeeds.length > 0 ? (
                  <button
                    type="button"
                    className={styles.submit}
                    disabled={saving}
                    onClick={() => void importSeedBlocks('themes', themeSeeds)}
                  >
                    {saving ? 'Saving…' : 'Import Overview themes to CMS'}
                  </button>
                ) : null}
                {renderBlockList(
                  themeRows,
                  'No theme cards yet — use Add theme below.',
                )}
                {renderBlockForm('themes')}
              </div>
            )}

            {contentSection === 'historical-context' && (
              <div className={styles.sectionLayout}>
                <form
                  className={styles.form}
                  onSubmit={(e) => onSaveGlance(e, ['contextHeading', 'contextBody'])}
                >
                  <h2 className={styles.sectionTitle}>Historical context</h2>
                  <p className={styles.formLead}>
                    Cream context card near the bottom of Overview (before FAQ). Upload an image for the right-hand art.
                  </p>
                  <label className={styles.field}>
                    <span>Heading</span>
                    <input
                      value={glance.contextHeading}
                      onChange={(e) => setGlance({ ...glance, contextHeading: e.target.value })}
                      maxLength={120}
                      placeholder="Historical context"
                    />
                  </label>
                  <label className={styles.fieldWide}>
                    <span>Body</span>
                    <textarea
                      value={glance.contextBody}
                      onChange={(e) => setGlance({ ...glance, contextBody: e.target.value })}
                      rows={10}
                      maxLength={8000}
                    />
                  </label>
                  <button type="submit" className={styles.submit} disabled={saving}>
                    Save historical context
                  </button>
                  <label className={styles.imageDrop}>
                    <span className={styles.imageDropTitle}>Context image</span>
                    {(contextImagePreview || glance.contextImageUrl) ? (
                      <img
                        src={contextImagePreview || resolveAssetUrl(glance.contextImageUrl)}
                        alt=""
                        className={styles.imageDropPreviewWide}
                      />
                    ) : (
                      <span className={styles.imageDropPlaceholder}>Upload context image</span>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      aria-label="Historical context image"
                      onChange={(e) => setContextImageFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                  <button
                    type="button"
                    className={styles.submit}
                    disabled={saving || !contextImageFile}
                    onClick={() => void onSaveContextImage()}
                  >
                    {saving ? 'Saving…' : 'Save context image'}
                  </button>
                </form>
              </div>
            )}

            {contentSection === 'top-quotes' && (
              <div className={styles.sectionLayout}>
                <TopQuotesEditor
                  quotes={glance.topQuotes ?? []}
                  files={quoteFiles}
                  saving={saving}
                  onChange={(topQuotes, files) => {
                    setGlance((prev) => ({ ...prev, topQuotes }));
                    setQuoteFiles(files);
                  }}
                  onFile={(index, file) =>
                    setQuoteFiles((prev) => {
                      const next = [...prev];
                      next[index] = file;
                      return next;
                    })
                  }
                  onSubmit={(e) => void onSaveTopQuotes(e)}
                />
              </div>
            )}

            {contentSection === 'faq' && (
              <div className={styles.sectionLayout}>
                <form className={styles.form} onSubmit={(e) => onSaveGlance(e, ['faqs'])}>
                  <h2 className={styles.sectionTitle}>Frequently asked questions</h2>
                  <p className={styles.formLead}>
                    Accordion under Historical context. The page heading uses the article title plus “frequently asked questions”.
                  </p>
                  <div className={styles.fieldWide}>
                    <span>Questions</span>
                    {(glance.faqs.length > 0 ? glance.faqs : [{ q: '', a: '' }]).map((item, index) => (
                      <div key={`faq-${index}`} className={styles.highlightEditor}>
                        <label className={styles.fieldWide}>
                          <span>Question</span>
                          <input
                            value={item.q}
                            onChange={(e) => {
                              const faqs = [...(glance.faqs.length ? glance.faqs : [{ q: '', a: '' }])];
                              faqs[index] = { ...faqs[index], q: e.target.value };
                              setGlance({ ...glance, faqs });
                            }}
                            maxLength={200}
                          />
                        </label>
                        <label className={styles.fieldWide}>
                          <span>Answer</span>
                          <textarea
                            value={item.a}
                            onChange={(e) => {
                              const faqs = [...(glance.faqs.length ? glance.faqs : [{ q: '', a: '' }])];
                              faqs[index] = { ...faqs[index], a: e.target.value };
                              setGlance({ ...glance, faqs });
                            }}
                            rows={3}
                            maxLength={1200}
                          />
                        </label>
                        <button
                          type="button"
                          className={styles.delete}
                          onClick={() => {
                            const faqs = (glance.faqs.length ? glance.faqs : [{ q: '', a: '' }]).filter(
                              (_, i) => i !== index,
                            );
                            setGlance({ ...glance, faqs });
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className={styles.cancel}
                      onClick={() => {
                        const faqs = [...(glance.faqs.length ? glance.faqs : []), { q: '', a: '' }];
                        setGlance({ ...glance, faqs: faqs.slice(0, 12) });
                      }}
                      disabled={glance.faqs.length >= 12}
                    >
                      Add question
                    </button>
                  </div>
                  <button type="submit" className={styles.submit} disabled={saving}>
                    Save FAQ
                  </button>
                </form>
              </div>
            )}

            {contentSection === 'sidebar-quote' && (
              <div className={styles.createLayout}>
                <form className={styles.form} onSubmit={onSaveQuote}>
                  <h2 className={styles.sectionTitle}>Sidebar quote</h2>
                  <p className={styles.formLead}>Learner left rail quote card.</p>
                  <label className={styles.fieldWide}>
                    <span>Quote</span>
                    <textarea value={quoteText} onChange={(e) => setQuoteText(e.target.value)} rows={2} maxLength={280} />
                  </label>
                  <label className={styles.field}>
                    <span>Attribution</span>
                    <input value={quoteAttribution} onChange={(e) => setQuoteAttribution(e.target.value)} maxLength={120} />
                  </label>
                  <label className={styles.imageDrop}>
                    <span className={styles.imageDropTitle}>Quote card image</span>
                    {(quotePreviewUrl || selected.quoteImageUrl) ? (
                      <img
                        src={quotePreviewUrl || resolveAssetUrl(selected.quoteImageUrl)}
                        alt=""
                        className={styles.imageDropPreview}
                      />
                    ) : (
                      <span className={styles.imageDropPlaceholder}>Upload image</span>
                    )}
                    <input type="file" accept="image/*" onChange={(e) => setQuoteFile(e.target.files?.[0] ?? null)} />
                  </label>
                  <button type="submit" className={styles.submit} disabled={saving}>Save quote</button>
                </form>
              </div>
            )}

            {contentSection === 'youtube-video' && (
              <div className={styles.sectionLayout}>
                <form className={styles.form} onSubmit={onSaveVideo}>
                  <h2 className={styles.sectionTitle}>YouTube video</h2>
                  <div className={styles.howTo}>
                    <p className={styles.howToTitle}>How to add a video</p>
                    <ol className={styles.howToSteps}>
                      <li>Open the video on YouTube and copy the link from the address bar (or use Share → Copy).</li>
                      <li>
                        Paste it below. These all work:
                        <code>youtube.com/watch?v=…</code>, <code>youtu.be/…</code>, or just the 11-character id.
                      </li>
                      <li>Write a short title and description for the left column.</li>
                      <li>Optional: add up to 6 highlight bullets (title + one line).</li>
                      <li>Tick <strong>Show on Overview</strong>, then Save. It appears under the FAQ.</li>
                    </ol>
                  </div>
                  <label className={styles.check}>
                    <input
                      type="checkbox"
                      checked={video.enabled}
                      onChange={(e) => setVideo({ ...video, enabled: e.target.checked })}
                    />
                    Show on Overview (below FAQ)
                  </label>
                  <label className={styles.fieldWide}>
                    <span>YouTube link or video id</span>
                    <input
                      value={video.youtubeUrl}
                      onChange={(e) => setVideo({ ...video, youtubeUrl: e.target.value })}
                      placeholder="https://www.youtube.com/watch?v=…"
                      maxLength={300}
                    />
                    <span className={styles.hint}>
                      {youtubeVideoId(video.youtubeUrl)
                        ? `Detected video id: ${youtubeVideoId(video.youtubeUrl)}`
                        : 'No valid YouTube id yet — paste a full link.'}
                    </span>
                  </label>
                  <label className={styles.field}>
                    <span>Title</span>
                    <input
                      value={video.title}
                      onChange={(e) => setVideo({ ...video, title: e.target.value })}
                      placeholder="Macbeth music video"
                      maxLength={120}
                    />
                  </label>
                  <label className={styles.fieldWide}>
                    <span>Description</span>
                    <textarea
                      value={video.description}
                      onChange={(e) => setVideo({ ...video, description: e.target.value })}
                      rows={3}
                      maxLength={600}
                      placeholder="Watch this modern retelling…"
                    />
                  </label>
                  <div className={styles.fieldWide}>
                    <span>Highlights (optional)</span>
                    <p className={styles.hint}>Each bullet shows as a purple card beside the player.</p>
                    {video.highlights.map((item, index) => (
                      <div key={`hl-${index}`} className={styles.highlightEditor}>
                        <label className={styles.field}>
                          <span>Icon</span>
                          <select
                            value={item.icon}
                            onChange={(e) => updateHighlight(index, { icon: e.target.value as OverviewVideoHighlight['icon'] })}
                          >
                            <option value="play">Play</option>
                            <option value="book">Book</option>
                            <option value="bulb">Bulb</option>
                          </select>
                        </label>
                        <label className={styles.field}>
                          <span>Title</span>
                          <input
                            value={item.title}
                            onChange={(e) => updateHighlight(index, { title: e.target.value })}
                            maxLength={80}
                          />
                        </label>
                        <label className={styles.fieldWide}>
                          <span>Description</span>
                          <input
                            value={item.description}
                            onChange={(e) => updateHighlight(index, { description: e.target.value })}
                            maxLength={200}
                          />
                        </label>
                        <button type="button" className={styles.delete} onClick={() => removeHighlight(index)}>
                          Remove
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className={styles.cancel}
                      onClick={addHighlight}
                      disabled={video.highlights.length >= 6}
                    >
                      Add highlight
                    </button>
                  </div>
                  <button type="submit" className={styles.submit} disabled={saving}>
                    {saving ? 'Saving…' : 'Save YouTube video'}
                  </button>
                </form>
              </div>
            )}
          </>
        )}
      </div>

      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={previewTitle()}
        size="lg"
      >
        <div className={styles.previewModalBody}>
          {renderSectionPreview()}
        </div>
      </Modal>
    </div>
  );
}
