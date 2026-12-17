/**
 * The official June grade boundaries of AQA, OCR and Pearson Edexcel, as `scripts/grade-boundaries`
 * imports them into `server/data/grade-boundaries/` (one file per board, qualification and year).
 *
 * A course ("specification") has one tier per entry: Foundation and Higher, or one untiered entry.
 * Each tier has its subject boundaries (the grade is set by the total), its papers with their
 * notional boundaries, and the ways a learner can sit them: `slots` (from each slot a learner sits
 * `choose` of the papers listed) or `routes` (whole combinations, some with their own boundaries).
 */

import fs from 'node:fs';
import path from 'node:path';
import { serverRoot } from '../../core/config/index.js';
import { AppError } from '../../core/errors/index.js';

export type Boundaries = Record<string, number>;

export interface Paper {
  code: string;
  name: string;
  max: number;
  /** The paper's marks once the board weights it, when that differs from its raw maximum. */
  scaledMax?: number;
  /** Notional: what a learner at each grade typically scored on this paper. Not a rule. */
  boundaries: Boundaries;
}

export interface Slot {
  choose: number;
  from: string[];
}

export interface Route {
  components: string[];
  max?: number;
  boundaries?: Boundaries;
  estimate?: boolean;
}

export interface EntryOption {
  code: string;
  max: number;
  boundaries: Boundaries;
}

export interface Tier {
  tier: 'F' | 'H' | null;
  max: number;
  boundaries: Boundaries;
  components: Paper[];
  slots: Slot[] | null;
  routes: Route[];
  /** The papers do not add up to the subject total in the published tables (the board weights them). */
  estimate: boolean;
  /** One entry option of a course entered by option (AQA "8145AA"). */
  option?: string;
  /** Entry options that share these papers, each with its own boundaries (AQA History). */
  options?: EntryOption[];
}

export type Scale = 'gcse' | 'double' | 'a-level' | 'as';

export interface Spec {
  code: string;
  title: string;
  scale: Scale;
  tiers: Tier[];
}

interface BoundaryFile {
  board: Board;
  qualification: Qualification;
  year: number;
  series: string;
  sources: string[];
  specs: Spec[];
}

interface IndexEntry {
  board: Board;
  qualification: Qualification;
  year: number;
  file: string;
  specs: number;
}

export const BOARDS = ['aqa', 'edexcel', 'ocr'] as const;
export type Board = (typeof BOARDS)[number];
export const QUALIFICATIONS = ['gcse', 'a-level', 'as'] as const;
export type Qualification = (typeof QUALIFICATIONS)[number];

export const BOARD_NAMES: Record<Board, string> = { aqa: 'AQA', edexcel: 'Pearson Edexcel', ocr: 'OCR' };
export const QUALIFICATION_NAMES: Record<Qualification, string> = { gcse: 'GCSE', 'a-level': 'A level', as: 'AS level' };

/** Highest grade first. Combined Science GCSEs award two grades, 9-9 down to 1-1. */
export const SCALES: Record<Scale, string[]> = {
  gcse: ['9', '8', '7', '6', '5', '4', '3', '2', '1'],
  double: ['9-9', '9-8', '8-8', '8-7', '7-7', '7-6', '6-6', '6-5', '5-5', '5-4', '4-4', '4-3', '3-3', '3-2', '2-2', '2-1', '1-1'],
  'a-level': ['A*', 'A', 'B', 'C', 'D', 'E'],
  as: ['A', 'B', 'C', 'D', 'E'],
};

const DATA_DIR = path.join(serverRoot, 'data', 'grade-boundaries');

let index: IndexEntry[] | null = null;
const files = new Map<string, BoundaryFile>();

function readJson<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8')) as T;
}

function entries(): IndexEntry[] {
  index ??= readJson<IndexEntry[]>('index.json');
  return index;
}

function fileFor(board: Board, qualification: Qualification, year: number): BoundaryFile | null {
  const entry = entries().find((e) => e.board === board && e.qualification === qualification && e.year === year);
  if (!entry) return null;
  let file = files.get(entry.file);
  if (!file) {
    file = readJson<BoundaryFile>(entry.file);
    files.set(entry.file, file);
  }
  return file;
}

/** The boards, their qualifications, and the June series each has, newest first. */
export function catalogue() {
  return BOARDS.map((board) => ({
    key: board,
    name: BOARD_NAMES[board],
    qualifications: QUALIFICATIONS.map((qualification) => ({
      key: qualification,
      name: QUALIFICATION_NAMES[qualification],
      years: entries()
        .filter((e) => e.board === board && e.qualification === qualification)
        .map((e) => e.year)
        .sort((a, b) => b - a),
    })).filter((q) => q.years.length > 0),
  })).filter((b) => b.qualifications.length > 0);
}

export function latestYear(board: Board, qualification: Qualification): number | null {
  const years = entries()
    .filter((e) => e.board === board && e.qualification === qualification)
    .map((e) => e.year);
  return years.length ? Math.max(...years) : null;
}

function tierSummary(spec: Spec) {
  return {
    code: spec.code,
    title: spec.title,
    tiers: [...new Set(spec.tiers.map((t) => t.tier))],
    options: spec.tiers.reduce((n, t) => n + (t.options?.length ?? (t.option ? 1 : 0)), 0),
  };
}

const normalise = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Courses whose code or title matches, exact codes first. Empty text lists them all. */
export function searchSpecs(board: Board, qualification: Qualification, year: number, text: string, limit = 80) {
  const file = fileFor(board, qualification, year);
  if (!file) return [];
  const query = normalise(text);
  const words = query.split(' ').filter(Boolean);
  const code = text.trim().toUpperCase();
  const scored = file.specs
    .map((spec) => {
      const title = normalise(spec.title);
      let score = -1;
      if (!words.length) score = 0;
      else if (spec.code === code) score = 3;
      else if (spec.code.startsWith(code)) score = 2;
      // "maths" finds Mathematics, "sciences" finds Science.
      else if (words.every((w) => title.includes(w) || (w.length > 3 && w.endsWith('s') && title.includes(w.slice(0, -1)))))
        score = title.startsWith(words[0]) ? 1.5 : 1;
      return { spec, score };
    })
    .filter((row) => row.score >= 0)
    .sort((a, b) => b.score - a.score || a.spec.title.localeCompare(b.spec.title) || a.spec.code.localeCompare(b.spec.code));
  return scored.slice(0, limit).map((row) => tierSummary(row.spec));
}

export function findSpec(board: Board, qualification: Qualification, year: number, code: string) {
  const file = fileFor(board, qualification, year);
  const spec = file?.specs.find((s) => s.code === code);
  if (!file || !spec) {
    throw new AppError('COURSE_NOT_FOUND', 404, `${BOARD_NAMES[board]} has no ${QUALIFICATION_NAMES[qualification]} ${code} in June ${year}.`);
  }
  return { file, spec };
}

/** What the learner picked: the tier, the entry option and the papers they sit. */
export interface Selection {
  tier: 'F' | 'H' | null;
  option?: string;
  papers?: string[];
}

export interface Resolved {
  tier: Tier;
  option: string | null;
  max: number;
  boundaries: Boundaries;
  papers: Paper[];
  estimate: boolean;
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * The tier, option and papers a selection points to, and the subject boundaries that apply. Missing
 * choices take the first offered, so a course with one way of sitting it needs none.
 */
export function resolve(spec: Spec, selection: Selection): Resolved {
  const tiers = spec.tiers.filter((t) => t.tier === selection.tier);
  if (!tiers.length) {
    throw AppError.badRequest('TIER_NOT_OFFERED', `${spec.code} has no ${selection.tier === 'F' ? 'Foundation' : selection.tier === 'H' ? 'Higher' : 'untiered'} entry.`);
  }
  let tier = tiers[0];
  let option: EntryOption | null = null;
  const offered = tiers.flatMap((t) => (t.options ?? (t.option ? [{ code: t.option, max: t.max, boundaries: t.boundaries }] : [])).map((o) => ({ t, o })));
  if (offered.length) {
    const hit = offered.find(({ o }) => o.code === selection.option) ?? (selection.option ? null : offered[0]);
    if (!hit) throw AppError.badRequest('OPTION_NOT_OFFERED', `${spec.code} has no entry option ${selection.option}.`);
    tier = hit.t;
    option = hit.o;
  }

  const byCode = new Map(tier.components.map((p) => [p.code, p]));
  const chosen = selection.papers ?? [];
  let codes: string[];
  let route: Route | undefined;
  if (tier.slots?.length) {
    codes = [];
    for (const slot of tier.slots) {
      const picked = chosen.filter((c) => slot.from.includes(c));
      if (picked.length && picked.length !== slot.choose) {
        throw AppError.badRequest('PAPERS_NOT_VALID', `Choose ${slot.choose} of ${slot.from.join(', ')}.`);
      }
      codes.push(...(picked.length ? picked : slot.from.slice(0, slot.choose)));
    }
    route = tier.routes.find((r) => sameSet(r.components, codes));
  } else if (tier.routes.length) {
    route = chosen.length ? tier.routes.find((r) => sameSet(r.components, chosen)) : tier.routes[0];
    if (!route) throw AppError.badRequest('PAPERS_NOT_VALID', 'Those papers are not a way of sitting this course.');
    codes = route.components;
  } else {
    codes = tier.components.map((p) => p.code);
  }
  const unknown = chosen.filter((c) => !byCode.has(c));
  if (unknown.length) throw AppError.badRequest('PAPERS_NOT_VALID', `${spec.code} has no paper ${unknown[0]}.`);

  const papers = codes.map((c) => byCode.get(c)).filter((p): p is Paper => Boolean(p));
  return {
    tier,
    option: option?.code ?? null,
    max: route?.max ?? option?.max ?? tier.max,
    boundaries: route?.boundaries ?? option?.boundaries ?? tier.boundaries,
    papers,
    estimate: tier.estimate || Boolean(route?.estimate),
  };
}

/** The same course, tier and option in the other June series we hold, newest first. */
export function history(board: Board, qualification: Qualification, code: string, selection: Selection) {
  return entries()
    .filter((e) => e.board === board && e.qualification === qualification)
    .sort((a, b) => b.year - a.year)
    .flatMap((e) => {
      const spec = fileFor(board, qualification, e.year)?.specs.find((s) => s.code === code);
      if (!spec) return [];
      for (const attempt of [selection, { tier: selection.tier, option: selection.option }]) {
        try {
          const found = resolve(spec, attempt);
          return [{ year: e.year, max: found.max, boundaries: found.boundaries }];
        } catch {
          // A paper or option that year did not have: try the course's default.
        }
      }
      return [];
    });
}

/** Test hook: forget what was read. */
export function resetBoundaryCache() {
  index = null;
  files.clear();
}
