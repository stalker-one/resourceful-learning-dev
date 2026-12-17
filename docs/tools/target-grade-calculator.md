# Grade Target calculator

*What marks do I need to reach my target grade?* Feature key: `grade-calculator`. Page: `/target-grade`. Rebuilt in #1205 as a calculator from the boards' own grade boundaries; it replaces the topic planner of #1171. Restyled in #1212 as two steps with a blue theme. The Tools & Games card is from #1168.

## What it is

A calculator, not a planner, in two steps under a light header (title, three ticks, and links to *How it works*, *Grade boundaries* and *FAQs* lower on the page).

**Step 1: Choose your course.**

1. **Qualification** cards: GCSE, A level, AS level. IGCSE shows as *Coming soon*.
2. **Exam board** cards with each board's wordmark: AQA, Pearson Edexcel, OCR. Eduqas shows as *Coming soon*. A card is enabled only when `/options` has boundaries for it, so a board or qualification without checked data can't be picked.
3. **Subject**: popular subject tiles for the qualification (one course opens at once), or a search by code on the exam timetable (`8300`, `J560`, `1MA1`) or by name.
4. **Tier**: Foundation or Higher where the course is tiered, with the grades each awards. Foundation awards 5 to 1; Higher awards 9 to 4, with a 3 allowed.

A *Your course* bar sums it up (`GCSE Mathematics · AQA · Higher`, specification `8300H`) and opens step 2.

**Step 2: Calculate your grade.** A top bar with *Change course*, the course, and the June series of the boundaries (the latest by default; past ones stay for comparison). Then three modes:

- **Preparing for exams**: the target's total and the marks to aim for on each paper.
- **Sat some papers** (the default): each paper is *Upcoming* or *Sat*. Only a sat paper takes a mark; an upcoming paper is never counted as zero.
- **Finished exams**: every paper takes a mark, and the card gives the grade they earn.

The course may also ask for an **entry option** (AQA History, 153 options; AQA Religious Studies A, 24) and **paper choices** (Religious Studies' two religions out of seven, OCR Further Maths options, History's period studies). Then the learner picks a **target grade**.

The page shows, from that June's boundaries:

- **Your Grade Target** (blue card): the total for the grade out of the maximum and as a percentage, or the marks still needed (on the one paper left, or across the papers left). It shows *secured* once the marks reach it, or *out of reach* when full marks on the papers left cannot (with the best grade that still can). With every mark in, it shows the grade those marks earn. A bar shows marks entered, marks needed and the target total.
- **What if?**: a slider for each paper still to sit, starting at the marks it needs. Moving one gives the overall grade and total.
- **Historical boundary comparison**: each grade's total in each June series, with the target highlighted. *View full grade boundaries* opens every grade's total, percentage, marks on each paper and status.
- Links to Past Papers, Skill Quest and My Exam Plan, and a note that these are **estimates, not guaranteed grades**, with the board's source files.

Nothing is saved. Marks typed in stay on the page. Free for every signed-in account (#1223).

## How the marks are worked out

The boards grade on the **total**: a learner's marks on every paper are added up (weighted where a paper is, see below) and compared with the **subject** boundaries. A paper's own boundaries are *notional*: they show what a learner at that grade typically scored on that paper, and they do not have to add up to the subject boundary (AQA notes they can be a mark short). So the calculator never says a learner must reach a grade on each paper.

`server/src/modules/target-grade/calculate.ts`:

```
needed     = subject boundary for the grade − marks already scored
per paper  = needed, shared over the papers not yet sat in proportion to their notional
             boundaries for that grade (or their maximum where a board publishes none),
             rounded up, and never more than a paper's maximum (the rest goes to the others)
secured    = the marks scored already reach the boundary
out of reach = full marks on the papers left still fall short
```

With no marks entered, the shares are the notional boundaries themselves (AQA Maths Higher, grade 9: 73 + 73 + 73 = 219). With every paper entered, the page gives the grade those marks earn. With some, it also gives the grade the same rate on every paper would earn.

**Weighted papers.** AQA publishes a *scaled* maximum for papers it weights (Religious Studies A's component 2 is marked out of 99 and counts as 102). A raw mark counts as `mark × scaledMax / max`. Where a board weights papers without publishing how (several Pearson languages, art, PE), the papers do not add up to the subject maximum: every paper is scaled to fit, and the page says the per-paper marks are an estimate. The subject total is always the board's.

**Per-combination boundaries.** OCR sets some courses' boundaries for each combination of optional papers (Further Mathematics A, H245). The combination picked selects its row.

## Where the boundaries come from

`scripts/grade-boundaries/import_boundaries.py` reads the boards' published June files, listed in `scripts/grade-boundaries/sources.json`:

| Board | Files | Read as |
|-------|-------|---------|
| AQA | One XLSX per qualification: subject, Double Award and component sheets | Spreadsheet. A component on two rows is raw then scaled. A subject code with a suffix (`8145AA`) is an entry option. |
| OCR | One PDF for GCSE, one for AS and A level | Text in layout mode. `Overall` rows give the subject boundaries; their labels name the papers in each combination (`Y100 + (Y101 to Y112, except Y102) + ...`). |
| Pearson Edexcel | Two PDFs per qualification: subject, and notional component | Text. Each subject row is followed by the papers it is made of (`Paper(s) 1F 2F 3F`). |

It writes `server/data/grade-boundaries/{board}-{qualification}-{year}.json` and `index.json`, and prints a count per file and anything it could not read cleanly. Run it each September, when the June tables are out:

```powershell
python scripts/grade-boundaries/import_boundaries.py --download
```

Add the new year's URLs to `sources.json` first (`--download` fetches them into `scripts/grade-boundaries/.sources/`, which is not committed). It needs `openpyxl`, `pypdf` and `cryptography` (Pearson's PDFs are encrypted).

Each course, per tier:

```json
{
  "tier": "H", "max": 240,
  "boundaries": { "9": 219, "8": 192, "7": 166 },
  "components": [{ "code": "8300/1H", "name": "Mathematics Paper 1 Tier H", "max": 80, "boundaries": { "9": 73 } }],
  "slots": [{ "choose": 1, "from": ["8300/1H"] }],
  "routes": [],
  "estimate": false
}
```

`slots` say how the papers can be sat (from each, `choose` of `from`). `routes` list whole combinations, kept only where they carry their own boundaries or there are no slots. `options` (AQA) are entry options sharing the papers, each with its own `max` and `boundaries`.

The boundaries are not curriculum, so they are not in the Resource Hub: they are the exam boards' own tables, read from the boards' files and shipped with the server (the production image copies `server/data`).

## Who it is for

Anyone signed in, on any plan or none: it is free (#1223). A visitor is asked to log in. The flag has no `plans` entry, is on by default, and is a shipped flag (`SHIPPED_PAGE_FLAGS` in `server/src/core/features/index.ts`), so a production `FEATURES_ENABLED` allowlist that does not name it still leaves it on. No `.env` change is needed on either site.

## API

All need sign-in and the feature. `server/src/modules/target-grade`.

| Route | Body or query → response |
|-------|--------------------------|
| `GET /api/target-grade/options` | → `{ boards: [{ key, name, qualifications: [{ key, name, years }] }] }` |
| `GET /api/target-grade/specs?board=&qualification=&year=&q=` | → `{ year, specs: [{ code, title, tiers, options }] }`; `year` defaults to the latest, `q` matches a code or the words of a title |
| `GET /api/target-grade/specs/:board/:qualification/:year/:code` | → `{ board, qualification, year, series, sources, spec: { code, title, scale, grades, tiers } }`; `COURSE_NOT_FOUND` 404 |
| `POST /api/target-grade/calculate` | `{ board, qualification, year, code, tier: 'F' \| 'H' \| null, option?, papers?, marks: { [paperCode]: number } }` → `{ selection, max, estimate, grades: [{ grade, total, percent, status, remaining, papers: [{ code, need, notional }] }], entered: { papers, total, grade, pace }, history: [{ year, max, boundaries }] }`. `TIER_NOT_OFFERED`, `OPTION_NOT_OFFERED`, `PAPERS_NOT_VALID`, `MARK_TOO_HIGH` are 400s. |

Missing `option` or `papers` take the first the course offers.

## Files

| Where | What |
|-------|------|
| `scripts/grade-boundaries/` | `sources.json`, `import_boundaries.py` |
| `server/data/grade-boundaries/` | The imported tables |
| `server/src/modules/target-grade/` | `boundaries.ts` (load, search, pick the tier, option and papers), `calculate.ts`, `schemas.ts`, `index.ts`, tests |
| `client/src/features/target-grade/` | `pages/TargetGradePage.tsx` (header, stepper, how it works, FAQs), `components/CoursePicker.tsx` (step 1), `Calculator.tsx` (step 2), `Results.tsx` (target card, what if, history), `choices.ts` (cards and popular subjects), `labels.ts`, `api.ts`, mocks and tests |

The #1171 planner's Mongo collection (`targetgradeplans`) is no longer read. Sessions it put on learners' Revision Planners stay there.
