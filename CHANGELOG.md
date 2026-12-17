# Changelog

## 1.5.2 (2026-12-17)

**School tester feedback on LessonStudio, and sign-in for the mobile app.** Six pull requests
since `1.5.1`, plus the mobile sign-in commits on `dev`.

### LessonStudio

- The lesson page no longer has a *Teach view* button; the timetable's teach link still opens it
  (#1316).
- A Word template gets the whole overview: every objective, success criterion, key word and piece
  of prior learning, with room for the lesson in each box (#1317).
- Editing a saved class profile keeps the changes, such as a newly added need (#1318).
- Teachers keep a Word default and a slides default, so a PowerPoint download uses their own
  slides template. A draft template's *Use as default* opens its check first (#1319).
- Schemes of Learning use the teacher's own table headings, from scratch or from their SOL
  template, each holding a week's field or its own text, with about how many words a week. The
  scheme page, *Edit week* and both Word downloads follow them. Units, notes and standards can be
  dictated (#1320).

### Mobile app

- Token sign-in for the mobile app (`/api/auth/mobile/login`, `refresh` and `logout`), with mobile and website sessions kept
  apart, and `CORS_EXTRA_ORIGINS` for extra exact origins whatever `NODE_ENV` is.

### Maintenance

- The mobile auth contract uses placeholder sample tokens, so the secret scan passes (#1326).

## 1.5.1 (2026-12-16)

**LessonStudio usability, the 30-day trial and Riley's replies.** Seven pull requests since
`1.5.0`.

### LessonStudio

- Class Profiles: the number of pupils can be cleared and retyped, and a validation message names
  the field to fix (#1306).
- Template view shows the real Word file. Download has two steps, choose then check, and the
  lesson page has its own actions: download, duplicate, adapt, feedback, favourite, archive and
  delete (#1308).
- Teachers choose Word, PowerPoint slides or PDF while planning, and Download opens on that
  choice. A new Guide walks a teacher through planning a lesson (#1309).
- Lessons are written in timed chunks: teacher and pupil actions, modelling, questions with
  expected answers, checks, support for named groups and pupil codes, extension, TA guidance and
  what to do if pupils struggle or finish early. The class's pupils reach the AI, *Length (words)*
  takes a target up to 5,000, and advice the teacher has not confirmed is listed separately
  (#1310).

### Billing

- The free trial is 30 days everywhere, read from one setting (`TRIAL_DAYS_DEFAULT`), with a public
  `GET /api/billing/trial` for the pages that show it (#1307).

### RL Learning Assistant

- Riley finds the English Hub and Macbeth, talks only about pages that exist, and answers a
  signed-in parent, teacher or school account in that voice (#1300).

### Other

- Version 1.5.1 and its changelog entry (#1313).

## 1.5.0 (2026-12-10)

**LessonStudio, the teacher planning studio, and the RL Learning Assistant.** Thirteen pull
requests since `1.4.0`.

### LessonStudio

A planning studio for teachers at `/lesson-studio`, with its own shell on desktop, tablet and
phone. It is for any signed-in account on a plan that includes it, the same gating as My Exam
Planner, behind the `lesson-studio` flag. Standards the teacher or school supplies always come
first, and anything the AI matches to a curriculum is marked *AI-suggested*. Pupils are referred
to by code, never by name.

- Today and My Teaching Profile: where the teacher teaches, the curriculum (the National
  Curriculum from the Resource Hub, or any other by name), lesson length, paper size and layout
  (#1242).
- Class Profiles: attainment, learning needs, support groups and pupil codes; describe a class in
  words and the AI organises it (#1243).
- My Timetable: weekly blocks linked to classes, with day, week and list views and each lesson's
  planning status (#1244).
- Lesson Planner: class and goal, shape the lesson, then review and teach. The AI writes the
  lesson, a second pass checks it, and any section can be regenerated. A Teach view steps through
  the lesson (#1245).
- My Lessons: tabs, filters and search; duplicate, adapt for another class, archive and download
  as Word (#1246).
- Templates: six built-in Word layouts, or the school's own Word or PowerPoint file. The AI fills
  it and the teacher checks every part before downloading. A school admin can share a template
  and set the school's default (#1247).
- Schemes of Learning: plan a term week by week from Resource Hub units or typed ones, edit or
  regenerate any week, and turn its lessons into planner drafts (#1248).
- Lesson Evaluations: quick reflections after teaching. The ones the teacher opts in are given to
  the AI the next time that class is planned (#1249).
- The repository guides describe LessonStudio and how to work on the project (#1252).

### RL Learning Assistant

A friendly helper in the corner of learner and public pages, shown as the RL character, that
finds topics, resources, tools and help across every year group (#1255). It is on for everyone,
signed in or not.

- Search copes with spelling mistakes, other names for a topic and plain descriptions ("how
  plants make food" finds Photosynthesis). It covers every year, putting the learner's own first.
- Replies are short and friendly, in British English. They link only to pages that exist, and
  every "Try asking…" chip leads somewhere real.
- A topic from another year is offered positively, as a recap or a look ahead.
- When nothing is found, it asks which subject it is for and offers **Request this topic**.
  Admins see the requests under **Topic requests**.
- Each visitor has a daily allowance of AI replies. After it, and whenever the AI is
  unavailable, the assistant still answers from the site's own search.

### Fixes and small changes

- My Exam Plan's calendar shows only its own sessions; the profile Revision Planner still shows
  everything (#1233).
- English Hub: an uploaded Final Challenge shows and scores every question (#1232).
- Adding the site to a phone's home screen uses the main icon (#1229).

## 1.4.0 (2026-12-08)

**Grade Target is live, and free when signed in.** Six pull requests since `1.3.1`.

### Grade Target

- Rebuilt as a calculator from the boards' own June grade boundaries for AQA, OCR and Pearson
  Edexcel, GCSE, A level and AS. A learner picks a course and tier, enters the marks they have, and
  sees the marks needed for a target grade on every paper still to sit, or the grade their marks
  earn. It replaces the topic planner of 1.3.0 (#1206).
- Two steps, choose your course and then calculate, with three modes (preparing, sat some, sat
  all), What if? sliders, past years' boundaries and link cards (#1213). The tool's own banner
  picture (#1204).
- Free for every signed-in account and on in production. A visitor is asked to log in (#1223).

### Tools

- Test Me in 5 saves whole-unit sessions, and cut-off AI output is retried (#1209).
- Tools & Games: MegaMind and BuzzOff take the places of two game cards (#1211).

## 1.3.1 (2026-12-04)

**One look across the tools, KS3 without a year, and new cards.** Seven pull requests since
`1.3.0`.

### Tools

- Every tool page opens the same way: the same banner strip, width and position, and the same row
  of benefits under it, as My Exam Planner had (#1195).
- Worksheet Builder and Test Me in 5: KS3 is chosen without a year group. Every KS3 unit of the
  subject is listed, grouped by year, and the unit picked sets the year (#1197).
- Tools & Games: Grade Target replaces the calculator card's name and picture, and Play has two new
  games, Suspect! and Word Shift, coming soon (#1191).

### Learning and teaching

- English Hub: page templates, shared pictures and safe re-uploads (#1187).
- Skill Quest Practice: an Open button next to Print (#1189).
- Teacher Hub: homework follow-up with names, results and study time (#1193).

## 1.3.0 (2026-12-02)

**Target Grade Calculator, a tidier Tools & Games page, and native game login.** Seven pull
requests since `1.2.0`.

### Target Grade Calculator

A new tool at `/target-grade`. A learner picks a subject, a target grade, an exam date and a study
routine; every Resource Hub topic of the subject is spread over their Revision Planner, and the
page predicts the grade they are heading for from their plan, the sessions they tick off and their
quiz scores. GCSE 9 to 1, A Level A* to E, KS3 9 to 1, KS1 and KS2 standards. Behind the
`grade-calculator` flag, off unless `FEATURES_ENABLED` lists it.

### Tools & Games

Target Grade Calculator takes Mistake Bank's place in Revise & Test. Past Paper Generator, Tutor
Session Planner, Parent Weekly Brief, Riddles and Word Quest come off the page.

### Game

Native login and sign-up for the game, with a parent's email for a player under 13, and the
endpoints shown on the game screen.

### Infrastructure

- CI is three checks on a PR into `dev` and four on a release, runs only on pull requests, and the
  client's tests run in worker threads. The engine is checked again (ruff and pytest).

## 1.2.0 (2026-12-01)

**My Exam Planner.** Six pull requests since `1.1.0`, all of them the new tool.

### My Exam Planner

A learner makes a plan for their exams, adds each one, and sees it as all weeks, a month, a week or
a day, with a printable sheet, exam stats and a celebration at the end. It is the same calendar as
the Revision Planner: revision added in either shows in both, and exams and homework appear too.

Subjects, units and topics come from the Resource Hub and nowhere else. The key stage is kept on the
plan, so a phone and a laptop offer the same subjects. It is open all year, to students of every
year for now, and needs the full plan.

### Infrastructure

- New variable `EXAM_PLAN_ACCESS`: `everyone` (the default), or `exam-years` for Years 10 to 13.
- The tool is behind the `exam-plan` flag, off unless `FEATURES_ENABLED` lists it.

## 1.1.0 (2026-11-29)

**Flashcards, the full English Hub, and one curriculum picker for the tools.** 247 commits and 112
pull requests since `1.0.0`. From this release on, production runs `master` again and `dev` runs on
its own stack for testing before each release.

### Flashcards

A new tool: decks generated from the curriculum, with a shared pool seeded for the whole
curriculum. It has an Explore shelf, View All with key-stage and year filters, a two-step create
flow, a study screen with drawn pictures, a study scene per key stage, and stars, confetti and
sound for KS1 and KS2.

### English Hub

The full set text, imported with AI, reviewed and published in admin, and read act by act. Novels
work as well as plays. Also the eight Macbeth study pages, quizzes that are stored and graded with
a Final Quiz, a music video page, and top quotes and pictures that admins can edit.

### Worksheet Builder, Test Me in 5, Revision Roulette

The three tools share one curriculum picker. Worksheets and tests can be built from a whole unit,
the form fits on one page, and every sheet gets a generated cover. Drawn figures and labels agree
with the answers, each tool has its own voice, and an expression the maths verifier cannot check
no longer fails the whole job.

### Learners, teachers and parents

A redesigned student profile with a trophy gallery, the Teacher Hub dashboard and homework
assignment, an essay skills quiz and plan-my-week, a colourful connected Revision Planner, and real
family stats in the Parent Hub. Skill Quest quizzes are ten questions, with motion and helpful
pictures for the younger years.

### Accounts and billing

A configurable free trial for plans (`TRIAL_DAYS_DEFAULT`, `TRIAL_DAYS_OPTIONS`,
`TRIAL_REMINDER_DAYS_BEFORE`), the Unlock Premium redesign with a 7-day trial banner, a welcome
email for every new member, and a monthly allowance on every paid plan. The past-papers library
opens without a login, and admins can export users to CSV.

### Infrastructure

- Engine migrations `0008`–`0010` (flashcard pool, its scope, unit-level worksheets).
- `mongoose` 8 → 9 on the server and `framer-motion` 12 → 14 on the client.

## 1.0.0 (2026-11-07)

**Out of beta.** The product is live, customers are on it, and Stripe is taking real payments —
the version string should say so. 561 commits and 100 pull requests since `0.1.0-beta-trio`.

### The affiliate programme

One referral system, replacing the school-only referrals of #628. A link anybody may follow, one
page that shows the programme, the application or the dashboard depending on who is reading, admin
review of every company, and three hold rules that keep the counts honest. Registering a company
requires a confirmed email address, and the "Verified" number means somebody actually confirmed
one rather than merely signed up.

### Email, end to end

Outbound mail over the company mailbox on port 465, a verification link with a 48-hour single-use
token whose hash is all that is stored, and **one branded template every message is laid out
with** — logo, brand colours, and the plain text built from the same input so the two cannot
drift. The nudge after signing in is skippable, and "do not ask me again" means it.

### Billing and subscription centre

Plan, period, renewal date, cancellation with the retention offer, invoice history, switching
between monthly and yearly, and the full plan picker — for every role that can hold a plan. The
account menu now offers *either* billing *or* the upsell, never both. Plus the £1 insider plan for
the people testing the product.

### Learning

Skill Quest quizzes generated from the admin curriculum rather than uploaded by hand, the English
Hub, and the admin dashboard and users console rebuilt.

### Infrastructure

- **CI rebuilt after the move to the `imedia5-com` organisation** (#832, #836, #839), which had
  broken every run. gitleaks runs as a pinned binary instead of an action licensed per seat, and
  the pipeline is split: seven checks into `dev`, with Lighthouse and the dependency audit held
  back for the release.
- **Every dependency advisory cleared** (#834): 52 alerts to zero, both criticals included.
- **The server suite no longer reads the developer's `.env`**, so it gives the same answer on a
  laptop as on a runner — three tests had been quietly passing on local configuration.

### Versions

`1.0.0` in `client/package.json`, `server/package.json` and `engine/pyproject.toml`. The engine
can use the plain number now that there is no word to carry.

## 0.1.0-beta-trio (2026-10-11)

The three Phase 1 tools finished: **Worksheet Builder**, **Test Me in 5** and **Revision
Roulette**, each on the client's design, each the same shape as the others, and each with the
pages behind its front screen brought up to the same standard.

### One shape for every tool

- **One banner** — the way back, what the page is, the tool's own artwork, and the thing you came
  to do. Four tools had four headers for the same job (#320). Every banner is the same height, so
  moving between tools does not move the page under the reader.
- **A chosen card takes its subject's colour** rather than the one house blue every choice used to
  turn whatever it was about. Where there is no subject, the colour is derived from the label and
  is stable — the same card is the same colour on every render, because variety was the point and
  flicker was not.
- **Key stage and year are two dropdowns in one row**, spread across the card, in both the builder
  and the shared curriculum picker. The builder used to run thirteen year chips across the card.
- **My Worksheets shows five at a time**, so the pagination and the filters are not buried.
- **The Roulette's front page is the wheel being built.** It used to say what the tool was, offer
  two cards and stop, leaving most of a screen empty; the wheel and the choosing lived elsewhere.
  Surprise me now spins rather than handing back a filled-in form.
- The tools' own artwork sits behind each banner, and the footer and nav menus carry marks (#326).
  The artwork reads as a picture rather than as a ghost behind the wash, and the builder's step bar
  — three small grey words on a photograph — sits on a frosted panel of its own so it still reads.
  The Roulette leaves that panel off: its middle is the mascot, which has its own edges (#326).
- **One set of subject and topic boxes**, for every tool. The same decision was drawn three ways:
  the builder had cards with a mark and a colour and a unit you step into; Test Me had plain
  rectangles and two long dropdowns; the Roulette had pill tabs. They are all the builder's now,
  from one place in the kit, and the two duplicate copies of the subject marks are gone (#327).

### The navigation

- **The menus are the design's panels** — the section's name at the top, a row per entry with its
  own mark in its own colour and a chevron, a soft tint on hover in place of the row filling with
  solid blue, and the way into the whole section along the foot. "See all tools & games" is no
  longer cut off at "See all tools & ga…", and the phone menu carries the same marks (#330).
- Resources gains **Explore all resources**; the top-level item is **For Parents, Teachers &
  Schools**; the Worksheet Builder's nav label is its own name rather than "Worksheets".
- **The account menu shows where you are** — the avatar, the level, a bar and how much XP is left
  to the next one.
- Fixed: the menu-mark patterns matched each other. `ks1|year 1` claimed both "GCSE (Year 10–11)"
  and "A Level (Year 12–13)", so neither ever reached its own rule (#330).

### The printed sheet stays on the page

- **Nothing stands outside the paper any more.** A grid item's automatic minimum is its content's
  minimum, so one wide thing inside a panel grew its track past the page and took the sheet with
  it. Measured across the five key-stage samples at one column and at two: **372 boxes outside the
  A4 page → 0**, worst case 527px past the right edge on a 794px page (#322).
- **No panel prints as an empty bordered strip.** A panel whose content ended at the foot of a page
  left its padding and border alone at the top of the next one — a tinted, bordered fragment with
  nothing in it. **1 → 0**, with the page counts unchanged.

### Questions

- **A word problem can carry a picture** of the situation it describes. The figures have been drawn
  since #53 and generated since #232; what was missing was any way to ask for one outside the
  Picture Question block (#324).

### The tools

- **Worksheet Builder** — a four-step generator with the stage a run is actually in rather than a
  percentage that meant nothing (#190), a My Worksheets list with rename, duplicate, edit and try
  again, none of which spends a worksheet from the monthly allowance until Generate is pressed
  (#191), page actions and import/export (#271), and options laid out the way the client's design
  lays them out (#225).
- **Test Me in 5** — the picker on the new design (#199, #288), the two most recent topics kept
  (#272), and the pages inside a test — answering and results — brought to the same standard: the
  topic named where only a question used to be, and the score and what to do next beside the
  review rather than at the bottom of it (#306).
- **Revision Roulette** — build-your-wheel and the spin screens (#270, #289), the spun topic
  carried into Test Me (#269), and the spin screen given the tool's own name, a light page and the
  arrangement the design asks for in place of a dark band with no heading on it (#304).

### Worksheet templates and the printed sheet

- A school arranges the blocks and **the arrangement is the sheet**: nothing is generated that is
  not printed, and nothing is printed that was not asked for (#263, #264).
- Question figures and a teacher's own pictures, placed across the sheet rather than piled into
  one panel (#243, #245), and both resolve on screen as well as in print (#258).
- **Two-column rows are the same height.** A short section beside a long one left a ragged hole
  down the side of the sheet; measured across the five key-stage samples, eight ragged rows became
  none (#300).
- **A placed block holds enough questions to be what it is.** Three blocks on a ten-minute sheet
  came to one question each; a Multiple Choice panel with one question is not a multiple choice
  section (#300).
- A half-width block with no neighbour widens to the row rather than leaving a gap (#290), and the
  mascot gets four corners to sit in and stays clear of everything (#291, #262).

### The preview and the file it previews

- The preview frames the printed page as HTML and takes the **page count from the renderer that
  paginated it** — a browser applies `@page` only when printing, so the preview cannot work its
  own pagination out and now says "Prints as 2 pages" because it was told (#298). The route
  through drawing the PDF with pdf.js (#296) is reverted; the count is what it was for.

### Across the product

- **Every tool uses the whole page.** Eight places capped the width at six different values; there
  is now one `--size-page-max`, used by every tool page and by both nav bars, so the brand and the
  account menu line up with the content beneath them (#302).
- Every page in every tool is left the same way, and says which tool it belongs to (#304, #306,
  #308).

### Fixed

- A spin with no year group reached generation instead of coming back as a bare 422 the learner
  could do nothing with (#282).
- Jobs always end: an SSE close race left a worksheet reporting progress for ever (#249), and a
  silent generation is judged on silence rather than duration (#250).
- Validators stopped rejecting valid work — the critic's findings are weighed (#255) and a picture
  question is no longer read as a duplicate of another (#253).
- Legacy `admin` sessions map to `platform_admin`, so the admin pages gate on one role name (#235).

### Versions

`0.1.0-beta-trio` in `client/package.json` and `server/package.json`. The engine is `0.1.0b3`:
PEP 440 has no way to carry a word, so it keeps the numbered beta it has always used.

## 0.1.0-beta.2 (2026-09-25)

The worksheet template builder, and two fixes found while putting 0.1.0-beta.1 on the server.

### Added
- **Worksheet template builder** (#200) — a school can override how its printed worksheets look,
  per key stage and optionally per year group and subject: logo, name and colours, type sizes and
  spacing, section style and numbering, writing space, the challenge heading, and which furniture
  appears. A template is a patch on the key-stage tokens, so anything it does not mention keeps
  the default. `/admin/worksheet-templates` has the editor with a live preview of a real sample
  sheet, plus duplicate, reset, and JSON export and import. A platform admin owns the platform
  default; a school admin or teacher owns their school's. The template a worksheet was generated
  with travels with it, so a printed sheet never changes under anyone.

### Fixed
- The production client image could not be built: `client/src/contracts/index.ts` imported the
  server's types through a path that exists in a checkout but not in the image, whose build
  context is `client/` alone (#214).
- An engine restart left jobs `running` for ever, so an interrupted worksheet sat on *Generating*
  with no way to tell it would never finish. The runner now fails anything orphaned by the
  previous process, and the worksheet reads as failed with a retry (#217).

## 0.1.0-beta.1 (2026-09-25)

The design pass: every Phase 1 surface now looks like the product the client drew
(`docs/design/2026-09-24-client/`), and one sign-in carries a learner across all of it. `dev` up
to and including the Revision Roulette rebuild (#212).

The engine is versioned `0.1.0b1` — the same release in the form Python packaging asks for.

### Worksheets
- **Key-stage design tokens** (#192) — one set per EYFS/KS1/KS2/KS3/GCSE/A Level covering type
  scale, questions per page, visual density, answer space, instruction length and the challenge
  label. Data, not five stylesheets: the renderer, the generator's prompt and the plan all read
  the same numbers, and a stored worksheet carries its own curriculum position.
- **Five templates** (#193-#197) — one template driven by those tokens. A KS1 sheet is coloured
  panels, pictures and a reward footer; a GCSE sheet is lettered sections, command words, marks
  and a next-steps checklist; A Level is a single sparse column. Sections are named per key stage
  (*Quick Start* at KS2, *Retrieval* at GCSE) and the plan fills them to the time available.
- **Figures, icons and artwork** (#201) — eight primary figure kinds (ten frames, counters,
  arrays, number lines, fraction bars and circles, clocks, shapes) drawn as inline SVG, reward and
  self-check icons, and placeholder illustrations under `client/public/art` until the client's
  artwork lands.

### Tools
- **Tools & Games hub** (#189) — hero, search and category filters, an *Available now* row of
  everything switched on, then Create / Plan / Revise & Test / Play. Each card carries its blurb,
  subject and level tags and one way in; a tool that is off is a locked *Coming soon* card.
- **Revision Roulette** (#198) — an overview with two ways in, a wheel the learner builds from
  their own topics (3-8 segments), a full-bleed spin stage with confetti, the pick with its
  recommended time and difficulty, and a *Keep going* panel. The spin now draws only from the
  units on the wheel, and goes round again rather than running out.

### Platform
- **One session for every role** (#28) — a short-lived access token and a rotating refresh token
  with reuse detection, bcrypt cost 12, and silent refresh on the client. The admin console and
  the learner pages share one sign-in.
- **Past papers** (#209) — custom subjects can be renamed or removed, and a rename now follows
  the papers that use them.
- **Design system** — `Field` and `Input` take `labelHidden`, for search boxes that should keep
  their label for a screen reader only.

## 0.0.1 — pre-release (2026-09-24)

First release of `master` from the rebuilt platform: `dev` up to and including the Revision
Roulette merge (#187), integrated with the urgent work that went straight to `master`.

### Fixed
- The production client image could not be built: `client/src/contracts/index.ts` imported the
  server's types through a path that exists in a checkout but not in the image, whose build
  context is `client/` alone (#214). The client now declares the wire shapes it consumes.

### Platform
- Express server restructured into `server/src` (core + feature modules, legacy routers under
  `src/legacy`), typed in TypeScript, with a unified error envelope and a shared cache.
- `engine/`: FastAPI service (Python 3.12) with PostgreSQL + pgvector, Alembic migrations, the
  generation pipeline, validators, the job runner and the Resource Hub curriculum mirror.
- Docker Compose bed for the whole stack (`rl_client`, `rl_server`, `rl_engine`, `rl_postgres`,
  `rl_redis`); MongoDB stays URL-based.
- Design system in `client/src/ui`, feature registry and feature flags shared by client, server
  and engine.

### Tools
- **Worksheet Builder** — curriculum-aligned worksheets with verified answers, printable PDF.
- **Test Me in 5** — pooled questions per topic sampled in PostgreSQL, deterministic marking,
  results feeding the learning profile, and a maths keypad chosen from the curriculum position.
- **Revision Roulette** — weighted topic pick with a micro-task that fits the time, and cached
  "Did you know?" lines.

### From master
- Past papers: subject handling, year and series matching, key-stage to grade matching, and the
  admin page's subject, board and paper-number helpers.
- Invite a friend: invite links, the pending-invite handover on sign-in, and the profile card.
- `MONGODB_DB_NAME` for connection strings whose path omits the database, and `/api/health` now
  reports the database it is connected to and how many past papers it holds.
