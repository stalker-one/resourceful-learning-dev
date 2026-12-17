/** The shapes `/api/target-grade` returns (server `modules/target-grade`, #1205). */

export type Board = 'aqa' | 'edexcel' | 'ocr';
export type Qualification = 'gcse' | 'a-level' | 'as';
export type TierCode = 'F' | 'H' | null;
export type Boundaries = Record<string, number>;

export interface BoardOption {
  key: Board;
  name: string;
  qualifications: { key: Qualification; name: string; years: number[] }[];
}

export interface SpecSummary {
  code: string;
  title: string;
  tiers: TierCode[];
  options: number;
}

export interface Paper {
  code: string;
  name: string;
  max: number;
  scaledMax?: number;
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
}

export interface EntryOption {
  code: string;
  max: number;
  boundaries: Boundaries;
}

export interface Tier {
  tier: TierCode;
  max: number;
  boundaries: Boundaries;
  components: Paper[];
  slots: Slot[] | null;
  routes: Route[];
  estimate: boolean;
  option?: string;
  options?: EntryOption[];
}

export interface Spec {
  code: string;
  title: string;
  scale: 'gcse' | 'double' | 'a-level' | 'as';
  grades: string[];
  tiers: Tier[];
}

export interface SpecDetail {
  board: Board;
  qualification: Qualification;
  year: number;
  series: string;
  sources: string[];
  spec: Spec;
}

export type GradeStatus = 'needed' | 'secured' | 'out-of-reach';

export interface GradeRow {
  grade: string;
  total: number;
  percent: number;
  status: GradeStatus;
  remaining: number;
  papers: { code: string; need: number | null; notional: number | null }[];
}

export interface Calculation {
  selection: { tier: TierCode; option: string | null; papers: Paper[]; boundaries: Boundaries };
  max: number;
  estimate: boolean;
  grades: GradeRow[];
  entered: { papers: number; total: number; grade: string | null; pace: string | null };
  history: { year: number; max: number; boundaries: Boundaries }[];
}

export interface CalculateInput {
  board: Board;
  qualification: Qualification;
  year: number;
  code: string;
  tier: TierCode;
  option?: string;
  papers?: string[];
  marks: Record<string, number>;
}
