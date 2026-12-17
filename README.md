# Resourceful Learning

Resourceful Learning is a full-stack educational platform for UK learners from Early Years through GCSE (with additional key stages and tools on the roadmap). It combines structured curriculum content, gamified **Skill Quest** learning paths, downloadable **study packs**, **past papers**, quizzes, progress tracking, subscriptions, and a comprehensive **admin** suite for content and user management. AI tools for learners (Worksheet Builder, Test Me in 5, My Exam Planner, Grade Target and more) and for teachers (**LessonStudio**, a planning studio) are standalone features listed in [`docs/tools/README.md`](docs/tools/README.md).

**Production site:** [learning.resourcefullearning.co.uk](https://learning.resourcefullearning.co.uk)

---

## Table of contents

- [Technology stack](#technology-stack)
- [Repository structure](#repository-structure)
- [Getting started](#getting-started)
- [Environment configuration](#environment-configuration)
- [Learner-facing features](#learner-facing-features)
- [Teacher tools: LessonStudio](#teacher-tools-lessonstudio)
- [Admin features](#admin-features)
- [Content model](#content-model)
- [API overview](#api-overview)
- [Authentication and access control](#authentication-and-access-control)
- [File uploads and static assets](#file-uploads-and-static-assets)
- [Subscriptions and billing](#subscriptions-and-billing)
- [Development notes](#development-notes)
- [Security](#security)

---

## Technology stack

Three services. The browser talks only to the gateway; the gateway talks to the engine over an
internal HTTP call with a shared service secret.

| Layer | Technologies |
|--------|----------------|
| **Frontend** (`client/`) | React 18, React Router 7, Vite 6, TypeScript 5, Tailwind CSS 3 + CSS Modules, Framer Motion 12, React Icons 5, Swiper 12, react-pdf 9, KaTeX |
| **Gateway** (`server/`) | Node.js 24, Express 4, TypeScript 5, Mongoose 8, Zod 4, Pino 10 |
| **AI engine** (`engine/`) | Python 3.12, FastAPI, Uvicorn, Pydantic 2, SQLAlchemy 2 (async) + Alembic, Google Gemini, WeasyPrint |
| **Databases** | MongoDB (product data, via the gateway) · PostgreSQL 17 + pgvector (engine: curriculum mirror, generation, RAG) |
| **Cache and queues** | Redis — rate limits and response cache; job queues when `ENABLE_QUEUES=true` |
| **Auth** | JWT in HTTP-only cookies; access + refresh sessions with rotation and reuse detection |
| **Payments** | Stripe (Checkout, webhooks, the billing centre at `/billing`) |
| **Email** | nodemailer over the company SMTP; one branded template in `server/src/core/mailer` |
| **Uploads** | Multer → local filesystem under `server/uploads/` (served at `/api/uploads/…`) |
| **Tests** | Vitest on both Node services (supertest + an in-memory MongoDB on the gateway), pytest on the engine |
| **CI** | GitHub Actions — a seven-check development gate into `dev`, plus Lighthouse and a dependency audit on the way to `master` (`docs/infra/ci-cd.md`) |

---

## Repository structure

```
Resourceful Learning/
├── client/                 # React SPA (Vite + TypeScript)
│   ├── src/
│   │   ├── main.tsx        # Client boot
│   │   ├── App.tsx         # Router
│   │   ├── Pages/          # Route-level screens (public, learner, admin)
│   │   ├── components/     # Shared UI (navbar, guards, marketing, embeds)
│   │   ├── utils/          # API client, profile/localStorage, key stages, helpers
│   │   └── data/           # Static catalog data (e.g. subject metadata)
│   └── public/             # Static images, logos, marketing assets
├── server/
│   ├── src/main.ts         # boot: config → db → app → listen
│   ├── src/types/          # Shared HTTP contract types (client `@contracts/*`)
│   ├── src/app.ts          # Express app factory; src/core, src/modules, src/legacy (old routers)
│   ├── models/             # Mongoose schemas
│   ├── routes/             # REST API routers
│   ├── middleware/         # adminAuth, studentAuth, CSRF, etc.
│   ├── utils/              # Uploads, sorting, YouTube, subject canonicalization
│   ├── uploads/            # User-uploaded files (gitignored in production setups)
│   └── scripts/            # Env-driven bootstrap (npm run bootstrap)
└── README.md
└── CLAUDE.md               # Guide for AI assistants working in this repo
```

The frontend proxies `/api` to the backend in development (`client/vite.config.ts`).

---

## Getting started

### Prerequisites

For the two Node services, which is enough for most front-end and gateway work:

- **Node.js 24** and **npm 11.6.1** — the version that wrote the lock files; a different npm
  rewrites them and `npm ci` then refuses the result (`docs/infra/dependencies.md`)
- A MongoDB instance, local or Atlas

For the whole stack, including the AI engine:

- **Python 3.12**, **PostgreSQL 17** with pgvector, and **Redis** — or just Docker, which brings
  all three up for you: `docker compose up -d --build` (`docs/infra/docker.md`)

One configuration file for everything: the repository-root `.env`, copied from `.env.example`.
Compose, `npm run dev`, `uvicorn` and Vite all read it; there are no per-service `.env` files.

### Install dependencies

From the repository root, install both apps:

```bash
cd server && npm install
cd ../client && npm install
```

### Run locally

**Terminal 1 — API (default port 5002):**

```bash
cd server
npm run dev
```

**Terminal 2 — Web app (default Vite port 5173):**

```bash
cd client
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). API requests are proxied to `http://localhost:5002` unless you point the client at a remote API (see environment variables).

### Health check

```http
GET /api/health
```

Returns database connectivity and uptime.

### Production build (client)

```bash
cd client
npm run build
```

Serve the `client/dist` output behind your reverse proxy together with the Node API.

---

## Environment configuration

Configure secrets in the repository-root `.env` (never commit real credentials). Use placeholders in documentation and team onboarding.




---

## Learner-facing features

### Marketing and information

- **Home** (`/`) — Hero, key-stage discovery, subject highlights, video and landing sections.
- **About**, **How it works**, **For parents**, **For schools** — Marketing and trust content.
- **Pricing** (`/pricing`) — Subscription plans with Stripe Checkout integration.
- **Legal** — Privacy policy and terms and conditions.
- **Coming soon** (`/coming-soon`) — Placeholder for unreleased key stages and AI tools (EYFS, A Level, quiz generator, worksheet builder).

### Site-wide banners

- **Maintenance** and **coming soon** full-screen banners controlled from admin **Site Settings**.
- Implemented via `SiteBannerGate`; admin routes remain accessible when banners are active.

### Authentication

- **Sign up** (`/signup`) — Roles: student, teacher, parent.
- **Login** (`/login`) — Cookie-based session; supports `?next=` redirect after login.
- **Profile** (`/profile`) — Avatar, display name, streak, Skill Quest summary, leaderboard snippet, completed units, revision planner, gamification state.

### Skill Quest (core learning product)

Skill Quest is the structured learning journey: **year → subject → unit → topics → quizzes**.

| Route | Description |
|-------|-------------|
| `/skill-quest` | Standalone Skill Quest hub |
| `/packs?view=skillquest&keyStage=…&grade=…` | Embedded Skill Quest inside the Packs experience (primary navigation path from Resources menu) |
| `/skill-quest/topic/:id` | Topic lesson page (videos, slides, worksheets, overview image, unit quiz) |
| `/quiz/:id` | Unit/topic quiz attempt and results |

**Learner experience highlights:**

- Subject picker cards with Year 7 default artwork or **admin-uploaded subject images** (Content Manager).
- Unit list, topic progress (not started → learning → stronger → champion), resume/next topic.
- Final unit challenge / course quiz gating based on topic completion.
- Points, levels, trophies (including Year 7 Maths trophy assets), and **leaderboard** (`/leaderboard`).
- **Subscription guard** on premium Skill Quest routes (admins and owner accounts bypass).
- Navigation state preserved when returning from a topic (`subject`, `unit`, `grade` query params + local profile `lastActivity`).

### Study packs and resources

| Route | Description |
|-------|-------------|
| `/packs` | Browse by key stage / grade; Skill Quest view or pack grid |
| `/packs/:id` | Pack detail — units, resources by category (worksheets, videos, slides, flashcards, etc.) |
| `/subject` | Subject-centric resource browser with unit switching |

Study packs aggregate units, topics, quizzes, and **Resource** records managed in admin.

### Past papers

| Route | Description |
|-------|-------------|
| `/past-papers` | Public GCSE-focused past paper library with filters (board, year, series, subject) |
| | A Level surfaced as “Coming soon” in the UI |

Papers support exam paper, mark scheme, and walkthrough URLs. Sorting prefers newest exam years and series order (November → June → January).

### Quizzes

- Linked to units/topics via admin **Skill Quest** tooling.
- Questions support text, multiple choice, optional **images**, and **explanations** (shown on results).
- Attempts stored server-side; last attempt surfaced on topic pages.

### Revision planner

- Modal flow on profile: schedule Skill Quest or custom revision sessions.
- Plans stored in browser `localStorage` (`studentProfile`) with links back to topics.

### Mistake reporting

- Learners can report errors in worksheets, quizzes, slides, videos, and other resources.
- Reports appear in admin **Mistake Reports** for triage.

### Promotions

- Configurable promo card (video + CTAs) on pack views; admin **Promotions** and env fallbacks.

---

## Teacher tools: LessonStudio

LessonStudio (`/lesson-studio`, feature key `lesson-studio`) is a teacher's planning studio with its own app shell. It is for any signed-in account on a plan that includes it, the same gating as My Exam Planner. Full spec: [`docs/tools/lesson-studio.md`](docs/tools/lesson-studio.md).

| Part | What the teacher does |
|------|-----------------------|
| Today and My Teaching Profile | Set where they teach, the curriculum (National Curriculum from the Resource Hub, or any other by name), lesson length, paper size and layout once; see today's lessons and what needs planning |
| Class Profiles | Keep each class's attainment, learning needs, support groups and pupils (by code, never name); describe a class in words and let the AI organise it |
| My Timetable | Weekly blocks linked to classes, with day, week and list views; each lesson block shows whether it needs planning, is a draft, is ready or was taught |
| Lesson Planner | Three steps: class and goal, shape the lesson, review and teach. The AI writes the lesson, a second pass checks it, and any section can be edited or regenerated |
| My Lessons | Find, filter, duplicate, adapt for another class, archive and download every lesson |
| Templates | Download lessons in six built-in Word layouts or the school's own Word or PowerPoint file, filled by the AI and checked by the teacher before download |
| Schemes of Learning | Plan a term week by week, refine any week, and turn its lessons into planner drafts |
| Lesson Evaluations | Quick reflections after teaching; the ones the teacher opts in shape the next lessons planned for that class |

Standards the teacher or school supplies always come first. Anything the AI matches to a curriculum is marked *AI-suggested — check against your framework*.

---

## Admin features

Admin UI lives under `/admin/*` (separate login from learners).

| Area | Route | Capabilities |
|------|--------|----------------|
| **Dashboard** | `/admin/dashboard` | Metrics, users, resources, flashcards, past papers (legacy tabbed UI) |
| **Content Manager** | `/admin/content` | CRUD for key stages, grades, subjects, units, topics; topic video/overview/trophy uploads; **subject card image** upload |
| **Site settings** | `/admin/site-settings` | Maintenance / coming-soon banners; social links |
| **Past papers** | `/admin/past-papers` | Full past paper CRUD tied to content-manager grades/subjects |
| **Promotions** | `/admin/promos` | Promo content management |
| **Study packs** | `/admin/packs`, `/admin/manage-packs`, `/admin/packs/:id` | Create packs; attach units/topics/resources; pack manager |
| **Skill Quest** | `/admin/skill-quest` | Quiz authoring (questions, images, explanations) |
| **Skill Quest browser** | `/admin/skill-quest/browse` | Browse curriculum tree |
| **API keys** | `/admin/api-keys` | Issue keys for public `/api/v1` study materials API |
| **Mistake reports** | `/admin/mistake-reports` | Review learner-submitted issues |
| **Users** | Dashboard → Users tab | Create/edit users, roles, progress summaries |

Admin authentication uses the `admin_token` cookie (see `server/src/legacy/routes/admin.js`).

---

## Content model

Curriculum hierarchy (MongoDB):

```
KeyStage
  └── Grade (year)
        └── SchoolSubject (optional imageUrl for Skill Quest cards)
              └── Unit
                    └── Topic (videoUrl, overviewImageUrl, trophyImageUrl, embedded resources)
                          └── Quiz (optional, linked by topicId or unit)
```

Supporting entities:

- **StudyPack** — Marketing/aggregation bundle over grades, subjects, units, topics, resources, quizzes.
- **Resource** — Tagged files/links (often `topic:<id>` tags for Skill Quest topic pages).
- **SkillProgress** / **QuizAttempt** — Learner progress and quiz history.
- **PastPaper** — Exam metadata and document URLs.
- **FlashcardDeck** / **Flashcard** — Admin-managed decks (API + dashboard tabs).
- **Promo**, **SiteSettings**, **ApiKey**, **MistakeReport**, **Subscription**, **User**.

Subject keys are normalized in places via `server/utils/canonicalSubject.js` for resources and API responses.

---

## API overview

All JSON APIs are under `/api` unless noted.

| Prefix | Audience | Purpose |
|--------|----------|---------|
| `/api/auth/*` | Public / student | Register, login, logout, profile |
| `/api/skillquest/*` | Student | Subjects, skills/topics, progress, summary, leaderboard, quizzes, topic detail |
| `/api/quizzes/*` | Student | Quiz fetch and submission |
| `/api/study-packs` or pack routes in `studyPacks.js` | Mixed | Pack listing and detail |
| `/api/past-papers/*` | Public | Filters and paper listing |
| `/api/mistake-reports` | Student | Submit reports |
| `/api/subscription/*` | Student | Stripe checkout and status |
| `/api/stripe/webhook` | Stripe | Subscription lifecycle (raw body) |
| `/api/upload` | Admin | Multipart uploads → `server/uploads/{folder}/` |
| `/api/admin/*` | Admin | Content CRUD, users, metrics, flashcards, promos, reports |
| `/api/v1/*` | API key | External read-only study materials (`years`, `subjects`, `topics`, `study-materials`) |

Public Skill Quest subject list: `GET /api/skillquest/subjects?gradeId=…`

---

## Authentication and access control

- **Students** — `student_token` HTTP-only cookie; `studentAuth` middleware on protected routes.
- **Admins** — `admin_token` cookie; `adminAuth` on `/api/admin/*` and uploads.
- **Owner flag** — `User.isOwner` grants full product access without subscription (intended for internal team accounts created via controlled scripts).
- **Subscriptions** — `User.hasActiveSubscription`, plan type, optional single-subject scope (`maths` | `science`); enforced in UI via `SubscriptionGuard` and server-side where implemented.

Do not rely on default JWT secrets in production.

---

## File uploads and static assets

- Admin uploads: `POST /api/upload?folder=topics|subjects|files|…`
- Stored under `server/uploads/`; public URL pattern `/api/uploads/{folder}/{filename}`
- Client helper: `resolveAssetUrl()` in `client/src/utils/api.js` maps `/uploads/…` to `/api/uploads/…`
- Marketing and default Skill Quest art live in `client/public/images/`

---

## Subscriptions and billing

Plans (configured via Stripe price IDs):

- **One subject** (Maths or Science scope)
- **Full access**
- **Family access**

The pricing page also shows **Teacher** (£120 one-time) and **School** (£349 for four Pro Teacher licences) under those cards. Those licences are not Stripe Checkout yet — teacher signup and school enquiry.

Flow: Pricing page → Stripe Checkout → webhook updates user subscription fields → `/subscription/success` confirmation.

---

## Development notes

- **Key stages** — Centralized IDs and helpers in `client/src/utils/keyStages.js` (KS1, KS2, KS3, GCSE, etc.).
- **Client profile state** — Streaks, last activity, revision plans, unit progress, and gamification live in `localStorage` (`client/src/utils/profile.js`), merged with server progress for Skill Quest.
- **Caching** — GET requests in `api.js` use a short in-memory TTL; some endpoints pass `skipCache: true` after admin edits.
- **CSRF** — Token endpoint at `/api/csrf-token`; many routes currently operate without CSRF on mutations (see server comments).

---

## Security

- Never commit `.env`, database credentials, or Stripe keys.
- Create initial admin/owner accounts with `npm run bootstrap` (never commit credentials; see docs/server/README.md).
- Rotate `JWT_SECRET` and Stripe secrets if exposed.
- Run the API behind HTTPS in production; `trust proxy` is enabled for reverse proxies.
- Review uploaded file types and sizes; uploads require admin authentication.

---

## Contributing

Work follows the process in [CONTRIBUTING.md](CONTRIBUTING.md): every change starts from a GitHub issue, lives on a `feat|fix|chore/<issue#>-<slug>` branch from `dev`, uses one-line commits, and merges through a reviewed PR with green CI. Architecture, decisions, service guides, tool specs and the sprint roadmap are in [docs/](docs/README.md).

## Support and contribution

For internal development questions, refer to **CLAUDE.md** for architecture conventions and safe change patterns. For product or licensing enquiries, contact the Resourceful Learning team through official channels listed on the live site.
