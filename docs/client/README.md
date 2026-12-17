# Client guide (`client/`)

React 18 + TypeScript on Vite, styled with Tailwind + CSS Modules. This page describes the **target** structure introduced in Sprint 1; legacy pages under `src/Pages/` keep working until each is migrated by its own issue.

## Toolchain (Sprint 0)

- `strict: true`, `allowJs: true`, `jsx: react-jsx`. New files are `.ts`/`.tsx`; legacy `.js`/`.jsx` stays until its own issue.
- Path alias `@/` → `client/src/`. Shared API types: `@contracts/*` → `client/src/contracts/*`, which re-exports `server/src/types` (see Shared contracts below).
- `npm run dev` → Vite; `npm run build` → `tsc --noEmit` then Vite; `npm test` → Vitest.
- Feature flags from `GET /api/features` (once at boot). `client/src/features/registry.ts` builds routes and nav from `registerFeature({ key, routes, navItems, roles })`. `navItems.area` is `public` (learner navbar) or `admin` (admin sidebar). Disabled keys keep the path as the Coming soon page and drop the nav item. `tools-hub` serves the learner Tools & Games page at `/tools` and the Sprint 0 admin demo at `/admin/tools-hub`. The hub (#189, #350, `docs/design/2026-09-24-client/tools-hub.jpg`) opens with a pictured `ToolBanner` (`/images/tools/main-tool-banner.png`, `clearCopy`, #589) and four benefit pills, then a search box and the All / Create / Plan / Revise / Games filters. Tools sit once each under Create, Revise & Test, Plan and Play — four across, same-size illustrated cards, Coming soon on anything still locked. `features/tools-hub/catalogue.ts` holds what each card says — blurb, subject and level tags, the words on the button and its artwork (photographs in `/images/tools/`, SVG placeholders in `/art/tools/` until a photo lands, #201 / #580); the flags decide the rest, so a disabled tool is a Coming soon card with a lock and no link at all. A tool that is switched **on** but outside the viewer's plan is the third state (#563): it keeps its colour, says "Included in Full Access" behind a lock mark and links to `/pricing?plan=…` rather than into a 402. `useViewerPlan()` (in `core/features`) supplies the plan, and the Worksheet Builder shows the free worksheets left this month in place of a lock. Daily Quiz and What Should I Revise stay off the hub until they ship (#582). The Play cards are MegaMind (maths, single player) and BuzzOff (multiplayer spelling bee), which took the places of Beat the Monster and Quiz Battle (#1210), then Suspect! and Word Shift, all Coming soon.

**Every tool page looks the same at the top (#1194).** `ui/ToolBanner` draws one 4:1 strip from a tablet up (the picture fills it, kept to the right), the same width on every tool, and `ui/ToolBanner/ToolBenefits` draws the row of reasons under it as coloured tiles. A tool page's frame is `max-width: var(--size-page-max)` with `--space-page` gutters and `--space-5` under the header; Flashcards, Test Me and Revision Roulette run their page edge to edge for their scenes and cap what sits on it to the same column. Below 48rem the banner stacks.

## Shared contracts

Request/response types for new APIs live in **`server/src/types`**, not in the client. Import them with `@contracts/…`. The client maps that alias to `src/contracts`, which re-exports the server types, so `tsconfig` `paths` stay inside this package without a deprecated `baseUrl`. Do not add a `packages/contracts` workspace unless a later issue needs to share the same types with more than these two packages. Engine JSON still follows the tool spec; Pydantic models stay in `engine/`.


## Structure (target)

```
client/src/
  main.tsx, App.tsx          bootstrap; router built from features/registry. `AppLoadingScreen` is the branded loader: Skill Quest year art, rocket bar and rotating copy. `variant="page"` fills the viewport while the session cookie resolves; `variant="section"` (also `RouteLoadingFallback`) is used for lazy routes and in-page fetches so those spots do not fall back to a bare "Loading…". It unmounts as soon as that work finishes — no minimum display time.
  core/                      cross-cutting, feature-agnostic
    api/                     fetch client (cookies, refresh, SSE helper, typed errors)
    session/                 SessionProvider + useSession, role landing, ?next= helpers, RequireAuth guard
    shell/                   LearnerShell, AdminShell, route layouts (Marketing / Product / Focused), nav builders
    features/                flags from GET /api/features
    config/                  runtime config (VITE_* only)
    utils/                   dates, formatting, ids
  ui/                        design system — tokens, primitives, layout, icons (no feature logic)
    tokens.css               CSS variables (colours, radii, shadows, type scale, motion)
    CurriculumPicker/        shared curriculum cascade (Key stage → Topic, exam board, weak areas)
    CurriculumCards/         the subject / unit / topic boxes every tool chooses from
    Button/ Card/ Stepper/ SegmentedChoice/ Toggle/ Select/ Input/ Badge/ ProgressBar/ Modal/ Toast/ Skeleton/ EmptyState/ Tabs/ Tooltip/
    layout/                  Container, PageHeader, SplitLayout, Grid; AppShell/ (top · sidebar · focused + header widgets)
  features/                  one folder per product feature (see feature-module-standard.md)
    registry.ts              collects features, filters by flags, exposes routes + nav
    worksheet-builder/ exam-plan/ test-me/ revision-roulette/ word-quest/ daily-challenge/ …
    lesson-studio/           the teacher studio: own shell (shell/), pages/, components/, api.ts, types.ts, mock/, __tests__/
    skill-quest/ packs/ past-papers/ profile/ leaderboard/ admin/ marketing/ auth/   (legacy areas migrate here over time)
  styles/                    global.css (tailwind layers + tokens import), fonts
  test/                      Vitest setup, MSW server, render helpers
```

## Styling system

Tokens live in `client/src/ui/tokens.css` as CSS variables on `:root`. `client/src/styles/global.css` imports that file (then the self-hosted fonts, then Tailwind layers). `client/tailwind.config.ts` reads the same variables in `theme.extend`, so utilities resolve to tokens rather than raw hex.

The mockup language: deep ink text (`#0b1220`), primary blue → violet gradient for titles and CTAs, soft blue surfaces (`bg-surface-50` / `bg-surface-100`), white glass cards, `rounded-md` 12px / `rounded-lg` 16px / `rounded-xl` 24px, Poppins for UI, Caveat for handwritten accents ("Small steps lead to big futures").

Google Analytics (`G-WNW1QTGJK4`, `VITE_GA_MEASUREMENT_ID`) loads once through `core/consent` after the cookie banner is accepted (#471, #591, #845) — never from `index.html`, and never a second tag on feature pages. Until Accept, no `gtag` script runs (Reject leaves the site fully usable). After Accept, `AnalyticsRouteTracker` (mounted under `BrowserRouter`) sends a `page_view` for every React Router location — marketing, learner, admin and focused shells — including search and hash, so SPA hops are counted. A small gap versus ad-click totals (about 5–10%) is expected because only consenting visits are measured. Footer **Cookie choices** clears the stored answer and asks again. Public marketing pages (About, How it works, For parents, For schools, Pricing, Privacy, Terms) use the existing Tailwind tokens (`primary`, `ink`) and `Pages/marketing.module.css` for static animation delays, the grid texture, and the Caveat tagline. The homepage hero keeps the film as a full-bleed desktop background under a soft left wash (#391); mobile keeps a small top-right portrait so the headline stays readable (#348). The About Us hero uses `/about-us-banner.png` as a full-bleed cover (no floating icon ornaments) with a light wash for the headline (#467). **Navbar and Footer stay on the current landing layout.**

**Tailwind for layout and spacing**; **CSS Modules** (`Component.module.css`) for component-specific styling, states and animations. **No inline `style={{}}`** except genuinely dynamic values (progress widths, wheel rotation). New UI uses token utilities — do not add hex colours in components.

Dark mode is token-driven (`[data-theme="dark"]` overrides). v1 ships the light theme; the dark block is a scaffold so later work can flip `data-theme` without renaming variables. Motion durations collapse to `0ms` under `prefers-reduced-motion`.

Browse every token and its computed value at **`/admin/ui/tokens`** (admin login required; listed in the admin sidebar as Design Tokens). The old `/dev/ui/tokens` path redirects there. Learners never see this page.

### Token → Tailwind examples

| Token | Tailwind | Use |
| --- | --- | --- |
| `--color-ink` / `--color-primary` | `text-ink` `bg-primary` | Body copy and solid fills |
| `--color-violet` | `text-brand-violet` | Brand violet (keeps Tailwind’s `violet-*` scale for legacy pages) |
| `--color-blue-50` / `--color-blue-100` | `bg-surface-50` `bg-surface-100` | Soft blue surfaces |
| `--gradient-brand` | `bg-brand-gradient` or `.text-gradient` | Hero titles ("Create a **Worksheet**") and primary CTAs |
| `--shadow-card` / `--shadow-glow` | `shadow-card` `shadow-glow` | Glass cards and primary buttons |
| `--radius-md/lg/xl` | `rounded-md` `rounded-lg` `rounded-xl` | 12 / 16 / 24px |
| `--font-sans` / `--font-accent` | `font-sans` `font-accent` | Poppins / Caveat |
| `--text-display` (48/40/32) | `text-display` `text-display-md` `text-display-sm` | Headings |
| `--text-body` (16/14) / `--text-caption` (12) | `text-body` `text-body-sm` `text-caption` | Body and captions |
| `--duration-base` / `--ease-standard` | `duration-base` `ease-standard` | Motion |

```tsx
<h1 className="text-display">
  Create a <span className="text-gradient">Worksheet</span>
</h1>
<p className="font-accent text-2xl text-brand-violet">Small steps lead to big futures</p>
<button type="button" className="rounded-md bg-brand-gradient px-6 py-3 text-on-primary shadow-glow">
  Generate
</button>
```

Fonts are self-hosted via `@fontsource/poppins` (400/500/600/700) and `@fontsource/caveat` (600/700) in `styles/fonts.css`, each with `font-display: swap`. Do not add the old 18-weight Google Fonts import.

`.btn-primary`, `.btn-secondary`, and `.card` in `styles/global.css` now use primary / glow / surface tokens (the previous orange utilities are gone). Legacy pages that still use Tailwind’s built-in `orange-*` scale or raw hex are restyled by later Sprint 1 issues — do not add more.

## UI kit (`client/src/ui`, #12)

Import primitives from `@/ui` (barrel in `src/ui/index.ts`); never copy a primitive into a feature folder. Each component is TS + a CSS Module on tokens + an RTL test (`npm run test:coverage` enforces ≥ 70 % statements on `src/ui`).

| Group | Components |
| --- | --- |
| Actions | `Button` (primary gradient / secondary / ghost / danger · sm md lg · loading · block · icons), `ButtonLink` (router link styled as a button), `IconButton` (icon-only, label required) |
| Surfaces | `Card` (default / glass / elevated / flat, `interactive`), `CardHeader`, `CardFooter` |
| Status | `Badge` (tones, dot, outline), `StatusBadge` (`needs_attention · due_for_review · keep_it_fresh · coming_soon · new`), `ProgressBar` (determinate / indeterminate, tones) |
| Wizards & choices | `Stepper` (numbered steps, completed steps clickable), `SegmentedChoice` (single-select tiles, radiogroup keyboard model), `Toggle` (switch), `Tabs` (pill / underline) |
| Fields | `Input`, `Textarea` (counter with `maxLength`), `Select`, `Checkbox`, `RadioGroup` — all on the shared `Field` chrome (label, hint, error, `aria-describedby`/`aria-invalid`) |
| Overlays | `Tooltip` (hover/focus, Escape), `Modal` (portal, focus trap, Escape/backdrop, scroll lock, focus restore; `variant="drawer"`; prefers a field for initial focus and does not re-focus when `onClose` identity changes — #465), `ToastProvider` + `useToast()` (`success` / `error` / `toast({ action })`; `role=status`, errors `role=alert`) |
| Feedback | `Skeleton`, `SkeletonText`, `SkeletonCard`, `SkeletonList`, `SkeletonGroup` (one polite live region per loading area), `EmptyState` (`tone="error"` renders an alert) |
| Content | `Avatar` (image → initials fallback), `Stat` (big number + unit + label + accent hint), `ReassuranceCard` (wizard right rail) |
| Layout | `Container` (narrow / default / wide), `PageHeader` (eyebrow + title + gradient accent + subtitle + actions), `SplitLayout` (main + rail, sticky rail on desktop), `Grid` (auto-fill by min width) |

Rules baked in: every control is keyboard operable with a visible focus ring from tokens; motion respects `prefers-reduced-motion`; the only inline styles are dynamic values (progress width, skeleton size, grid min). `ToastProvider` is mounted once in `main.tsx`.

Browse everything at **`/admin/ui`** (admin login; sidebar → UI Gallery; `/dev/ui` redirects there). Tokens remain at `/admin/ui/tokens`.

Tests run in jsdom; `canvas` is pinned to an empty stub via `package.json` `overrides` (`stubs/canvas`) because the native binding crashes vitest on Windows and nothing in the suite needs it — do not remove the override. The lock file must be written by **npm 11.6.x** (Node 24): newer npm releases reject the `file:` override entries in `npm ci`, so the Dockerfiles and CI pin that npm (`NPM_VERSION` in `client/Dockerfile`).

## App shell and navigation (#13)

`ui/layout/AppShell` is the frame; `core/shell` wires it to the app. Three variants, each used by at least one route group in `App.tsx`:

| Variant | Used by | What it renders |
|---------|---------|-----------------|
| `top` | `LearnerShell` → product routes for signed-in learners | fixed header: brand, horizontal nav, widgets; drawer nav below 1024px |
| `sidebar` | `AdminShell` → every `/admin/*` route except login | fixed dark left rail (brand, nav, rail footer) + fixed header over the content column; desktop rail collapses to icons (`localStorage` `adminShellRailCollapsed`); below 1024px the rail becomes the drawer |
| `focused` | `FocusedLayout` → `/quiz/:id` | brand · title · exit control, no nav — for runners |

Every variant renders a "Skip to content" link, a `banner` header, a `navigation` landmark (named `Primary` / `Admin`) and `<main id="main" tabindex="-1">`. The `top` and `focused` headers are fixed and publish their height as `--site-nav-height`, the same contract as the marketing `Navbar`, so legacy pages keep their `pt-24`/`pt-[var(--site-nav-height)]` offsets untouched.

**Nav from the registry.** `buildNavEntries()` (in `features/registry`) keeps disabled features with `enabled: false`; `core/shell/appNav` turns them into `ShellNavItem`s — Home · Skills Quest · Resources · Past Papers, then every public feature item, badged **Coming soon** while its flag is off (the link still resolves to the Coming soon page). Only the Tools & Games hub is a primary item; every other tool entry is `secondary` — listed in the drawer and rail, hidden from the horizontal bar so it never overflows as tools land. Admin nav mirrors the old sidebar order plus `area: 'admin'` registry items. Active state is computed by `isShellItemActive` (exact for `/`, prefix otherwise, or a custom `isActive` for `?tab=` dashboards) and exposed as `aria-current="page"`.

**Header widgets** (`ui/layout/AppShell/widgets`, all prop-driven): `SearchBar` (role=search; the shell sends the term to `/packs?q=` until the Sprint 2 search API), `NotificationsButton` (bell + unread badge + popover; stub until server notifications), `StreakPill` / `XpPill` (read as "Day streak: 7" / "1,240 XP"), `UserMenu` (avatar trigger, `role="menu"`, arrow/Home/End/Escape keys, outside click; the popover stays on-screen so a hovered row cannot grow a Windows scrollbar (#578); parents see a disabled "Switch child").

**Resources landing** (`/packs`, `features/resources-hub`): illustrated hub — `pakage-panda.png` as the hero background, “Explore Learning Resources”, search, Popular / Practice / Homework / Revision / Subject / Year group chips, then six key-stage cards (A Level Coming soon; EYFS and KS1–GCSE open resources). Card art is a consistent set of 3D stills in `/images/resources-hub/` (#515). A live card still opens Skill Quest for that stage. The header search `?q=` is read into the same search box.

**Adaptive layouts** (`core/shell/layouts`):

- `MarketingLayout` — `/`, about, how-it-works, for-parents, for-schools, pricing, privacy, terms, coming-soon, subscription/success: public `Navbar` + `Footer` for everyone.
  - `/how-it-works` (`Pages/HowItWorks.tsx` + `Pages/how-it-works/`) lets a visitor try Skills Quest without signing up:
    - pick a stage and a year, then take a free lesson: Overview, an explainer, slides, practice with retries, a quick quiz, then Quest Complete;
    - `?lesson=<id>` opens a lesson, so Back leaves it;
    - the 14 sample lessons (Reception to Year 13, subjects rotated) are marketing samples in `demoLessons.ts`, not curriculum;
    - the page pads itself below the fixed navbar.
- `ProductLayout` — packs, subject, skill-quest, past-papers, leaderboard, feature routes: the marketing frame while logged out (nothing changes for visitors), `LearnerShell` once `SessionProvider` reports `authenticated`. `/past-papers` is paid — the page is inside `RequireSubscription` and its API needs a plan (#564, #588) — and a learner there can mark a paper complete and optionally save a score (#592). `/past-papers` shows `past-paper-new-bnr.png` as a cover behind the title (#368); the band grows with subject pills so the heading never slides under the sticky navbar (#409). The Add to Planner schedule step offers labelled durations (15–120 min + custom; 60 min suggested for papers).
- `FocusedLayout` — runners; falls back to the marketing frame when logged out. Reads `location.state.title` / `returnTo` for the header. Registry routes opt in with `layout: 'focused'` + `focus: { title, exitTo, exitLabel? }` (Test Me runner and results do this) and are mounted under their own `FocusedLayout` by `App.tsx`.
- **Standalone** — a feature that draws its whole app frame itself registers its route with `layout: 'standalone'` and a splat path (`/lesson-studio/*`). `App.tsx` mounts it inside `RequireAuth` only, with no site shell, and the feature nests its own `<Routes>`; plan gating still applies through `buildRoutes`. LessonStudio is the one user ([spec](../tools/lesson-studio.md)).
- `AdminShell` — checks `adminMe()` once and renders `<Outlet/>`; the per-page `AdminSidebar.jsx` is gone, admin pages render only their `<main>`.

**Session and redirects** (`core/session`): `SessionProvider` (in `main.tsx`) calls `/api/auth/me` once (cache skipped) and listens to the legacy `profile:name` / `profile:avatar` events. `RequireAuth` wraps `/profile`, `/leaderboard` and `/settings` and bounces anonymous visitors to `/login?next=<path+search>`. `RequireRole` keeps `/profile` on students. The account menu Settings item opens `/settings` (#576): a role-aware hub (student vs parent vs teacher vs school) with Account, Notifications and Preferences sub-pages; other cards link to profile, parent hub, leaderboard or pricing. `resolveNext(search, role)` honours only same-origin `?next=` paths, otherwise `landingFor(role)`: student Skill Quest for their year, parent `/parent`, teacher `/teacher`, school_admin `/school`, admin `/admin/dashboard`. Opening a child from the parent hub also lands on that child's year board, with **Back to parent account** in the account menu until they return to `/parent`. `/parent` is the Parent Hub (`features/parent-hub`); `/teacher` is the Teacher Hub (`features/teacher-hub`) with lesson resources and linked students; `/school` is the School Hub (licences, teachers, classes, reports, subscription, settings). Parents, teachers and school admins are redirected away from `/profile` and `/rewards`. They may open `/leaderboard` as a read-only authorised view (#544); only students compete. Streak and XP pills stay on student sessions only.

New pages under the `top` shell start their content with `padding-top: var(--site-nav-height)` (or a `Container` with that padding); pages under `sidebar` need no offset (the column already pads for the header). Do not import `components/Navbar.jsx` into product pages — pick the layout in `App.tsx` instead.

### One bar, with the tools under one entry (#226)

The signed-in bar is `Home · Skills Quest · Resources · Past Papers · Tools & Games`, then search,
streak, XP, notifications and the account menu. **Tools & Games is a dropdown**, not a row of tool
links: `buildLearnerNav` puts every public registry entry inside it, with "View all tools" first,
so a tool that ships appears there and one whose flag is off stays listed with its "Coming soon"
badge. A `ShellNavItem` opts into this by carrying `children`; `ShellNav` renders those as a menu
in the bar (button with `aria-expanded`, Escape closes it and returns focus, a click outside or a
navigation closes it) and as an indented list in the drawer, where a menu would only get in the way.

The account menu adds **Admin console** only for `platform_admin`. School admins open **School
dashboard**; teachers open **Teacher home**; parents open **Your children**. None of those roles
see Profile, Rewards or Leaderboard.

The marketing `Navbar` builds its own Tools & Games dropdown from the same registry hook, so the
signed-out bar lists exactly what has shipped without a second list to keep in step.

The marketing bar collapses to a hamburger below 1024px (#334). On laptop widths the long
“For Parents, Teachers & Schools” label shortens to “Parents & Schools”, search stays in a
shrinking field from 1280px, and the account name / “days” / “XP” words wait until 1536px
so the row does not overflow. Search is also in the drawer for signed-in learners.

## Admin CMS (#25)

Admin screens live in `client/src/features/admin/pages` (users, resources, flashcards, content, packs, quizzes, past papers, promos, API keys, reports, settings, plus Sprint 2 placeholders for schools, feature flags and engine status). They render inside the #13 sidebar shell — `core/shell/AdminShell` supplies the rail, top bar and admin gate; each page wraps its body in `ui/layout/AdminPage` (gradient header band with title, description, actions) and never renders its own navigation or `<main>`. The rail entries come from `buildAdminNav` in `core/shell/appNav.tsx`.

Kit pieces added for the CMS: `ui/DataTable` (sortable columns, empty state) and `ui/FormField` (the kit's `Field` chrome around bare `TextInput` / `SelectField` / `TextAreaField` controls; new code should prefer `Input` / `Select` / `Textarea`). Dashboard leftover tabs (`?tab=Users|Resources|Flashcards|…`) redirect to their own routes. **Users & roles** is the existing user CRUD at `/admin/users`.

**Users & roles: export and page size** (#1136): **Rows per page** offers 15, 50, 100, 150 and 200. **Export CSV** downloads `GET /api/admin/users/export.csv?q=&role=` (server module `admin-users`, admin cookie), which uses the same search and role filter as the table. The file has every user field except password and token hashes, plus the parent email for child accounts. Cells starting `=`, `+`, `-` or `@` are prefixed so spreadsheets do not run them as formulas.

## Data and state

- Server state via `@tanstack/react-query` (queries, mutations, SSE-driven invalidation). No global store for server data.
- Auth state in `core/auth` (session from `/api/auth/me`, silent refresh on 401).
- Feature flags fetched once at boot; features register routes only when enabled.
- Learner state (streaks, plans, progress) is server-side after Sprint 2; `utils/profile.js` (localStorage) is deprecated and removed when its consumers migrate.

## Curriculum picker

`ui/CurriculumPicker` is the shared first step for Worksheet Builder, Test Me and Revision Roulette. Import it from `@/ui/CurriculumPicker` — do not copy the cascade into a feature folder.

Key stages are listed as KS1, KS2, KS3, GCSE and A Level (#939). `createFetchLoader` renames the hub's `KS4` and `KS5` for display only, and the ids sent to the server stay `KS4` and `KS5`.

```tsx
import { CurriculumPicker, CurriculumSummary, useCurriculumSelection } from '@/ui/CurriculumPicker';

const { draft, setDraft } = useCurriculumSelection({ persistKey: 'worksheet-builder' });
<CurriculumPicker
  value={draft.value}
  labels={draft.labels}
  onChange={(value, labels) => setDraft({ value, labels })}
  learnerDefaults={{ yearGroup: profile.yearGroup }}
  weakAreas={weakAreas}
/>
<CurriculumSummary value={draft.value} labels={draft.labels} />
```

### The boxes it draws (#327)

Subject, unit and topic are the shared cards in `ui/CurriculumCards` — the same ones the Worksheet Builder draws in its own step 1, and the same ones the Revision Roulette uses for its subject row:

- `SubjectGrid` — a card per subject, wearing its mark (`subjectMark`) and its colour (`subjectTone`), chosen or not. When a year has fewer than four subjects, a quote card fills the leftover cell on the four-column row (#525).
- `CardGrid` + `UnitCard` — a unit is a door, not a choice: stepping into one shows the topics under it.
- `TopicCard` — the thing actually being chosen, with the unit it came from under its name.
- `BackToUnits` — the way out again.

A year can hold 25 units and 170 topics, which is why these are a drill-down rather than two long dropdowns. Use them for any new tool that asks for a topic; do not draw your own.

Default data comes from `GET /api/curriculum/*`. Pass a `loader` only in tests or the admin playground (`/admin/ui/curriculum-picker`, next to the UI gallery; `/dev/curriculum-picker` redirects there). Keep the `loader` reference stable. With `VITE_MOCK_API=true` the default loader is served by the MSW fixtures from #14.

## Learner pages (#24)

The learner profile (`/profile`) shows Daily Streak and **Join your class** in one card: students enter a teacher code to link their existing account to a class (#532). Teachers see learning progress only, not passwords or account settings. The profile **Friends** hub (#534, #538) uses a unique display name, a private `RL-` friend code (copy / share / regenerate), exact username or code lookup (no classmate directory), accept/decline requests, Remove/Block, and a friends-only leaderboard of accepted student accounts. Parents can turn friend requests off in Learning Settings.

Skill Quest, topic, quiz, profile and leaderboard live under `client/src/features/{skill-quest,topic,quiz,profile,leaderboard}` (hooks + components). Routes stay `/skill-quest`, `/skill-quest/topic/:id`, `/quiz/:id`, `/profile`, `/leaderboard` and are wired in `App.tsx`: the first four under `ProductLayout` (marketing frame logged out, learner shell signed in; `/profile` and `/leaderboard` behind `RequireAuth`), the quiz under `FocusedLayout`. `/leaderboard` is Student Leaderboards (#544): four categories, podium, Your rank, per-board privacy; parents and teachers get a read-only authorised view. Empty classmate rows get a stable stand-in XP. **My Year** lists only students with the same saved year; accounts with no year stay off that board. Skill Quest English subject cards show **Coming soon** for every year except EYFS, **Year 1, Year 3** and KS3 (#782, #815, #847, #907). The gap at Year 2 is deliberate: #848 opened Year 2 when Year 3 was the year meant, and both years have English content in the curriculum, so the mistake showed the cards on the wrong year rather than on none. Back from a topic keeps the English subject selected instead of falling through to Maths (`pickSubjectToRestore`, #847). The Skill Quest hub opens with a year-aware banner (#364): EYFS–KS2 sit the cartoon strip (`/images/lower-years-banner.png`) above the Skill Quest heading (#379, compact path of Learn → Practise → Master in #528); KS3 uses the classroom portal (`/images/ks3-banner.jpeg`, #403). Banner copy is centred on the strip. A Level keeps the older-student banner (*Your A Level Success Starts Here*). GCSE sits two strips above Skill Quest (#377) — Resource Hub copy plus `/images/gcse-left-text-bnr.png` on the right (#572) and `/images/gcse-english-banner.png` — with *Learn more* into the English Learning Hub (#412). The words on other years still come from the selected year. The profile Revision Planner is a Monday–Sunday week with icon stats and empty/rest-day copy; the range label uses Europe/London so it matches the columns (#370). Teacher-assigned worksheets (`GET /api/worksheets?scope=assigned`) land on the due day as **Homework**; a parent weekly-minute target shows as Revision time (students can set their own goal only when none was set for them) (#612). The Skill Quest quiz is one reusable one-question runner (`features/quiz`) for every year group — a two-column stage (question + timer / navigator / progress / tip) so the page is not a blank form (#366); top padding uses `--site-nav-height` so the stage clears the focused header (#424). The finish screen is an RL celebration card (mascot, trophy, score bar, correct / incorrect / time, XP chip, Back / Try again / Review answers) (#546). Curriculum, question type and year only change the payload and type scale. Submit is still `POST /api/quizzes/:id/attempt`. Packs still embed Skill Quest with `?view=skillquest&grade=&subject=&unit=` (compact title, no pictured banner); router `state` (`gradeId`, `subjectId`, `unitId`, `returnTo`) and `rememberLastActivity()` are unchanged, as are the APIs. Topic Lesson Overview prefers the PowerPoint / Google Slides first-slide thumbnail over a leftover brand `overviewImageUrl` (#784). Lesson slides (inline, Full Screen and resource preview) share `components/GoogleSlidesEmbed`: on desktop Google's own ‹ page › controls stay visible and a mask covers the rest of Google's bar (the ⋮ download / open menu and the *Google Slides* link) (#917). Below 64rem large **Previous / Next** buttons and a *Slide N* counter sit under the deck. They reload the frame at `#slide=N`, because the viewer is cross-origin. Google's bar is clipped off below the box (#936). The deck length cannot be read across origins, so the counter shows the current slide only. **Back to Skill Quest** appends `#skill-quest` so the viewport lands on the curriculum board (past hub banners), with grade/subject/unit still restored from the query (#454). The board URL stays in sync with the year you are browsing, and Back prefers that grade over a stale account `year=` so the board does not open empty (#769). Returning from slides or a quiz keeps the same **unit** (not unit 1) by preserving `unit=` while the board hydrates (#800). When every topic is Done (stronger/champion), the board shows N/N and unlocks Final Challenge; a separate unit quiz counts all skills as learning topics, and the unlocked trophy image can be set as the profile picture (#806). Admin / owner accounts (and the allowlisted admin learner email) can open Final Challenge on any year EYFS→GCSE without finishing every topic first (#810). `SubscriptionGuard` still gates premium content. **Revision Planner** (#1130, `features/profile/components/RevisionPlanner.tsx`): **Today** and **Week** both work. Today shows a coloured tile per day and the chosen day's plan, with tasks ticked and started in place, plus an empty state offering Add a task and Plan my week. Week shows the column grid. **View today** opens today's plan. A day holds the student's own sessions, homework a teacher set, and exams from **My Exam Planner** while the `exam-plan` flag is on (`examPlanSessions.ts`, merged in `plannerEntries.ts`); an exam is shown but is not a task to tick (#1149). Homework is read by `core/homework`, shared with My Exam Planner. Finishing part of a planned Skill Quest topic, or marking a planned past paper done, ticks the session (`settlePlans` in `utils/profile.js`). Sessions follow the account: `core/revisionPlans/sync.ts` (mounted in `App.tsx`) pulls on sign-in and pushes edits 1.5 s after the last change and when the tab is hidden. Unsent edits in this browser win; otherwise the account copy wins. The parent sees the same week on the child progress page. **Locked tool** (`core/features/RequirePlan`): the panel is centred below the fixed header, with a note that Past Papers are free. **Year switching** (#1086): the year lives in the hook, the URL and the Resources page's `gradeId`, and the router applies URL changes as a transition, so they land in different commits. `useSkillQuest` therefore treats a query string it wrote as an echo that never flows back into state, keeps the learner's pick until the URL catches up, and does not carry the old year's subject or unit into the new year's URL. `ScrollToTop` ignores a query-only change on the same page and hash, so saving the selection never moves the page.

## Auth screens (#23)

Public auth lives in `client/src/features/auth/` (not behind a feature flag — `/login` and `/signup` must always work). Split layout, role chips, school sign-up mode, password strength, Google placeholder, plus verify / forgot / reset screens. Login uses a no-poster brand panel (gradient, logo, feature chips) beside the form (#552). Signup keeps `SignupLayout`. Signup passwords need at least 10 characters (aligned with the server); field errors paint a red border and message on that control, rate limits are shown as account errors (not “fix the following”), and new students always hit onboarding even if they arrived via a parent-hub `?next=` (#776, #778).

**Current API (do not change until Sprint 2):** individual login still calls `POST /api/auth/login` with `{ email, password, role }` (`student` | `parent` | `teacher`); individual signup still calls `POST /api/auth/register` with `{ name, email, password, role }`; admin sign-in on the same Login page (or `/admin/login` → `/login?role=admin`) still calls `POST /api/admin/login`. School sign-up, Google, verify-email, forgot-password and reset-password are UI + zod only until the unified auth endpoints exist.

## Tool page patterns

- **Wizard/stepper** (Worksheet Builder): `Stepper` + one component per step, draft state in the feature hook, review step, generate with live progress (SSE), result view with actions (download, edit options, save).
- **Runner** (Test Me in 5, games): full-height focused layout, timer/round indicator, feedback panel, results summary with XP and "recommended next".
- **Dashboard** (Today's plan): cards with primary action, side rail with countdowns and week strip.
- Every tool ships `mock/` MSW handlers so the page is demoable without the engine.
- Worksheet Builder (`/worksheets/new`, `/worksheets`, `/worksheets/:id`) is on by default. Set `VITE_MOCK_API=true` to exercise the 3-step wizard, SSE progress and KaTeX preview without the server/engine.
- My Exam Planner (`/exam-plan`) is the exam timetable, sharing the learner's Revision Planner: `docs/tools/my-exam-plan.md`.
- Test Me in 5 (`/test-me`, `/test-me/:sessionId`, `/test-me/:sessionId/results`) is the five-question runner. The picker opens on `/images/test-me-5-new-banner.png` (#407). Set `VITE_MOCK_API=true` to pick a topic, answer, and see XP plus a Skill Quest recommendation.
- Revision Roulette (`/roulette`, `/roulette/spin`) is the subject-chip setup and spinning wheel. Four pastel reason cards sit under the pictured banner (#536). The spin stage uses a frosted wheel panel on a soft background, richer landing confetti, and a compact *Keep going* panel below the pick (#530). Set `VITE_MOCK_API=true` to pick subjects, spin, and open the mock challenge card.
- Word Quest (`/word-quest`, `/word-quest/:gameId`) is the hangman-style vocabulary game. Set `VITE_MOCK_API=true` to pick a mode, guess letters, and finish a 10-round mock quest.
- Parent Hub (`/parent`, `/parent/children/:childId`) is the parent dashboard: greeting quote card with the family photo (`/images/parent-hub-top-image.jpeg`), coloured child cards with a weekly goal bar and encouragement, a cleaner progress page, membership strip (including on the empty hub), and Learning Settings ([spec](../tools/parent-hub.md)). Parents only. There is no top-nav item — open it from the account menu (**Your children** / **Unlock Premium**) or go to `/parent`. Parent accounts have no XP, streaks, trophies or leaderboards.
- Teacher Hub (`/teacher`, [spec](../tools/teacher-hub.md)) is the teacher welcome board — stats, classes, activity and teaching-resource tiles (Resources Hub 3D stills) — and the Classes tab is the class board plus Assign Homework (worksheet, past paper or Skills Quest topic → whole class or selected students) and a Homework tab with status filters and progress (#935). Teachers only.
- School Hub (`/school`, [spec](../tools/school-hub.md)) is the school / tuition centre organisation dashboard: teacher licences, teacher accounts, classes, student reports, subscription and settings. `school_admin` only.
- Rewards Centre (`/rewards`, `/admin/rewards`, [spec](../tools/rewards-centre.md)) shows lifetime XP milestones for **students**. Parents, teachers and school admins are redirected to their hub; platform admins may open the learner Rewards / Profile / Leaderboard links from the account menu (#812). The learner rewards API is still student-oriented.
- XP amounts live in `core/xp` ([spec](../tools/xp-system.md)). There is no `/xp` page — XP is awarded while students complete real activities. Award writes stay on the server.


## Home-screen icon (#1228)

When someone adds the site to a phone's home screen, the icon is `public/main-icon.png`. The copies the browsers use are generated from it into `public/icons/app/`:

- `icon-192.png` and `icon-512.png`: the full icon, for Chrome install and the Android app list.
- `maskable-192.png` and `maskable-512.png`: cropped to the navy tile, so Android's circle or squircle mask shows no light border.
- `apple-touch-icon.png` (180px): the tile crop. iOS rounds the corners itself.

`public/manifest.json` lists them, with the app name and the navy theme colour `#001333`. `index.html` links the manifest and the Apple icon. If the main icon changes, regenerate every size from it. The favicon in the browser tab is still `/logos/logo-new.png`.

## Testing

- Vitest + React Testing Library + MSW. Component tests cover loading/empty/error/success states; hooks tested with mocked handlers.
- Axe: `src/test/axe.ts` fails on serious/critical violations for `ui/` patterns and tool pages (see [accessibility.md](accessibility.md)).
- Lighthouse CI (`lighthouserc.cjs`) enforces Perf ≥ 85 and A11y ≥ 95 on Home, Tools hub, Worksheet Builder, and Today's Plan (`npm run lighthouse`). The `Lighthouse CI` job in `.github/workflows/ci.yml` runs it on every client change (see [accessibility.md](accessibility.md)).
- `npm test` runs in CI; coverage threshold introduced in Sprint 1 (statements ≥ 60% for `ui/` and `features/*`).
### What a generated piece says about itself (#983)

`ui/pieceStatus` holds the words and the colours: **Queued · Being made · Ready · Didn't work**.
Worksheets and decks are the same kind of thing in a list and were describing their states in two
vocabularies. "Being made" is what the teacher is waiting for, where "Generating" is what the
server is doing; "Didn't work" rather than "Failed", because failed reads as something the learner
did. An unrecognised state is "Queued" rather than a blank badge — a row with no badge looks
finished, which is the one thing it certainly is not.

A worksheet row also **stacks into a card below 48rem**, the shape the deck grid has always had,
instead of running off the side of a phone with its Open and Download buttons.

### The world a learning screen sits in (#982)

- `ui/LearningScene` draws it: sky, sun, clouds, hills, a signpost painted with the subject and a
  mascot holding its emblem for the youngest band; a faded emblem for KS3; a tint for the exam
  years. Drawn in SVG, `aria-hidden`, `pointer-events: none`, all motion off under
  `prefers-reduced-motion`.
- It began inside `features/flashcards`. Test Me and the Roulette want it too, and a feature may
  not import another feature, so it moved into the kit rather than being copied twice.
- `core/keyStage/useLearningBand` answers "which treatment is this screen" once: **what the
  learner is looking at beats who they are**, so a Year 10 revising a KS3 topic gets the KS3
  screen, and the profile is only the fallback for a picker that has not loaded anything yet.
- A page that carries a scene needs `position: relative; isolation: isolate` on its root, and
  `> *:not([data-level]) { position: relative; z-index: 1 }` — named by what it is *not*, so a
  child added later lands above the drawing without anybody remembering a list.

### Asking a question in a form (#981)

- **A refusal goes on the field, not in a card.** `SegmentedChoice` and `CurriculumPicker` both
  take an `error`; the picker puts it against the level that is actually unanswered and moves it
  down as the learner answers. A page-level card is for the engine failing, which is nobody's
  field. When a step is refused, focus moves to the step's heading so a keyboard user is taken to
  it rather than told at the bottom of a page they are not on.
- **A choice wears its own colour.** `ui/TileIcon` draws the coloured mark, and the matching
  `tone` on the option paints the tile once it is chosen. Green reads as gentle, amber as a
  stretch, in every tool — that agreement is what makes four tools feel like one product.
- `tone` is defined in the component that uses it (`.option[data-tone]`, `.tileIcon[data-tone]`).
  **Never write a bare `[data-tone]` in a CSS module**: attribute selectors are not scoped, so it
  leaks to every element on the page. Three features each shipped that block and were quietly
  colouring each other.

- Vitest boots MSW from `src/test/msw/server.ts` (`onUnhandledRequest: 'error'`). Tests must not hit a real network.
- **Check with `npm test`, not `npx vitest run`.** `npm test` adds v8 coverage, which instruments every module a test touches and makes the long interaction tests several times slower — one of them sat at ~5.1s against vitest's 5000ms default, so the bare runner was green and CI was red (#979). `testTimeout` and `hookTimeout` are 15s in `vitest.config.ts` and Testing Library’s `asyncUtilTimeout` is 5s in `src/test/setup.ts` for that reason (#979, #985) — two different clocks, and both had to move. Do not lower either without reading the comment beside it.
- Playwright e2e lives at the repo root (`e2e/`) from Sprint 9.

## Mock API (MSW)

Set `VITE_MOCK_API=true` in the repository-root `.env` (Vite's `envDir`) to run the UI against Mock Service Worker (`src/mock/browser.ts`). Fixtures in `src/mock/fixtures/` match the JSON examples in `docs/tools/*.md` and are the single source for handlers and tests.

| Area | Source |
| --- | --- |
| Session | `GET /api/auth/me`, `GET /api/admin/me`, `POST /api/auth/logout`, `GET /api/skillquest/summary` — a signed-in student and admin so the learner/admin shells render |
| Curriculum picker | `GET /api/curriculum/*` — KS3/KS4 Maths + Biology |
| Worksheet Builder | `features/worksheet-builder/mock/` + SSE progress on `/api/worksheets/:id/events` |
| My Exam Planner | `features/exam-plan/mock/` |
| Test Me in 5 | `features/test-me/mock/` |
| LessonStudio | `features/lesson-studio/mock/handlers.ts` (`mockState`, `resetLessonStudioMocks`; every studio route, including templates, schemes and evaluations) |

SSE helper: `src/mock/sse.ts` (`createSseResponse`, `WORKSHEET_PROGRESS`). Tool UIs in #17–#19 should import these handlers rather than inventing new fixture JSON.

## Conventions

- Named exports; one component per file; co-locate `Component.tsx`, `Component.module.css`, `Component.test.tsx`.
- Accessibility is part of done: semantic elements, labels, focus rings from tokens, keyboard support for choice groups and the spinner/wheel. Token contrast and the viewport/keyboard matrix: [accessibility.md](accessibility.md).
- Assets: SVG icons via `react-icons` or inline; images under `public/images/<area>/`; never import from `public/`.
- API calls only through `core/api` or a feature's `api.ts`; never raw `fetch` in components.
