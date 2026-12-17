import { http, HttpResponse } from 'msw';
import { api } from '../../../mock/apiPath';
import type { BoardOption, Calculation, CalculateInput, GradeRow, Paper, Spec, SpecDetail } from '../types';

/** A slice of the real June 2026 AQA tables (server `data/grade-boundaries`). */
const BOARDS: BoardOption[] = [
  { key: 'aqa', name: 'AQA', qualifications: [{ key: 'gcse', name: 'GCSE', years: [2026, 2025] }] },
  { key: 'ocr', name: 'OCR', qualifications: [{ key: 'gcse', name: 'GCSE', years: [2026] }] },
];

const paper = (code: string, name: string, max: number, boundaries: Record<string, number>): Paper => ({ code, name, max, boundaries });

const MATHS: Spec = {
  code: '8300',
  title: 'Mathematics',
  scale: 'gcse',
  grades: ['9', '8', '7', '6', '5', '4', '3', '2', '1'],
  tiers: [
    {
      tier: 'F',
      max: 240,
      boundaries: { '5': 187, '4': 154, '3': 115, '2': 76, '1': 38 },
      components: [
        paper('8300/1F', 'Paper 1 Foundation', 80, { '5': 63, '4': 53, '3': 40, '2': 28, '1': 16 }),
        paper('8300/2F', 'Paper 2 Foundation', 80, { '5': 59, '4': 46, '3': 34, '2': 22, '1': 10 }),
        paper('8300/3F', 'Paper 3 Foundation', 80, { '5': 65, '4': 55, '3': 40, '2': 26, '1': 12 }),
      ],
      slots: [{ choose: 1, from: ['8300/1F'] }, { choose: 1, from: ['8300/2F'] }, { choose: 1, from: ['8300/3F'] }],
      routes: [],
      estimate: false,
    },
    {
      tier: 'H',
      max: 240,
      boundaries: { '9': 219, '8': 192, '7': 166, '6': 131, '5': 97, '4': 63, '3': 46 },
      components: [
        paper('8300/1H', 'Paper 1 Higher', 80, { '9': 73, '8': 64, '7': 56, '6': 44, '5': 33, '4': 22, '3': 16 }),
        paper('8300/2H', 'Paper 2 Higher', 80, { '9': 73, '8': 64, '7': 56, '6': 43, '5': 31, '4': 19, '3': 13 }),
        paper('8300/3H', 'Paper 3 Higher', 80, { '9': 73, '8': 63, '7': 54, '6': 43, '5': 32, '4': 22, '3': 17 }),
      ],
      slots: [{ choose: 1, from: ['8300/1H'] }, { choose: 1, from: ['8300/2H'] }, { choose: 1, from: ['8300/3H'] }],
      routes: [],
      estimate: false,
    },
  ],
};

const RS: Spec = {
  code: '8062',
  title: 'Religious Studies A',
  scale: 'gcse',
  grades: MATHS.grades,
  tiers: [
    {
      tier: null,
      max: 150,
      boundaries: { '9': 125, '4': 60 },
      components: [
        paper('8062/1', 'Beliefs', 50, { '9': 42, '4': 20 }),
        paper('8062/2A', 'Christianity', 50, { '9': 41, '4': 20 }),
        paper('8062/2B', 'Islam', 50, { '9': 42, '4': 20 }),
        paper('8062/2C', 'Judaism', 50, { '9': 42, '4': 20 }),
      ],
      slots: [
        { choose: 1, from: ['8062/1'] },
        { choose: 2, from: ['8062/2A', '8062/2B', '8062/2C'] },
      ],
      routes: [],
      estimate: false,
      options: [
        { code: 'AA', max: 150, boundaries: { '9': 125, '4': 60 } },
        { code: 'AB', max: 150, boundaries: { '9': 128, '4': 62 } },
      ],
    },
  ],
};

const SPECS = [MATHS, RS];
let calls: CalculateInput[] = [];

export function resetTargetGradeMocks(): void {
  calls = [];
}

/** What the page last asked the calculator. */
export const lastCalculation = () => calls[calls.length - 1];

const detail = (spec: Spec, year: number): SpecDetail => ({
  board: 'aqa',
  qualification: 'gcse',
  year,
  series: `June ${year}`,
  sources: ['https://www.aqa.org.uk/files/example.xlsx'],
  spec,
});

/** The server's sums in miniature: the total less what is scored, shared like the notional boundaries. */
function mockCalculate(input: CalculateInput): Calculation | null {
  const spec = SPECS.find((s) => s.code === input.code);
  const tier = spec?.tiers.find((t) => t.tier === input.tier);
  if (!spec || !tier) return null;
  const option = tier.options?.find((o) => o.code === input.option) ?? tier.options?.[0];
  const boundaries = option?.boundaries ?? tier.boundaries;
  const codes = input.papers?.length ? input.papers : tier.components.map((p) => p.code);
  const papers = tier.components.filter((p) => codes.includes(p.code));
  const scored = papers.reduce((n, p) => n + (input.marks[p.code] ?? 0), 0);
  const open = papers.filter((p) => input.marks[p.code] === undefined);
  const grades: GradeRow[] = spec.grades
    .filter((g) => g in boundaries)
    .map((grade) => {
      const remaining = Math.max(0, boundaries[grade] - scored);
      const capacity = open.reduce((n, p) => n + p.max, 0);
      const status = remaining === 0 ? 'secured' : remaining > capacity ? 'out-of-reach' : 'needed';
      const basis = open.reduce((n, p) => n + (p.boundaries[grade] ?? p.max), 0);
      return {
        grade,
        total: boundaries[grade],
        percent: Math.round((boundaries[grade] / tier.max) * 1000) / 10,
        status,
        remaining,
        papers: papers.map((p) => ({
          code: p.code,
          need: input.marks[p.code] !== undefined ? null : status === 'needed' ? Math.ceil((remaining * (p.boundaries[grade] ?? p.max)) / basis) : 0,
          notional: p.boundaries[grade] ?? null,
        })),
      };
    });
  return {
    selection: { tier: tier.tier, option: option?.code ?? null, papers, boundaries },
    max: tier.max,
    estimate: false,
    grades,
    entered: { papers: papers.length - open.length, total: scored, grade: open.length ? null : (grades.find((g) => scored >= g.total)?.grade ?? 'U'), pace: null },
    history: [
      { year: 2026, max: tier.max, boundaries },
      { year: 2025, max: tier.max, boundaries: Object.fromEntries(Object.entries(boundaries).map(([g, n]) => [g, n + 4])) },
    ],
  };
}

export const targetGradeHandlers = [
  http.get(api('/api/target-grade/options'), () => HttpResponse.json({ boards: BOARDS })),
  http.get(api('/api/target-grade/specs'), ({ request }) => {
    const url = new URL(request.url);
    const q = (url.searchParams.get('q') ?? '').toLowerCase();
    const found = url.searchParams.get('board') === 'aqa' ? SPECS.filter((s) => !q || s.code.toLowerCase().startsWith(q) || s.title.toLowerCase().includes(q.replace(/s$/, ''))) : [];
    return HttpResponse.json({
      year: Number(url.searchParams.get('year')),
      specs: found.map((s) => ({ code: s.code, title: s.title, tiers: [...new Set(s.tiers.map((t) => t.tier))], options: s.tiers[0].options?.length ?? 0 })),
    });
  }),
  http.get(api('/api/target-grade/specs/:board/:qualification/:year/:code'), ({ params }) => {
    const spec = SPECS.find((s) => s.code === params.code);
    if (!spec) return HttpResponse.json({ code: 'COURSE_NOT_FOUND', message: 'No such course.' }, { status: 404 });
    return HttpResponse.json(detail(spec, Number(params.year)));
  }),
  http.post(api('/api/target-grade/calculate'), async ({ request }) => {
    const input = (await request.json()) as CalculateInput;
    calls.push(input);
    const body = mockCalculate(input);
    return body ? HttpResponse.json(body) : HttpResponse.json({ code: 'COURSE_NOT_FOUND', message: 'No such course.' }, { status: 404 });
  }),
];
