/**
 * `/api/worksheet-templates` — the worksheet template builder (#200).
 *
 * A template is a patch on the key-stage tokens: everything it does not mention keeps the
 * default the engine already has. The preview renders a sample worksheet with the draft, so the
 * editor shows the real thing rather than an approximation.
 */

/** One of the twelve blocks, as a school placed it on the sheet (#224). */
/**
 * Where a block's content comes from (#242).
 *
 * `dynamic` is the default and the point of the tool: the block is generated for whichever key
 * stage, year, subject and topic the learner picked, so one template serves every lesson.
 * `static` pins content the school writes once — a house-style tip, a standing challenge — and
 * the generator leaves it alone.
 */
export type BlockSource = 'dynamic' | 'static';

export type BlockChoice = {
  /**
   * This placing's own id. The same block may be placed more than once — a *Warm up* and a *Now
   * try these* that are both Short Questions — so the id, not the kind, is what settings, the
   * open panel and a pinned picture refer to (#263).
   */
  id: string;
  kind: string;
  /** `false` takes the block off the sheet; absent keeps it. */
  show?: boolean;
  /** Force the width instead of letting the content decide. */
  span?: 'full' | 'half';
  /** The school's own heading for the block. */
  title?: string;
  /** Where the content comes from; absent means dynamic. */
  source?: BlockSource;
  /** The fixed content, when `source` is static. */
  content?: string;
  /** Narrow a dynamic block to one subject, leaving the rest of the sheet as chosen. */
  subjectId?: number | null;
  /** Narrow a dynamic block to one topic. */
  topicId?: number | null;
  /** How many columns this block lays its questions in, overriding the sheet default. */
  columns?: 1 | 2 | 3;
  /** Whether this block may carry figures. */
  images?: boolean;
  /** Which of the key stage's accents the block prints in. */
  colour?: BlockColour;
};

/** The accents a block may take, named rather than free colour so a sheet stays a family (#242). */
export const BLOCK_COLOURS = ['default', 'primary', 'accent', 'success', 'warning', 'muted'] as const;
export type BlockColour = (typeof BLOCK_COLOURS)[number];

export const BLOCK_COLOUR_LABELS: Record<BlockColour, string> = {
  default: 'Key stage default',
  primary: 'Brand colour',
  accent: 'Accent',
  success: 'Green',
  warning: 'Amber',
  muted: 'Quiet grey',
};

/** A block in the palette, as the engine describes it. */
export type BlockSpec = {
  kind: string;
  label: string;
  description: string;
  group: 'questions' | 'support' | 'fun';
};

/** What a picture a teacher uploaded is for, and where it may sit (#245). */
export const PICTURE_ROLES = ['decoration', 'mascot', 'counter'] as const;
export type PictureRole = (typeof PICTURE_ROLES)[number];

export const PICTURE_ROLE_LABELS: Record<PictureRole, string> = {
  decoration: 'Spread across the sheet',
  mascot: 'Mascot, in the corner',
  counter: 'Objects to count',
};

export const PICTURE_ALIGNS = ['auto', 'left', 'right', 'centre'] as const;
export type PictureAlign = (typeof PICTURE_ALIGNS)[number];

export type TemplateImage = {
  url: string;
  alt?: string;
  role?: PictureRole;
  align?: PictureAlign;
  /** Pin it to one placed block instead of letting the engine spread it (#263). */
  blockId?: string | null;
  /** How a template saved before blocks could repeat pinned one: to the first of a kind. */
  blockKind?: string | null;
};

export type TemplateOverrides = {
  /** Pictures the teacher uploaded; the engine spreads them across the blocks. */
  images?: TemplateImage[];
  /** The order the blocks come down the page, and what each one looks like. */
  blocks?: BlockChoice[];
  brand?: {
    name?: string;
    tagline?: string;
    logoUrl?: string;
    primary?: string;
    ink?: string;
    accentSoft?: string;
  };
  type?: {
    bodyPt?: number;
    headingPt?: number;
    sectionPt?: number;
    smallPt?: number;
    lineHeight?: number;
  };
  spacing?: { sectionGapMm?: number; questionGapMm?: number; pageMarginMm?: number };
  sections?: {
    style?: 'numbered-panels' | 'lettered' | 'lettered-exam';
    columns?: number;
    panelTints?: string[];
    numbering?: 'per-panel' | 'continuous';
  };
  answers?: {
    space?: 'box-large' | 'box-generous' | 'lines-medium' | 'by-marks';
    boxMm?: number;
    linesPerMark?: number;
  };
  instructions?: { words?: number; tone?: string };
  show?: {
    marks?: boolean;
    selfCheck?: boolean;
    mascot?: boolean;
    objective?: boolean;
    metaStrip?: boolean;
    keySkills?: boolean;
    nextSteps?: boolean;
    wellDone?: boolean;
  };
  challengeLabel?: string;
  footerTagline?: string;
};

export type WorksheetTemplateView = {
  id: string;
  schoolId: string | null;
  name: string;
  version: number;
  keyStage: string;
  yearGroup: string;
  subjectId: number | null;
  isDefault: boolean;
  overrides: TemplateOverrides;
  updatedAt?: string;
};

export type TemplateDraft = {
  name: string;
  keyStage: string;
  yearGroup: string;
  subjectId: number | null;
  isDefault: boolean;
  overrides: TemplateOverrides;
};

async function send<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    ...init,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(body?.message ?? `Template request failed (${response.status})`);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

/** The palette, straight from the engine — the client never keeps its own copy. */
/**
 * Upload a picture for a template (#245).
 *
 * It goes through the platform's one upload route, so a worksheet picture lands in the same
 * `rl_uploads` volume, with the same size limit and the same backup, as every other upload.
 */
export async function uploadTemplateImage(file: File): Promise<{ url: string }> {
  const form = new FormData();
  form.append('file', file);
  const response = await fetch('/api/upload?folder=worksheet-templates', {
    method: 'POST',
    credentials: 'include',
    body: form,
  });
  if (!response.ok) {
    const detail = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(detail.message || 'That picture would not upload');
  }
  const saved = (await response.json()) as { url?: string };
  if (!saved.url) throw new Error('That picture would not upload');
  return { url: saved.url };
}

export function listBlocks(): Promise<{ blocks: BlockSpec[] }> {
  return send<{ blocks: BlockSpec[] }>('/api/worksheet-templates/blocks');
}

export function listTemplates(keyStage?: string): Promise<{ items: WorksheetTemplateView[] }> {
  const query = keyStage ? `?keyStage=${encodeURIComponent(keyStage)}` : '';
  return send(`/api/worksheet-templates${query}`);
}

export function getTemplate(id: string): Promise<WorksheetTemplateView> {
  return send(`/api/worksheet-templates/${id}`);
}

export function createTemplate(draft: TemplateDraft): Promise<WorksheetTemplateView> {
  return send('/api/worksheet-templates', { method: 'POST', body: JSON.stringify(draft) });
}

export function saveTemplate(
  id: string,
  draft: Partial<TemplateDraft>,
): Promise<WorksheetTemplateView> {
  return send(`/api/worksheet-templates/${id}`, { method: 'PATCH', body: JSON.stringify(draft) });
}

export function duplicateTemplate(id: string): Promise<WorksheetTemplateView> {
  return send(`/api/worksheet-templates/${id}/duplicate`, { method: 'POST', body: '{}' });
}

export function resetTemplate(id: string): Promise<WorksheetTemplateView> {
  return send(`/api/worksheet-templates/${id}/reset`, { method: 'POST', body: '{}' });
}

export function deleteTemplate(id: string): Promise<void> {
  return send(`/api/worksheet-templates/${id}`, { method: 'DELETE' });
}

/** The sample sheet for a key stage, rendered with the draft in hand — and its page count. */
export function previewTemplate(body: {
  keyStage: string;
  overrides: TemplateOverrides;
  name?: string;
  theme?: 'printer_friendly' | 'colourful';
  answers?: boolean;
}): Promise<{ html: string; keyStage: string; pages: number | null }> {
  return send('/api/worksheet-templates/preview', { method: 'POST', body: JSON.stringify(body) });
}

export const KEY_STAGES = ['EYFS', 'KS1', 'KS2', 'KS3', 'KS4', 'KS5'] as const;

export const KEY_STAGE_LABELS: Record<string, string> = {
  EYFS: 'Early Years',
  KS1: 'KS1',
  KS2: 'KS2',
  KS3: 'KS3',
  KS4: 'GCSE',
  KS5: 'A Level',
};

/**
 * What a new template starts as (#264).
 *
 * Not an empty arrangement. A blank sheet beside a live preview of a full key-stage worksheet is
 * the worst of both: the first thing a teacher saw was a sheet they had not built, and the
 * arrangement looked like a control that did nothing. These four are a worksheet anyone would
 * recognise — a heading, two kinds of question, something at the end — and the teacher adds to
 * them. Opening a template that was saved shows what was saved, nothing added.
 */
export const STARTING_BLOCKS: readonly string[] = [
  'title',
  'multiple-choice',
  'short-questions',
  'well-done',
];

/** A block id that is not already taken: the kind, then `kind-2`, `kind-3`. */
export function nextBlockId(kind: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  if (!used.has(kind)) return kind;
  let n = 2;
  while (used.has(`${kind}-${n}`)) n += 1;
  return `${kind}-${n}`;
}

/** Fill in the ids a template saved before blocks could repeat has not got. */
export function withBlockIds(blocks: BlockChoice[] = []): BlockChoice[] {
  const taken: string[] = [];
  return blocks.map((block) => {
    const id = block.id && !taken.includes(block.id) ? block.id : nextBlockId(block.kind, taken);
    taken.push(id);
    return { ...block, id };
  });
}

export function startingBlocks(): BlockChoice[] {
  return STARTING_BLOCKS.map((kind) => ({ id: kind, kind }));
}

export function emptyDraft(keyStage = 'KS3'): TemplateDraft {
  return {
    name: '',
    keyStage,
    yearGroup: '',
    subjectId: null,
    isDefault: false,
    overrides: { blocks: startingBlocks() },
  };
}

/** Drops empty objects so a draft with nothing set sends `{}` rather than a tree of blanks. */
export function tidyOverrides(overrides: TemplateOverrides): TemplateOverrides {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined || value === '' || value === null) continue;
    // An empty arrangement is not an arrangement: saving [] would claim the school placed nothing.
    if (Array.isArray(value) && value.length === 0) continue;
    if (typeof value === 'object' && !Array.isArray(value)) {
      const inner = Object.fromEntries(
        Object.entries(value as Record<string, unknown>).filter(
          ([, item]) => item !== undefined && item !== '' && item !== null,
        ),
      );
      if (Object.keys(inner).length > 0) out[key] = inner;
      continue;
    }
    out[key] = value;
  }
  return out as TemplateOverrides;
}
