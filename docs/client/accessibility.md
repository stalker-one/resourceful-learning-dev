# Accessibility

Sprint 1 a11y baseline (#26). Tool UIs from #17–#21 are still on open PRs; this page is the shared checklist and the token/Lighthouse contract.

## Automated

- Vitest + `axe-core` (`src/test/axe.ts`) fails a test on **serious** or **critical** violations. Covered today: token contrast, the kit primitives together (`ui/kit.a11y.test.tsx`: stepper, segmented choice, toggle, fields, tabs, modal), the learner app shell, the Tools & Games hub, Coming Soon and the admin Tools Hub.
- Lighthouse CI (`lighthouserc.cjs`) on Home `/`, Tools hub `/admin/tools-hub`, Worksheet Builder `/worksheets/new`, My Exam Planner `/exam-plan`. Thresholds: **Performance ≥ 85**, **Accessibility ≥ 95** (desktop preset). Run locally with `npm run lighthouse` in `client/`. The last two routes 404 until #17/#18 merge; LHCI still loads the SPA shell. In CI the `Lighthouse CI` job in `.github/workflows/ci.yml` runs the same config on every client change and is part of the `CI` aggregate (#174).

## Tokens

| Pair | Role | Floor |
|------|------|-------|
| ink `#0b1220` on milk `#fbfbf8` | body | 4.5:1 |
| white on primary `#2f6bb3` | buttons / UI | 4.5:1 |
| primary on milk | body links | 4.5:1 |
| ink on secondary / mint / lavender | large / UI | 3:1 |

Primary was darkened from `#3a7dcc` (~4.2:1 on white) to `#2f6bb3` in `src/ui/tokens.css` (`--color-primary`; `--color-primary-strong` is `#255a9c`) so white label text on `bg-primary` meets WCAG AA. `tokens.test.ts` reads the values from `tokens.css` and asserts the ratios.

## Keyboard

- Skip link (`Skip to content` → `#main`) in every frame: the app shell variants and the marketing frame (`core/shell/layouts.tsx`).
- Navbar dropdowns that are buttons toggle on click/Enter and close on Escape.
- Respect `prefers-reduced-motion` and keep `:focus-visible` rings on `--color-focus` (`styles/global.css`).
- Wizard / wheel / hangman keyboard behaviour is covered by each tool's own tests (`features/*/__tests__`).

## Viewport matrix (360 / 768 / 1024 / 1440)

Recorded in the #26 PR. Re-run after each restyle PR merges: Home, About, How it works, For parents, For schools, Pricing, legal, Login/Signup, Tools hub, Worksheet Builder, Today's Plan, Test Me, Roulette, Word Quest.

## GitHub Actions job

`lighthouse` in `.github/workflows/ci.yml` (after `client`, node 24 + npm 11.6.1 like the other jobs): `npm ci` → `npm run build` → Chrome from `browser-actions/setup-chrome` → `@lhci/cli autorun --config=lighthouserc.cjs`. Reports are uploaded as the `lighthouse-reports` artifact (14 days). It runs only when `client/**` changed and fails the `CI` aggregate when a threshold is missed.
