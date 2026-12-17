# LessonStudio

*Plan better. Teach better.* Feature key: `lesson-studio`. Page: `/lesson-studio`. Milestone **LessonStudio**, issues #1234 to #1241. Built to the client's Google Slides designs ("2 tools", slides 11 to 43).

## What it is

A teacher's planning studio with its own app shell. A teacher sets up a **teaching profile** once (where they teach, which curriculum, lesson length, paper size, planning layout). Then they keep their **classes** and **timetable**, plan lessons with the **AI planner**, find them again in **My Lessons**, export them in their **school's own Word or PowerPoint template**, build **schemes of learning** and record **evaluations** after teaching.

| Part | Path | Issue |
|------|------|-------|
| Shell, Today, My Teaching Profile | `/lesson-studio`, `/lesson-studio/profile` | #1234 |
| Classes and class profiles | `/lesson-studio/classes` | #1235 |
| Timetable | `/lesson-studio/timetable` | #1236 |
| AI lesson planner | `/lesson-studio/plan` | #1237 |
| My Lessons | `/lesson-studio/lessons` | #1238 |
| School templates (Word, PowerPoint) | `/lesson-studio/templates` | #1239 |
| Schemes of learning | `/lesson-studio/schemes` | #1240 |
| My Schemes of Learning | `/lesson-studio/my-schemes` | #1261 |
| Evaluations | `/lesson-studio/evaluations` | #1241 |

## Who it is for

Anyone signed in on a plan that includes it, whatever their role, the same rule as My Exam Planner. The plans are `FULL_ACCESS` plus `teacher-individual` (`server/src/core/features/catalogue.ts`). The Teacher plan is added by name because `FULL_ACCESS` is the learner set and does not include it.

- Signed out: the client route sends the visitor to sign in (`RequireAuth`), and the API answers 401.
- Signed in without such a plan: the client shows the plan prompt (`RequirePlan`, applied by `buildRoutes`), and the API answers 402.
- Flag off: the API answers 404 and the page shows *Coming soon*.

## Curriculum

Two kinds, chosen on My Teaching Profile:

| Kind | Where subjects, units and topics come from |
|------|---------------------------------------------|
| `hub`: National Curriculum (England) | The Resource Hub mirror (`/api/curriculum`, `core/curriculum`), as for every new tool (ADR-0002). The teacher can still type a subject, unit or topic the curriculum does not list (#1260): LessonStudio is used beyond it, for example for Art |
| `other`: any curriculum the teacher names (US Common Core, UAE MoE, IB, Cambridge International, …) | The teacher types the subject and topic. The AI aligns the lesson to the named curriculum. Any standard it suggests is marked **AI-suggested, check against your framework**. Standards the teacher or school supplies always come first. |

This is a deliberate, scoped exception to rule 10 of `CLAUDE.md`: the hub only holds the English National Curriculum, so other curricula are named rather than mirrored, and nothing is stored as a curriculum table.

## How the parts connect

A teacher sets things up once, and every later step reuses them:

1. **My Teaching Profile** gives every class its default curriculum, lesson length, paper size and planning layout.
2. **Class Profiles** carry the attainment, needs, support groups and pupil codes. Every AI call for that class is told them (`contextFor`).
3. **My Timetable** links weekly blocks to classes. A lesson block's status is the status of the lesson planned for that slot and date. *Plan lesson* in the panel opens the planner already tied to the class, slot and date.
4. **Lesson Planner** writes the lesson in three steps. The result is a lesson in **My Lessons**, where it can be duplicated, adapted for another class or downloaded.
5. **Templates** decide what a download looks like: a built-in layout or the school's own file.
6. **Schemes of Learning** plan a term for a class. *Plan lesson* on any week makes a planner draft with its topic and goal filled.
7. **Lesson Evaluations** close the loop. A reflection marks the lesson taught, and if the teacher opts in, it is added to the context of the next lessons and schemes planned for that class.

**Data** (MongoDB, all keyed by the teacher's user id, `ownerId`):

| Collection | What it holds |
|------------|---------------|
| `lesson_studio_profiles` | the teaching profile |
| `lesson_studio_classes` | class profiles |
| `lesson_studio_slots` | timetable blocks |
| `lesson_studio_day_layouts` | each teacher's school day: days, times, lessons, breaks and lunch (#1268) |
| `lesson_studio_lessons` | lessons with their plan, quality notes, generation state, scheme link and reflection |
| `lesson_studio_templates` | uploaded templates and their slots |
| `lesson_studio_sol_templates` | each teacher's own Word SOL templates: the file, its week table and what fills each column (#1267) |
| `lesson_studio_school_settings` | a school's default templates: Word and slides (#1319) |
| `lesson_studio_schemes` | schemes of learning |

In PostgreSQL, LessonStudio only adds the engine's `engine_jobs` (lesson generation) and `llm_calls` (cost ledger) rows. Curriculum is read from the Resource Hub mirror.

## How it looks

LessonStudio draws its own shell rather than the site's learner shell. The feature registers one route, `/lesson-studio/*`, with `layout: 'standalone'` (`client/src/features/types.ts`). `App.tsx` mounts standalone routes inside `RequireAuth` only, and the studio nests its own pages (`LessonStudioApp.tsx`).

- **Desktop (1024px and up):** a dark sidebar with the logo, the workspace (school name, or *Private teaching workspace*), the menu groups and the teacher at the foot. The menu (#1267) is Today; **Teaching**: Class Profiles, My Timetable, Lesson Evaluations; **Planning**: Lesson Planner, My Lessons, Schemes of Learning, My Schemes of Learning; **Resources**: Templates. Teachers start from their classes and timetable, so Teaching comes first. The phone tab bar keeps Home, Plan, Timetable, Classes (`TAB_ORDER` in `shell/nav.tsx`). A top bar links back to Resourceful Learning.
- **Tablet (768 to 1023px):** the sidebar becomes a drawer opened from the menu button.
- **Phone (under 768px):** a bottom tab bar with the main pages plus **More**, which opens the same drawer. The drawer closes on Escape and when the page changes.

Styles are CSS Modules with the studio's own palette on `.studio` (`styles/studio.module.css`): purple primary actions, a navy sidebar, subject colours (`subjectLook.ts`, which gives the same subject the same colour everywhere). Shared pieces are in `kit.tsx`: buttons, cards, status chips, tabs, toggle chips, dialogs and the *AI-suggested* badge. Plain helpers are in `lib.ts`.

### Today

`GET /api/lesson-studio/today` gives the greeting name and the day's figures:

- lessons today;
- ready to teach, as *n of m*;
- needs planning;
- lessons this week;
- the week's progress, as *ready of total*.

Each lesson in the *My Timetable* card is a link to its planning page (#1285): the saved lesson, or a new plan for that class, slot and date (`planPathOf` in `timetableGrid.ts`, the same address as the timetable's *Plan lesson*). Breaks and lunch are not links.

Until the profile is saved, a notice asks the teacher to set it up. The figures fill in as the timetable and lessons arrive (#1236, #1238). "Today" is the teacher's own date in the profile's time zone.

### My Teaching Profile

One per teacher (`lesson_studio_profiles`, unique `ownerId`). The fields are:

- school or workspace name;
- country and time zone;
- paper size, A4 or US Letter;
- curriculum kind and name;
- default lesson length, 20 to 180 minutes;
- default planning layout: quick, standard or detailed;
- default template (#1239).

Saving `hub` always stores the hub's curriculum name. Saving `other` needs a name.

### Class Profiles

Design slides 28 to 32. A teacher sets a class up once and every lesson planned for it is shaped around it. Classes are kept in `lesson_studio_classes`, one document per class, scoped to the teacher (`ownerId`). Another account asking for a class gets 404, never 403, so it cannot tell the class exists.

- **List** (`/lesson-studio/classes`): tabs *My classes*, *All* and *Archived*, sorted A–Z (numbers in order, so Year 9 comes before Year 10), Z–A or recently updated. Each card shows pupils, lesson length, attainment and up to three needs.
- **Add or edit** (`/lesson-studio/classes/new`, `/lesson-studio/classes/:id/edit`): three steps.
  1. *Class details*: name, subject, year group, pupil count and lesson length. Both numbers can be cleared and retyped (`components/WholeNumberInput.tsx`); a blank pupil count saves as 0, or as the number of pupils listed (#1301). The curriculum and lesson length come from the teaching profile. For a `hub` profile, year groups are a list from the Resource Hub mirror. The subject is a pick-or-type list (`components/PickOrType.tsx`): open it to choose a Hub subject, or type any subject and press Enter (or leave the field) to use it. For any other curriculum the year group is typed and the subject list is empty, so the subject is typed the same way.
  2. *Learning profile*: overall attainment (*Working towards target*, *Mixed ability group*, *Top set*, *At expected*; #1285 renamed the labels and kept the stored keys `working-towards`, `mixed`, `greater-depth`, `expected`), learning needs as chips under a *Needs within the class* heading, plus any the teacher adds, and what the class has already learned. Text boxes have a dictate button where the browser supports speech recognition (`hooks/useSpeech.ts`); the button is not drawn where it is not supported.
  3. *Individual support*: support groups (name and how the teacher supports them), and pupils by code with group ticks and a short note. A pasted list is accepted, one code per line or separated by commas.
- **Class page** (`/lesson-studio/classes/:id`): tabs *Overview*, *Pupils*, *Support Groups* and *Lesson History* (filled by #1238), with Edit, Archive or Restore, and Delete behind a confirmation.

**Pupils are codes, never names.** A code is letters and digits, up to 12 characters, with no spaces (`PUPIL_CODE`, the same rule on client and server). A pasted name is refused, not stored. The server rejects a code listed twice, drops group ticks for groups the class does not have, and counts at least the pupils listed.

**Describe your class** (slide 31b). The teacher types or dictates notes and the engine sorts them into suggestions: attainment, needs, prior learning, support groups and pupils. Each suggestion carries the teacher's own words as `quote`. The teacher ticks what is right and *Add ticked to profile* puts only those into the form. The engine keeps a suggestion only when its quote appears in the notes (case, spacing, punctuation and curly quotes ignored), a need is one of the offered options, an attainment is one of the four values, and a pupil code is written in the notes. So the AI organises what the teacher said and never invents a diagnosis, label or name.

- **Checks before saving** (#1301). `classProblems` in `lib.ts` mirrors the server's class rules and reports each problem on the wizard step that holds the field ("Support group 1: give it a name, or remove it."). If the server still refuses, `errorText` turns its `VALIDATION_ERROR` issues into the same kind of sentence ("Learning need 4: keep it to 40 characters or fewer."), never "Request validation failed"; this applies on every LessonStudio page.

### My Timetable

Design slides 25 to 27. A timetable is a set of recurring **slots** (`lesson_studio_slots`). Each slot has a kind (lesson, planning time, lunch, meeting, other), an ISO weekday (1 is Monday), how it repeats (`weekly` on its day, or `daily` on every school day, #1268), start and end times, and optional room and period. A slot can also have first and last dates, for example to limit it to a term. A lesson slot belongs to one of the teacher's classes and takes the class's subject unless the teacher changes it. Deleting a class removes its slots.

**Timetable layout (#1268).** The school's tester asked to set up the school day first. The *Timetable layout* button (beside *Add to timetable*, and the empty state's *Set up your school day*) opens a dialog: when the day starts and ends, the school days, the number of lessons and their length, whether that is the same every day or differs by day (`pattern: 'varies'` with a number of lessons per day), and up to six breaks and lunches, each with a start and a length. A preview lists the day as the timetable will draw it and warns when the lessons run past the end of the day. One layout per teacher (`lesson_studio_day_layouts`, `GET` / `PUT /day-layout`). The periods are worked out in the client (`dayPeriods` in `timetableGrid.ts`): lessons follow each other from the start, and a break or lunch sits at its own time, before the first lesson that would run into it.

With a layout the week grid shows even before any block is added. Each period start is a row (labelled P1, P2 …), an empty period looks blank but is still a button: clicking it (or hovering, which shows *+ Add*) opens *Add to timetable* with that day, period and times, and a break or lunch with nothing on it is one band across the week. The layout's days decide the weekend columns and the days a daily block runs on (Monday to Friday without a layout).

`GET /timetable?from=&to=` expands the slots into dated **occurrences**, keyed `slotId:date`, for up to six weeks. A lesson occurrence's status comes from the lesson planned for that slot and date: *Needs planning* until there is one, then *Draft*, *Ready* or *Taught* (#1237). Non-lesson blocks have no status.

- **Week** view (desktop and tablet): a table whose rows are the times the week's blocks start and end. A block spans its rows with `rowSpan`, so it covers exactly its time with no inline positioning, and blocks that overlap share a cell. The weekend columns appear only when something is on them. In the current week the time now is one more row edge, drawn as the red *Now* line.
- **Week on a phone** (under 768px): day chips and one day's list (slide 26).
- **Day** view: one day's list, with the *Now* line between what has happened and what is next.
- **List** view: the week's days that have something, in order.
- *Today*, previous and next move by a day or a week, and the range is announced to screen readers.
- Choosing a block opens the **details panel** (a bottom sheet under 1024px): when, subject, room, period, how it repeats, *View class*, *Edit details* and *Remove from timetable*. *View class* opens the class page with a *My Timetable* back link to the same view, week and open block (`?view=&date=&open=` on the timetable address). Removing a slot removes it from every week and unlinks (does not delete) the lessons planned for it. A lesson block also shows its planning action: *Plan lesson* when nothing is planned, *Continue planning* for a draft, *Teach lesson* and *View lesson* when it is ready, *View lesson* once taught. A written lesson (ready or taught) also has *Record evaluation*, which opens the quick reflection (see Lesson Evaluations).
- **Each lesson block** (#1285) reads *Subject · Class*, then the times and room, and a plan pill: white *Needs planning* (or *Draft*) until it is planned, green *Ready* (or *Taught*) once it is.
- **Colours** (#1285): lessons take their subject's colour. The *Colours* button opens the *Timetable colours* panel in place of the details panel: colour by *Class*, *Subject* or *Single lesson* (one slot), pick a colour (eight) and a shade (light, soft, bold). The grid previews each change; *Save colours* keeps them, closing puts them back, *Reset to default* returns to subject colours. One lesson beats its class, and a class beats its subject (`colourOf` in `timetableColours.ts`). Choices are kept in this browser (`localStorage` key `lessonStudio:timetableColours`), not on the server.
- Blocks that overlap in one cell sit side by side in a grid (`.cluster`), so a clash stays readable.
- **Add to timetable**: a dialog with the kind, the class (lessons) or a name (other blocks), subject, room, how it repeats (*Every Thursday* or *Every school day*; a daily block has no day), day, period, start and end. With a layout the period is a list of that day's periods, and choosing one fills in its times. The end defaults to the start plus the class's lesson length. Changing the start moves the end with it, keeping the block's length (`endAfterMove` in `timetableGrid.ts`); with no length yet the lesson length is used. The end can still be changed for a longer or shorter block.

Today reads the same occurrences. Lessons today, ready to teach, needs planning and lessons this week are counted from the current week (Monday to Sunday) in the profile's time zone, and the *My Timetable* card lists today's blocks.

### Lesson Planner

Design slides 8 to 15. A lesson (`lesson_studio_lessons`) belongs to the teacher and one of their classes, and optionally to a timetable slot and date. Its status is *Draft*, then *Ready* (the teacher marks it ready to teach), then *Taught*. The class page's **Lesson History** tab lists the class's lessons, and deleting a class deletes its lessons.

- **Start** (`/lesson-studio/plan`): from the timetable (`?classId=&slotId=&date=`) a draft is created at once and opened; otherwise the teacher picks a class (or is sent to add one first). The draft opens at `/lesson-studio/lessons/:id/plan`.
- **Autosave.** Every field saves 0.8 s after the teacher stops typing (`PATCH /lessons/:id`) and again when they leave; the header shows *Saving…* / *All changes saved*. Typed text is never overwritten by a save that comes back late.
- **What you'll get** (#1304): Class & Goal has three cards, *Word document*, *PowerPoint slides* and *PDF* (`components/FormatPicker.tsx`). The choice is saved on the lesson (`outputFormat`, default `docx`), and the download dialog opens on it. The teacher can still pick another format there.
- **Guide** (#1304): `/lesson-studio/guide` (Resources → *Guide*, `pages/GuidePage.tsx`) walks a new teacher through the seven steps: add a class, Class & Goal (with the file choice), Shape, Review & Teach, Download, Teach view and reflections. Each step links to its page, and Class & Goal links to the guide.
- **Step 1, Class & Goal.** *Unit* and *Topic* are pick-or-type lists (#1260). For a UK hub class they list the Hub units for the subject, key stage and year, then the chosen unit's topics. The teacher can type their own unit or topic instead and press Enter. A typed unit drops a Hub topic from the old unit, but keeps a typed topic. With no Hub units (another curriculum, or a subject the Hub does not have), both are typed, and the unit is optional. The lesson keeps `unit` and `hubUnitId` as well as `topic` and `hubTopicId`. The unit reaches every planner prompt as `UNIT:`, only when there is one. The lesson length starts from the class. The learning goal is typed or dictated; *Get a suggestion* (empty goal) or *Improve my goal* asks the engine for three measurable goals, each with *Use this*. The teacher's own standards always come first. Standards the AI suggests are shown under *AI-suggested — check against your framework* and are added only after *I’ve checked it — add*. The class card shows what the profile gives the AI (attainment, needs, support groups, pupils). The step needs a topic and a goal.
- **Step 2, Shape the Lesson.** Parts (starter, main, plenary, plus any *Add an activity*), each with a title, minutes and the teacher's own ideas (typed or dictated). A timing note says how many minutes are left or over. Chips choose resources, differentiation and assessment, and *Anything else?* takes free instructions. *Shape my lesson* returns the parts fleshed out in the teacher's order and timed to fill the lesson, with key vocabulary, likely misconceptions and *Suggestions to strengthen it*. The step needs every part titled and the minutes to add up.
  - **Detail for this part** (#1269), on each main part:
    - *Length (words)* (#1302): a target up to 5,000 words. Blank means the AI writes the full detail the part needs, with no number to stop at.
    - *Timed breakdown*: every 10 minutes (the default for a long main part), every 5 minutes, minute by minute, or none.
    - Both are saved on the section (`words`, `breakdown`) and sent to shaping and to writing. Where a part comes back as timed lines, the shaped lesson, the review tabs and the Teach view show one row per chunk with its time in bold (`components/TimedText.tsx`). The engine turns them into *DETAIL THE TEACHER ASKED FOR*: each part's minutes in the lesson, the fewest words, and the exact chunk ranges ("10–20 min, 20–30 min, …"). The shaped activity, the lesson's *Teacher* and *Pupils* text and its script then have one line per chunk, each starting with its time range.
    - The teacher's *Anything else?* instructions are requirements too. The quality check treats a part that falls short as a major issue and never shortens requested detail.
    - A part and its script hold up to 6,000 characters (the old cut was 1,200), so a detailed lesson can run over two pages in Word.
- **Step 3, Review & Teach.** *Create my lesson* starts a generation job. Progress streams over SSE (`GET /lessons/:id/events`, polling as a fallback) and the job keeps running if the teacher leaves the page. The engine writes the lesson, then a second **quality check** pass reviews accuracy, timings, fit for the class, pupil names and invented references, and corrects the plan. Its corrections are listed, collapsed, under *Checked before you saw it*. The lesson shows in tabs (Lesson Overview, Teacher Script, Pupil Activities, Resources, Assessment). Each tab can be edited by hand or **regenerated** with an optional note (*What should change in …?*); only that section changes. *Mark ready to teach* sets the status to Ready. Beside it (#1285): *Template view* shows the lesson in a template without downloading it (see My Lessons), and *Save draft* (*Save* once the lesson is ready) saves anything still waiting and confirms. Each tab also has *Dictate improvement* where the browser supports speech: it opens the regenerate note already listening, so the teacher can say what should change.
- **Teach view** (`?teach=1`, from *Teach lesson* in the timetable; the lesson page has no button for it, #1316): the goal, then one part at a time with what the teacher does, what pupils do and the check for understanding, *Previous part* / *Next part*, and *Mark as taught*.

Pupils are referred to by code only, never by name, in every prompt and output.

### My Lessons

Design slides 23 and 24, at `/lesson-studio/lessons` (*My Lessons* in the Planning nav). Every lesson the teacher has planned, loaded once (`view=all`) and filtered in the browser, so the tab counts always match what is shown.

- **Filters**: search (title, topic, class or subject), subject, year group, class, and sort (recently updated, lesson date with timetabled lessons first, title A–Z). *Clear filters* appears when nothing matches.
- **Tabs**: All, Drafts, Ready to Teach, Taught, Favourites and Archived, each with its count. Archived lessons only show under Archived.
- **Each row**: a favourite star, the subject tile, title (opens the planner), topic and length, class, date (or *Not scheduled*), status and when it was last updated.
- **Lesson page actions** (#1303): Review & Teach has the same actions as the row menu, so the teacher need not go back to the table: *Template view*, *Save*, *Download*, and *More actions* with *Duplicate* (opens the copy), *Adapt for another class* (opens the adapted draft), *Record teaching feedback*, favourites, *Archive* / *Restore* and *Delete* (back to My Lessons). Pending edits are saved first (`components/LessonPageActions.tsx`; the Adapt and Delete dialogs are shared with My Lessons in `components/LessonDialogs.tsx`).
- **Row menu**: *Edit* (the planner), *Duplicate* (a draft copy called "… (copy)", not linked to the timetable), *Adapt for another class*, *Template view*, *Download*, *Record teaching feedback* (or *Edit teaching feedback* once recorded), *Add to* / *Remove from favourites*, *Archive* / *Restore*, and *Delete* after a confirmation that says it cannot be undone. Adapting, downloading and teaching feedback appear once the lesson has been written.
- **Adapt for another class**: the teacher picks one of their other classes. The engine re-plans the whole lesson for that class's profile (attainment, needs, support groups, prior learning and lesson length), keeping the topic, goal and structure. The result is a new draft for that class, opened at Review & Teach; the original is unchanged.
- **Template view** (#1285, #1303): the lesson on the page in any of the teacher's templates, the default first, **as the actual Word file**. The page fetches the same .docx the download saves (`GET /lessons/:id/download?layout=` for a built-in layout; for a school Word template, `POST /lessons/:id/fill` then `POST /lessons/:id/export`) and draws it with `docx-preview` (`components/WordPreview.tsx`, loaded only when a file is shown): fonts, colours, tables, headers and pictures as Word lays them out. *Download this Word file* saves that same file, and the teacher can keep reading it on the site, so nothing needs opening from the Downloads folder. A PowerPoint template shows the words for each slide, and *Download* opens the download dialog.
- **Download**: two steps (#1303). *Step 1 of 2*: choose the template, the teacher's default first (see Templates), then *Next: check the file*. *Step 2 of 2*: the very Word file, drawn as in Template view, then *Download Word file* (or *Choose another*). A school template's step 2 is the fill-and-check form. A built-in layout is a .docx built from the saved lesson with no AI call. It holds the lesson details, objectives, success criteria, vocabulary, standards (AI-suggested ones marked), the timed sequence as a table, the teacher script, activities, resources, differentiation and assessment with answers, shaped by the layout, on the profile's paper size (A4 or Letter). A school template is filled and checked first.
- **On a phone** each lesson is a card, the filter labels are read only by screen readers, and the tabs scroll sideways.

### Templates

Design slides 33 and 37–39, at `/lesson-studio/templates` (*Templates* in the Resources nav). A teacher downloads lessons in one of six built-in Word layouts or in their school's own Word or PowerPoint file. LessonStudio fills that file and keeps its logos, fonts, colours, tables, pictures and fixed text.

- **Built-in templates** (Word, built by `document.py`, no AI call). Each has its own shape:

  | Id | Name | Distinctive part |
  |----|------|------------------|
  | `builtin:quick-daily` | Quick Daily Plan | One compact "The lesson" table |
  | `builtin:detailed` | Detailed Teaching Plan (the platform default) | The full plan with the teacher script |
  | `builtin:guided-mentoring` | Guided Planning & Mentoring | A "Planning and mentoring" table with space to write |
  | `builtin:adaptive` | Adaptive Teaching Plan | "Knowing the learners" (the class profile) up front |
  | `builtin:enquiry-discussion` | Practical, Enquiry & Discussion | An enquiry question and discussion prompts |
  | `builtin:lesson-sequence` | Lesson Sequence Plan | Learning episodes and "Across the sequence" |

- **Four sections** (#1267, after #1262's two):
  - *Lesson plan templates*: the built-in layouts.
  - *My lesson templates*: the teacher's uploads, then *Shared by your school*.
  - *Scheme of learning templates*: the three scheme layouts (see Schemes of Learning), each with *Plan a scheme with this* (`/lesson-studio/schemes/new?layout=`).
  - *My SOL templates*: the teacher's own Word schemes of learning (below).
- **My SOL templates** (#1267). The teacher uploads the Word file their school writes schemes in (.docx only, up to 10 MB). The engine finds the week-by-week table and matches each column by its heading, with no AI call (`sol.py`): week, dates, unit, topic, objective, lessons, assessment, support and standards. Each field goes to its first matching column; a column nothing matches stays empty. A file with no table of at least two matching columns is refused with a message saying what is needed. Each upload lists its columns ("Learning objective → Objective", "Notes · stays empty") and has *Preview* (its text in order, and *Download the file*) and *Delete*.
- **Previews** (#1262). Each built-in card names its sections (`sections` on `BUILT_INS`, matching `LAYOUTS` in `document.py`), and *Preview* shows the layout filled with the sample lesson. *Preview* on an upload shows its text in order: headings, lines, tables, slides and speaker notes. Fonts, colours and pictures stay in the file, and *Download the file* gives the original back.
- **Example plan** (optional, #1262). On *Check the parts* and *See a sample*, the owner can add a lesson the school already filled in with the template. The engine reads it to text (`read-example`, at most 12,000 characters), and the server keeps only that text (`example` on the template). Every fill then sends it, and the model matches its standard (how much each section says, and how it is set out) without copying its content. With an example, a Word template's fields may hold up to 2,000 characters, because Word boxes grow with their text. A large Word box (one the engine gave 1,200 characters) holds up to 4,000 with or without an example, room for a whole timed main part (#1269). Slide boxes keep their limits. The card shows the file name, how much was read and the start of the text, with *Replace* and *Remove example*.
- **Which template a download uses.** First the teacher's own choice (`defaultTemplateId` on the profile), then the school's default, then `builtin:detailed`. The choice is skipped if it is a draft or no longer visible.
- **Two defaults** (#1319): Word and PDF use the Word default above; slides use the slides default (`defaultSlidesTemplateId` on the profile, then the school's, else LessonStudio slides). Choosing a PowerPoint template sets only the slides default, and a Word template or built-in layout only the Word one. A deck saved as the Word default before #1319 is read as the slides default and moves there when chosen again. On *Templates*, each row shows *Your Word default* or *Your slides default*. *Use LessonStudio slides instead* (`templateId: builtin:slides`) clears the slides default. A draft's *Use as default* opens *Check*: saving the check (with *Use it whenever I download slides* ticked) makes it ready and the default. The download dialog opens each format on its own default.
- **Upload my template** (`/lesson-studio/templates/new`) has four steps:
  1. **Upload.** One .docx or .pptx file, at most 10 MB. The server checks the extension, the MIME type and the `PK` zip signature.
  2. **Check the parts.** Every piece of text (paragraphs, table cells, shapes, empty placeholders) is a *slot*, and the AI reads them all at once (`analyse-template@1`). It first decides whether the file is a blank template or a finished lesson. Then each slot is one of three things:
     - *Fill from lesson*, with a field such as Learning objectives, Starter, Timing or Teacher;
     - *Keep as is*, for routines, prayers, links and headings;
     - *Leave blank*.

     Code rules correct the model:
     - "5 min" style text is always a Timing.
     - A `[placeholder]` is always filled. When the AI was unsure it is flagged **Check**.
     - A lesson detail or a label ending in ":" is filled, never emptied.
     - Text repeated on several slides (an objective strip) is one row, edited once.

     A fill writes in one of three ways: it *replaces* the text, *writes below it* (guidance prompts stay above the answer), or *writes after the label* ("Date: 9 December 2026"). Going on to the sample confirms what the AI flagged.
  3. **See a sample.** The template is filled from a lesson the teacher picks, or their latest written lesson. A teacher with none gets a built-in sample lesson. The page shows *Part · Original · Sample* side by side, any issues, and *Download sample*.
  4. **Save & reuse.** Choose a name, then optionally *Use it whenever I download a lesson*. A `school_admin` can also *Share it with the teachers in my school* and *Make it my school's default*.
- **School templates.** A template shared by a school admin is visible to the teachers that admin linked in the School Hub (`schoolteachers`, #540), and only once it is ready. Teachers can use it and preview a sample, but only the owner can edit or delete it. A teacher's own default still wins over the school's. Everyone's engine `schoolId` is still `"default"`, so it is not used for sharing.
- **Filling** (`fill-template@2`; version 2 adds the example plan, #1262):
  - Code writes the lesson details: title, subject, class, year, teacher (the account's name), school, date ("9 December 2026"), length, period and pupil count.
  - The model writes only the teaching parts, from the saved plan, never from the template's old text. Each repeated group is written once and copied to every slide.
  - In a Word plan, code also writes the overview's lists (#1317): every learning objective, success criterion and key word, and the prior learning, one per line. Several boxes of one kind take an item each, and the last takes the rest. Slides keep the AI's choice, as their boxes are small.
  - A Word box grows with its text, so it may hold up to 4,000 characters (`DOCX_ROOM`), whatever limit was read from the file. Version 4 of the prompt carries every item, and each timed part with its check for understanding.
  - Standards: the teacher's own come first. Otherwise the plan's standards are used and marked **AI-suggested — check against your framework**.
  - A link the lesson does not contain is removed, with "add the link yourself".
  - Text longer than the box is shortened at a word, with a note.
  - A detail the lesson lacks is left blank, with "Date is blank: the lesson has no date".
  - A *repeatable* slide (for example "You do") may be copied up to three times for a longer sequence. Copies are placed after the original and keep its pictures and background.
- **Downloading** (My Lessons → *Download*): a dialog lists the built-in and ready templates with the default pre-selected.
  - A built-in layout downloads at once (`?layout=`).
  - A school template is filled first. The teacher then checks and edits every part (AI-suggested standards are marked) and downloads the Word or PowerPoint file. The edits go into the file only; the lesson is unchanged.
- Uploaded files are stored in MongoDB (`lesson_studio_templates.file`, never sent to the browser). School defaults are stored in `lesson_studio_school_settings`.

### Schemes of Learning

Design slide 22, at `/lesson-studio/schemes` (*Schemes of Learning* in the Planning nav). Saved schemes have their own page and menu item, *My Schemes of Learning* (`/lesson-studio/my-schemes`, #1261). A teacher plans a term for one class week by week, refines it, then turns any week's lessons into Lesson Planner drafts.

- **Schemes of Learning** shows the three starting layouts, *Plan new SOL*, a link to *My Schemes of Learning* and *How it works*.
- **My Schemes of Learning** lists the teacher's schemes with Current and Archived tabs ("3 of 12 lessons planned" for each). A scheme's back link, and deleting a scheme, return here.
- **Layouts** (`SCHEME_LAYOUTS` in `schemesLib.ts` and `prompts.SCHEME_LAYOUTS`):
  - *Term Overview*: each week's unit, focus, objective, lessons and assessment.
  - *Weekly Learning Sequence*: lessons that build step by step, with retrieval each week.
  - *Inclusive Learning Plan*: support and adaptations every week for the class's needs and support groups.
- **Plan new SOL** has three steps (`/lesson-studio/schemes/new`, `?layout=` skips the first):
  1. **Choose a layout.**
  2. **Add details**:
     - the class;
     - a title;
     - the units in teaching order. For a class on the National Curriculum (England) they are picked from the Resource Hub: subject by name, then its units for the key stage and year, with each unit's topics ticked. For any other curriculum, or with *Type my own units*, the teacher types one unit per line with topics after a colon ("Forces: Balanced forces; Friction");
     - weeks (1–20) and lessons per week (1–7);
     - an optional start date, which dates each week ("w/c 4 Jan");
     - notes;
     - the teacher's own standards. Units, notes and standards each have *Dictate* where the browser supports speech (#1320);
     - **table headings** (#1320). Every school's scheme is a little different, so the teacher keeps *LessonStudio headings for this layout*, or chooses *My own headings* (started from the layout's) or *Headings from* one of their SOL templates. Each heading (up to 12) has a name, what it holds (week number, dates, unit, focus, objective, lessons, assessment, support, standards, or *Its own text (the AI writes it)*) and, for text, about how many words a week (up to 300; empty: the AI judges). A school's "Task" or "Going for Gold" column becomes its own text, written for every week.
  3. **Generate**: a summary, then *Generate scheme*. The draft is saved first, so a failed generation leaves it on its page with *Generate weeks*.
- **The scheme page** (`/lesson-studio/schemes/:id`) shows the overview and a table of weeks: week (and date), unit and focus, support, objective with standards, lessons and assessment. With the teacher's own headings the table uses them instead, in their order after the week, with *Lessons* added when none of them holds the lessons (so each can still be planned). Standards the AI matched are marked *AI-suggested*; the teacher's own come first.
  - *Edit* opens the week's text (unit, focus, objective, one lesson per line, assessment, support, and a box for each heading of the teacher's own).
  - *Regenerate* rewrites that week with an optional request ("more practical work"); the other weeks are sent as context and stay unchanged.
  - *Plan lesson* on any lesson makes a Lesson Planner draft for the class: the lesson title as its topic, the week's objective as its goal, the scheme's own standards, the class's length and default sections, and the Hub topic id when the week's focus is a Hub topic. It opens the planner. A planned lesson shows its status chip instead, which opens it; asking again returns the same lesson. A lesson deleted in My Lessons frees its place.
  - *Mark as ready* (needs weeks), *Regenerate all weeks*, *Archive* / *Restore* and *Delete* (planned lessons stay).
  - *Download* (#1267, once the weeks are planned) makes a Word file:
    - in the **standard layout**: a landscape table, a row a week, with week and dates, unit and topic, objective, lessons, assessment, and support and standards, under the title, the class details and the overview;
    - or in one of the teacher's **SOL templates**: one row per week in the school's own table, keeping its heading rows and the first body row's formatting. Example rows are replaced. With no dates column, the week column carries the dates. Where the scheme kept a heading of the template, the teacher's choice of what it holds wins, and an own-text heading is filled with the week's text under it (matched by heading). The dialog opens on the template the headings came from.
    - With the teacher's own headings, the standard layout uses them too.
- Stored in `lesson_studio_schemes` (`schemeModel.ts`). Each week keeps `lessonIds` alongside its `lessons`; the lesson keeps `schemeId` and `schemeWeek`. Deleting a class deletes its schemes.

### Lesson Evaluations

Design slides 34 and 35, at `/lesson-studio/evaluations` (*Lesson Evaluations* in the Teaching nav). Quick reflections after teaching, which the teacher can let shape the next lessons planned for that class.

- **Tabs**: *Awaiting Reflection* (taught lessons with no reflection, newest teaching first) and *Previous Reflections* (newest reflection first), each with its count. A search box (class, lesson or subject) and a class filter apply to both. Archived lessons are left out.
- **Each row**: the subject tile, the lesson (opens the planner), class and date taught. A reflection also shows its outcome chip, its "next time" points, the start of its notes and *Used when planning this class* when opted in. *Quick reflection* or *Edit* opens the form.
- **Quick reflection** (the same dialog from this page, the timetable panel's *Record evaluation* and My Lessons' *Record teaching feedback*):
  - *Was the learning goal achieved?* Achieved, Mostly, Needs revisiting or Not assessed (required);
  - *Next time* chips (`NEXT_TIME` in `evaluationsLib.ts`: more worked examples, more time for practice, more challenge, more scaffolding, check prior knowledge first, shorter teacher talk, pre-teach vocabulary, more practical work, better pacing, revisit misconceptions);
  - notes, typed or dictated (pupils by code, never by name);
  - *Use this feedback when planning future lessons*, on by default.
- Saving stores the reflection on the lesson (`lesson_studio_lessons.evaluation`) and marks the lesson **taught**. It needs a written lesson.
- **Feeding the planner.** `contextFor` adds the class's latest three opted-in reflections (`reflectionsFor`, newest first, never the lesson being planned) to every engine context as `reflections`. So goals, shaping, generating, regenerating a section, adapting, filling a template and schemes of learning for that class all see them. `prompts.reflections_block` states them as "THE TEACHER'S REFLECTIONS ON RECENT LESSONS WITH THIS CLASS … Act on them" and adds nothing when there are none.

## API

All routes sit behind `studentAuth`, then the plan check, then `requireFeature('lesson-studio')` (`server/src/modules/lesson-studio/access.ts`). Bodies are validated with zod, and errors use `{ code, message, details?, requestId }`.

| Route | Body / answer |
|-------|---------------|
| `GET /api/lesson-studio/today?date=YYYY-MM-DD` | → `{ date, teacher: { firstName }, profile, stats: { lessonsToday, readyToday, needsPlanning, lessonsThisWeek }, week: { ready, total }, timetable: Occurrence[] }`. `date` is optional and defaults to today in the profile's time zone. The figures count the week's lesson occurrences, and `timetable` is today's |
| `GET /api/lesson-studio/profile` | → `TeachingProfile` (defaults with `saved: false` before the first save) |
| `PUT /api/lesson-studio/profile` | `{ schoolName, country, curriculumKind, curriculumName, timezone, paperSize, defaultDuration, planningLayout, defaultTemplateId }` → `TeachingProfile` with `saved: true` |
| `GET /api/lesson-studio/classes?view=active\|archived\|all` | → `{ classes: ClassView[] }`, A–Z. `view` defaults to `active` |
| `POST /api/lesson-studio/classes` | `ClassInput` (`{ name, subject, yearGroup, keyStage, curriculumName, pupilCount, duration, attainment, needs, priorLearning, supportGroups: [{ name, strategy }], pupils: [{ code, groups, note }], notes }`) → 201 `ClassView` |
| `GET /api/lesson-studio/classes/:id` | → `ClassView`, or 404 when it is not the teacher's |
| `PUT /api/lesson-studio/classes/:id` | `ClassInput` → `ClassView` |
| `PATCH /api/lesson-studio/classes/:id` | `{ archived }` → `ClassView` |
| `DELETE /api/lesson-studio/classes/:id` | → 204, and the class's timetable slots, lessons and schemes are removed |
| `POST /api/lesson-studio/classes/organise` | `{ notes, subject?, yearGroup?, needOptions }` → `{ suggestions: [{ field, value, detail, pupilCodes, quote }] }`, through the engine |
| `GET /api/lesson-studio/day-layout` | → `{ layout: DayLayout | null }` (`{ start, end, days, lessons, lessonMinutes, pattern, perDay: [{ day, lessons }], breaks: [{ kind: break | lunch, start, minutes }] }`) |
| `PUT /api/lesson-studio/day-layout` | `DayLayout` → `{ layout }`. 1–12 lessons of 10–180 minutes, at least one day, the end after the start, breaks (5–120 minutes, at most six) inside the day; days and breaks are sorted, `perDay` is kept only for `varies` and school days |
| `GET /api/lesson-studio/slots` | → `{ slots: SlotView[] }` by day and time |
| `POST /api/lesson-studio/slots` | `SlotInput` (`{ kind, title, classId, subject, room, period, day, repeat: weekly | daily, start, end, from, until }`) → 201 `SlotView`. A lesson needs one of the teacher's classes; `end` must be after `start` |
| `PUT /api/lesson-studio/slots/:id` | `SlotInput` → `SlotView` |
| `DELETE /api/lesson-studio/slots/:id` | → 204; lessons planned for the slot keep their content and lose the link |
| `GET /api/lesson-studio/lessons?classId=&status=&view=active\|archived\|all` | → `{ lessons: LessonSummary[] }`, newest first. `view` defaults to `active` (archived left out) |
| `POST /api/lesson-studio/lessons` | `{ classId, slotId?, date? }` → 201 `LessonView` (a draft with the class's subject, year group and length, and the default starter, main and plenary). A slot must be the teacher's, for that class, and come with a date |
| `GET /api/lesson-studio/lessons/:id` | → `LessonView`, or 404 when it is not the teacher's |
| `PATCH /api/lesson-studio/lessons/:id` | Any of `{ step, title, unit, hubUnitId, topic, hubTopicId, duration, goal, standards, sections, resources, differentiation, assessment, instructions, plan, status, favourite }` → `LessonView` (autosave). `hubUnitId: null` or `hubTopicId: null` removes the curriculum id |
| `DELETE /api/lesson-studio/lessons/:id` | → 204 |
| `POST /api/lesson-studio/lessons/:id/goals` | `{ goal? }` → `{ goals: string[3], standards: StandardRef[] }` (AI standards are `aiSuggested`) |
| `POST /api/lesson-studio/lessons/:id/shape` | → `LessonView` with `shape` set (needs a topic and a goal) |
| `POST /api/lesson-studio/lessons/:id/generate` | → 202 `LessonView` with `generation.state: 'running'`; the server follows the engine job and stores `plan` and `qa` |
| `GET /api/lesson-studio/lessons/:id/events` | SSE: `progress { percent, message }`, then `ready` (the `LessonView`) or `failed { message }` |
| `POST /api/lesson-studio/lessons/:id/regenerate` | `{ section: overview\|script\|activities\|resources\|assessment, instruction? }` → `LessonView` with only that section replaced |
| `POST /api/lesson-studio/lessons/:id/duplicate` | → 201 `LessonView`: a draft copy titled "… (copy)", with the plan, no timetable link and not a favourite |
| `POST /api/lesson-studio/lessons/:id/adapt` | `{ classId }` (another of the teacher's classes) → 201 `LessonView`: a new draft for that class with its subject, year group and length, the adapted plan, and parts taken from the plan's sequence. Needs a written lesson |
| `GET /api/lesson-studio/lessons/:id/preview?layout=` | → `{ layout, blocks, truncated }`: the saved lesson in a built-in layout (the teacher's default without `layout`), read back in order for *Template view* (#1285). Needs a written lesson |
| `GET /api/lesson-studio/lessons/:id/download?layout=&format=` | → the lesson as a file: `format` is `docx` (default), `pptx` (the built-in slide deck; `layout` is ignored) or `pdf` (the layout's Word file printed to PDF) (#1304). The Word file is in a built-in layout (`quick-daily`, `detailed`, `guided-mentoring`, `adaptive`, `enquiry-discussion`, `lesson-sequence`; without `layout`, the teacher's default) with `Content-Disposition: attachment; filename="title-date.docx"`. Needs a written lesson |
| `GET /api/lesson-studio/templates` | → `{ builtIn: [{ id, layout, name, category, description, sections }], templates: TemplateSummary[], defaultId, slidesDefaultId, schoolDefaultId, schoolSlidesDefaultId, canManageSchool }`. `templates` holds the teacher's own and the school's shared ready ones. `TemplateSummary` is `{ id, name, kind, filename, status: draft\|ready, scope: mine\|school, mine, fieldCount, toCheck, slideCount, hasExample, updatedAt }` |
| `POST /api/lesson-studio/templates` | multipart `file` (.docx or .pptx, ≤ 10 MB) → 201 `TemplateView` (a draft: the summary plus `summary`, `sections`, `repeatableSlides`, `slots`, `example: { filename, kind, size, chars, truncated, uploadedAt, excerpt } | null`). Errors: `TEMPLATE_NO_FILE`, `TEMPLATE_FILE_TYPE`, `TEMPLATE_TOO_LARGE`; an unreadable file is 422 `LESSON_STUDIO_TEMPLATE_UNREADABLE` from the engine |
| `GET /api/lesson-studio/templates/:id` | → `TemplateView` (own, or the school's shared ready one), else 404 |
| `PATCH /api/lesson-studio/templates/:id` | `{ name?, scope?, status?, slots?: [{ id, role, field?, label?, mode? }] }` → `TemplateView`. Owner only (403 otherwise). An edit to one slot of a repeated group applies to the whole group and clears `needsConfirmation`. `ready` needs at least one field (`TEMPLATE_NO_FIELDS`). `scope: school` needs `school_admin` |
| `DELETE /api/lesson-studio/templates/:id` | → 204, owner only. Defaults pointing at it are cleared |
| `PUT /api/lesson-studio/templates/default` | `{ templateId, scope: me\|school }` → `{ defaultId, slidesDefaultId, schoolDefaultId, schoolSlidesDefaultId }`. A built-in id, `builtin:slides` (clears the slides default) or a ready visible template (`TEMPLATE_NOT_READY`); a PowerPoint template sets the slides default, anything else the Word default (#1319). `school` needs `school_admin` and a template shared with the school (`TEMPLATE_NOT_SHARED`) |
| `POST /api/lesson-studio/templates/:id/sample` | `{ lessonId? }` → `{ lesson: { id, title } \| null, values: [{ id, text, aiSuggested }], copies, issues }`. Without a lesson it uses the latest written one, then the built-in sample lesson |
| `POST /api/lesson-studio/templates/:id/sample-file` | `{ values, copies }` → the filled file |
| `GET /api/lesson-studio/templates/builtin/:layout/preview` | → `{ template, blocks, truncated }`: the layout filled with the sample lesson, read back in order. An unknown layout is 404 |
| `GET /api/lesson-studio/templates/:id/preview` | → `{ blocks: [{ kind: heading\|paragraph\|bullet\|table\|slide\|note, text, level, rows }], truncated }` for a visible template |
| `GET /api/lesson-studio/templates/:id/file` | → the original .docx or .pptx, as uploaded |
| `GET /api/lesson-studio/sol-templates` | → `{ templates: SolTemplate[] }` (`{ id, name, filename, size, columns: [{ index, header, field }], filled, createdAt }`), the teacher's own, newest first |
| `POST /api/lesson-studio/sol-templates` | multipart `file` (.docx, ≤ 10 MB), `name?` → 201 `SolTemplate`. Errors: `TEMPLATE_NO_FILE`, `TEMPLATE_FILE_TYPE`, `TEMPLATE_TOO_LARGE`; no week table is 422 `LESSON_STUDIO_TEMPLATE_UNREADABLE` |
| `GET /api/lesson-studio/sol-templates/:id/preview` | → `TemplateOutline`, the file's text in order |
| `GET /api/lesson-studio/sol-templates/:id/file` | → the original .docx |
| `DELETE /api/lesson-studio/sol-templates/:id` | → 204. Owner only (404 otherwise) |
| `POST /api/lesson-studio/templates/:id/example` | multipart `file` (.docx or .pptx, ≤ 10 MB) → `TemplateView` with `example`. Owner only; the same file checks as an upload; an example with no text is 422 from the engine |
| `DELETE /api/lesson-studio/templates/:id/example` | → `TemplateView` with `example: null`. Owner only |
| `POST /api/lesson-studio/lessons/:id/fill` | `{ templateId }` (a ready template) → `{ template: TemplateSummary, values: [{ id, text, aiSuggested, label, field, slide, maxChars, copy }], copies, issues }`. Needs a written lesson |
| `POST /api/lesson-studio/lessons/:id/export` | `{ templateId, values: [{ id, text }], copies }` → the filled .docx or .pptx (`title-date.<kind>`) |
| `GET /api/lesson-studio/evaluations?classId=&q=` | → `{ awaiting: EvaluationRow[], previous: EvaluationRow[] }`. `EvaluationRow` is a `LessonSummary` plus `evaluation: { outcome: achieved|mostly|revisit|not-assessed, nextTime, notes, useForPlanning, recordedAt } | null`. Awaiting: taught, no reflection, newest date first. Previous: newest reflection first. `q` matches the class, title or subject |
| `PUT /api/lesson-studio/lessons/:id/evaluation` | `{ outcome, nextTime? (≤ 12, each ≤ 80 chars), notes? (≤ 2000), useForPlanning? (default true) }` → `EvaluationRow`; the lesson becomes taught. Needs a written lesson (400); another teacher's lesson is 404 |
| `DELETE /api/lesson-studio/lessons/:id/evaluation` | → 204; the lesson stays taught |
| `GET /api/lesson-studio/schemes?view=active\|archived\|all` | → `{ schemes: SchemeSummary[] }`, newest first. `SchemeSummary` is `{ id, title, layout, classId, className, subject, yearGroup, weekCount, lessonsPerWeek, status: draft\|ready, archived, generated, plannedLessons, totalLessons, updatedAt }` |
| `POST /api/lesson-studio/schemes` | `{ classId, title, layout: term-overview\|weekly-sequence\|inclusive, units: [{ title, hubUnitId?, topics: [{ title, hubTopicId? }] }] (1–12), weekCount 1–20, lessonsPerWeek 1–7, startDate?, notes?, standards?, columns?: [{ heading ≤ 80, field: week\|dates\|unit\|topic\|objective\|lessons\|assessment\|support\|standards\|null, words 0–300 }] (≤ 12, #1320), solTemplateId? }` → 201 `SchemeView` (the summary plus `units`, `startDate`, `notes`, `standards`, `overview`, `columns`, `solTemplateId`, `weeks`). The class must be the teacher's |
| `GET /api/lesson-studio/schemes/:id` | → `SchemeView`. Each week is `{ number, unit, topic, objective, lessons, planned: [{ id, status } \| null], assessment, support, standards: [{ code, text, aiSuggested }], cells: [{ heading, text }] }`; `cells` holds the text under each own-text heading (#1320) |
| `PATCH /api/lesson-studio/schemes/:id` | Any details, `status`, `archived`, or `week: { number, unit?, topic?, objective?, lessons?, assessment?, support?, cells? }` → `SchemeView`. A week's text fields hold up to 2400 characters, room for 300 words. `ready` needs weeks; an unknown week is 404 |
| `DELETE /api/lesson-studio/schemes/:id` | → 204; lessons planned from it stay |
| `POST /api/lesson-studio/schemes/:id/generate` | → `SchemeView` with every week planned (replaces the weeks), through the engine (up to 180 s) |
| `POST /api/lesson-studio/schemes/:id/weeks/:number/regenerate` | `{ instruction? }` → `SchemeView` with that week rewritten; planned lesson links are kept by position |
| `POST /api/lesson-studio/schemes/:id/download` | `{ templateId? }` → a .docx: the standard layout (`''`) or the teacher's SOL template. 400 `SCHEME_NOT_PLANNED` before the weeks are planned; another teacher's template is 404 |
| `POST /api/lesson-studio/schemes/:id/weeks/:number/lessons` | `{ index }` → 201 `{ lesson: LessonView, scheme: SchemeView }`, a Lesson Planner draft for that lesson; 200 with the existing lesson when it was planned before |
| `GET /api/lesson-studio/timetable?from=YYYY-MM-DD&to=YYYY-MM-DD` | → `{ from, to, occurrences: [{ key, slotId, date, day, start, end, kind, title, classId, className, subject, room, period, status, lessonId }] }`, at most six weeks |

### Engine

The engine tool is `engine/app/tools/lesson_studio` (key `lesson-studio`), reached by the server through the engine gateway with the service secret.

| Route | Does |
|-------|------|
| `GET /tools/lesson-studio/info` | Tool key and version |
| `POST /tools/lesson-studio/organise-class` | `OrganiseClassInput` → `OrganisedClass`. Prompt `lesson-studio.organise-class@2`, temperature 0.1, then `grounded()` drops anything the notes do not say |
| `POST /tools/lesson-studio/suggest-goals` | `SuggestGoalsInput` → `GoalSuggestions` (three unique goals, standards). Prompt `suggest-goals@2` |
| `POST /tools/lesson-studio/shape-lesson` | `ShapeInput` → `ShapedLesson`. Prompt `shape-lesson@3` (version 3 adds the detail asked of each part, #1269); `tidy_shape()` keeps the teacher's order and makes the minutes fill the lesson |
| `POST /tools/lesson-studio/generate-lesson` | `GenerateLessonInput` (with the teacher's `sections`, for the detail asked of each part) → 202 job (`?wait=true` answers inline). Stages: draft (`generate-lesson@3`), validate (`quality-check@3`, whose corrected plan replaces the draft when it finds issues; a failed check keeps the draft), done. Result `{ output: { plan, qa }, usage, promptVersion }` |
| `POST /tools/lesson-studio/regenerate-section` | `RegenerateInput` → the section's model. Prompt `regenerate-section@2`; the rest of the plan is sent as context and left unchanged |
| `POST /tools/lesson-studio/adapt-lesson` | `AdaptInput` (target class context, goal, plan, source class name) → `LessonPlan`. Prompt `adapt-lesson@1`, temperature 0.5, then `tidy_plan()` fits the target length |
| `POST /tools/lesson-studio/export-lesson` | `ExportInput` (`meta`: title, class, subject, year, date, length, goal, teacher standards, teacher and school name, paper size, period, pupil count; `plan`; `layout`, default `detailed`) → `{ filename, mime, contentBase64 }`. Built by `document.py` with python-docx; no AI call. Base64 in JSON so the gateway's JSON client carries it |
| `POST /tools/lesson-studio/analyse-template` | `TemplateFile` (`{ kind, filename, contentBase64 }`) → `AnalysedTemplate` (`{ kind, slots: AnalysedSlot[], summary, sections, repeatableSlides, slideCount }`). `templates.read_slots` reads every slot with python-docx or python-pptx; prompt `lesson-studio.analyse-template@1` (temperature 0.1) classifies them; `merge_reading` applies the code rules. An unreadable file is 422 `LESSON_STUDIO_TEMPLATE_UNREADABLE` |
| `POST /tools/lesson-studio/fill-template` | `FillInput` (`{ kind, slots, repeatableSlides, plan, meta, context?, example? }`) → `FilledTemplate` (`{ values: [{ id, text, aiSuggested }], copies: number[], issues }`). Details and standards are filled by code; prompt `lesson-studio.fill-template@4` writes the rest (with the example plan's standard when one is sent; version 3 puts a detailed main part in full into the main box; version 4 carries every item and check, and a Word plan's overview lists are written by code, #1317); links not in the lesson are dropped and text is clipped to each box |
| `POST /tools/lesson-studio/preview-template` | `TemplateFile` → `TemplateOutline` (`{ blocks, truncated }`, at most 400 blocks). `outline.py` reads a Word file's body in order (headings by style, numbered or list paragraphs as bullets, tables once per merged cell) or a deck slide by slide (title, text, tables, speaker notes); no AI call |
| `POST /tools/lesson-studio/preview-layout` | `LayoutPreviewInput` (`{ meta, plan, layout }`) → `TemplateOutline` of the built-in layout's Word file |
| `POST /tools/lesson-studio/analyse-sol-template` | `TemplateFile` (.docx) → `SolAnalysis` (`{ tableIndex, headerRow, columns, tableCount }`): the table, in its first three rows, with the most columns matching a field by heading (at least two). No such table, or not Word, is 422. No AI call |
| `POST /tools/lesson-studio/render-sol-template` | `SolRenderInput` (`{ file, tableIndex, headerRow, columns, rows ≤ 20, filename }`) → `ExportedFile`, one row per week in the school's table |
| `POST /tools/lesson-studio/export-scheme` | `SchemeExportInput` (`{ title, details, overview, paperSize, rows, columns? }`; with `columns`, the table uses the teacher's headings) → `ExportedFile`, the standard layout |
| `POST /tools/lesson-studio/read-example` | `TemplateFile` → `{ text, chars, truncated }`: the outline as plain text ("## " headings, "- " bullets, " \| " table cells, "=== Slide n"), clipped to 12,000 characters. No text is 422 |
| `POST /tools/lesson-studio/render-template` | `RenderInput` (`{ file, slots, values, copies ≤ 6, filename }`) → `{ filename, mime, contentBase64 }`. Writes the values into the original file (first run's formatting kept, labels kept, guidance kept above), duplicates repeatable slides; no AI call |

| `POST /tools/lesson-studio/plan-scheme` | `SchemeInput` (`{ context, layout, units: [{ title, topics }], weeks, lessonsPerWeek, notes, columns? }`; the context's topic is the scheme title) → `SchemePlan` (`{ overview, weeks: SchemeWeek[] }`). Prompt `lesson-studio.plan-scheme@2`, temperature 0.5; with `columns` the prompt lists the teacher's headings, the words each should have and the own-text headings to write as `cells`. `schemes.tidy_scheme` returns exactly `weeks` rows numbered 1…n (a week the model left out stays empty), cuts or pads each week's lessons to `lessonsPerWeek`, keeps at most four standards and marks those not supplied by the teacher `aiSuggested`. `tidy_week` gives one cell per own heading in column order (dropping headings the model made up) and sizes each text field by its words (about 8 characters a word, at most 2400) |
| `POST /tools/lesson-studio/regenerate-week` | `RegenerateWeekInput` (`{ scheme, weeks, number, instruction }`) → `SchemeWeek`. Prompt `lesson-studio.regenerate-week@2`, temperature 0.6; the whole scheme is sent as context, and the week keeps its number (and its unit when the model leaves it blank) |

Every context carries the class profile (attainment, needs, prior learning, support groups, pupil codes), the curriculum name and whether it is the hub, the teacher's standards, and up to five of the teacher's opted-in reflections on the class (`reflections: [{ lesson, date, outcome, nextTime, notes }]`, #1241). Output models have no length bounds (Gemini refuses bounded nested schemas); `planner.py` clips text and list lengths and makes the timings add up (`fit_minutes`).

## Code

| Layer | Where |
|-------|-------|
| Client | `client/src/features/lesson-studio/`: `index.ts` (registration), `LessonStudioApp.tsx` (nested routes), `shell/` (sidebar, drawer, tab bar, nav, profile context), `pages/` (including `PlannerPage.tsx`, `MyLessonsPage.tsx`, `TemplatesPage.tsx`, `TemplateEditorPage.tsx`, `SchemesPage.tsx`, `MySchemesPage.tsx`, `SchemeWizardPage.tsx`, `SchemePage.tsx` and `EvaluationsPage.tsx`), `components/` (SlotDialog, DayLayoutDialog, SchemeDownloadDialog, PickOrType, MicButton, HeroArt, PlanReview, TeachView, RowMenu, DownloadDialog, ReflectionDialog, TemplatePreview, TimedText), `hooks/` (`useAutosave`, `useLessonProgress`), `kit.tsx`, `lib.ts`, `plannerLib.ts` (steps, options, timing helpers), `myLessonsLib.ts` (tabs, filters, sort, file names), `templatesLib.ts` (field and role words, review rows, slot edits, SOL column words), `schemesLib.ts` (layouts, week dates, typed units, file names), `evaluationsLib.ts` (outcomes, "next time" chips), `timetableGrid.ts` (calendar days, the school day's periods and the week grid), `subjectLook.ts`, `api.ts`, `types.ts`, `mock/handlers.ts` |
| Server | `server/src/modules/lesson-studio/`: `index.ts`, `access.ts`, `profile.ts`, `today.ts`, `classes.ts`, `slotModel.ts`, `dayLayoutModel.ts`, `timetable.ts`, `lessonModel.ts`, `lessons.ts`, `templateModel.ts` (templates, built-ins, defaults, school sharing), `templates.ts` (template routes, fill and export), `samplePlan.ts` (the sample lesson), `schemeModel.ts` and `schemes.ts` (Schemes of Learning, with the Word download), `solTemplateModel.ts` and `solTemplates.ts` (SOL templates), `evaluations.ts` (Lesson Evaluations; the reflection lives on the lesson), `testkit.ts` |
| Engine | `engine/app/tools/lesson_studio/`: `router.py`, `service.py`, `planner.py`, `document.py` (the built-in Word layouts, `LAYOUTS`), `formats.py` (the lesson as slides with python-pptx, or as a PDF: the layout's Word file read back in order and printed with WeasyPrint; #1304), `templates.py` (read, analyse, fill and render school templates), `outline.py` (previews and example plans), `schemes.py` (plan a scheme, rewrite a week), `sol.py` (SOL templates and the standard scheme layout), `prompts.py`, `schemas.py`; tests in `tests/test_lesson_studio.py`, `tests/test_planner.py`, `tests/test_my_lessons.py`, `tests/test_templates.py`, `tests/test_outline.py`, `tests/test_detail.py`, `tests/test_schemes.py`, `tests/test_sol.py` and `tests/test_reflections.py` |
| Tools hub | The card is `lesson-studio` in `client/src/features/tools-hub/catalogue.ts` (formerly the placeholder `teacher-lesson-planner`) |

## Working on it

- **Flag**: `lesson-studio` is off by default. Add it to `FEATURES_ENABLED` in the root `.env` (with the other keys you need) for local work and on the dev server.
- **UI without the server**: with `VITE_MOCK_API=true`, `mock/handlers.ts` serves every studio route from `mockState`. The same handlers back the client tests, and `resetLessonStudioMocks()` runs before each test.
- **Server tests** use `testkit.ts`: `signIn(email, { role, plan, name })`, `caller(app)`, `studioApp(engine)` and `fakeEngine({ path: reply })`. `fake.calls` records what would have been sent to the engine, so a test can check the prompt context without Gemini.
- **Engine tests** use `FakeProvider().queue_json(...)` and read the prompt back from `provider.calls`.
- **Against real Gemini**: run the Docker stack, sign in as a teacher on a plan that includes the tool, and drive the API or the page. Check the AI's output for fit to the class, timings that add up, pupils by code only, and AI-suggested standards marked.
- **Prompts** are versioned (`name@version` in each call's tags). Change the version when a prompt's meaning changes.

## Tests

- Server: `server/src/modules/lesson-studio/studio.test.ts` covers access (401, 402, any role with a plan), the profile (defaults, save, hub name, validation) and Today.
- Server: `classes.test.ts` covers class CRUD, archive and restore, owner isolation (404 for another teacher), pupil-code and duplicate validation, and organise through a fake engine.
- Server: `timetable.test.ts` covers the school day (saving, sorting, per-day numbers, validation, owner isolation), daily blocks on the layout's days, slots (class and subject, validation, owner isolation, removal with the class), weekly expansion with first and last dates, the six-week limit, Today's figures and the date helpers.
- Client: `client/src/features/lesson-studio/__tests__/studio.test.tsx` covers the shell (the menu order: Teaching before Planning, and the phone tabs) and drawer, Today's figures and setup notice, and saving the profile, using MSW handlers.
- Client: `__tests__/classes.test.tsx` covers the list and its tabs and sorting, the three-step wizard (ticked AI suggestions only, codes kept and names refused, hub year groups and subjects, a typed subject such as Art, clearing and retyping the numbers, an unnamed group caught before saving), validation messages, the class page (archive, restore, delete, the back link) and the helpers.
- Client: `__tests__/timetable.test.tsx` covers adding a lesson (subject and length from the class, the end moving with the start), validation, going to the class and back to the same view, the details panel, editing and removing, week navigation, the day and list views with the now line, Today's timetable, the school day (the layout dialog and preview, period rows, break bands, *+* in a period, daily blocks), and the helpers (row edges, spans, overlaps, the now edge, `dayPeriods`, layout checks).
- Server: `lessons.test.ts` covers drafts from a class or slot, refusals (another teacher's class or slot, a slot without a date), autosave and owner isolation, a Hub or typed unit and the AI context, list filters, the goals context, shape → generate job → stored plan → SSE events → regenerate, the timetable link, unlinking on slot delete, removal with the class, and delete. Its *Detail for each part* block covers saving `words` and `breakdown`, refusing an unknown breakdown, and sending both to shaping and writing (#1269). Its *My Lessons* block covers the list views, duplicate, adapt (the target class's context and length, refusing the same class or an unwritten lesson), the Word download with the profile's school and paper size, and owner isolation.
- Client: `__tests__/planner.test.tsx` covers starting from the timetable and the class picker, Class & Goal (suggestions, autosave, AI standards only when checked, step checks), a Hub unit and topic replaced by the teacher's own, shaping, the main part's *Detail for this part* (defaults shown, saved, shaped in timed lines, #1269), creating and the review tabs, regenerating and editing a section, ready / Teach view / taught, the timetable actions, Lesson History and the helpers.
- Client: `__tests__/myLessons.test.tsx` covers the list and tab counts, tabs, filters, search, sort and clearing, the empty state, the nav entry, the row menu (which actions a draft gets), starring, duplicating, archiving and restoring, delete after confirmation, adapting for another class, Template view drawing the real Word file and saving it only when asked, the two-step Word download, the lesson page's actions (archive, duplicate, delete), and the helpers. `docx-preview` is mocked there; in mock mode (`VITE_MOCK_API`) `mock/sampleDocx.ts` serves a small real .docx so the preview can be seen.
- Engine: `engine/app/tools/lesson_studio/tests/test_lesson_studio.py` covers `grounded()` (quotes not in the notes, needs not offered, names as codes, duplicates) and the route.
- Engine: `tests/test_planner.py` covers unbounded output schemas, `fit_minutes`, goals, prompt content (the unit line only when there is a unit), shape order and timing, the quality check applying corrections and a failed check keeping the draft, regenerating one section, and the routes.
- Engine: `tests/test_my_lessons.py` covers adapting (prompt content, target length), the Word file's content, footer and paper sizes, part labels, safe file names, and the routes.
- Engine: `tests/test_templates.py` builds small Word and PowerPoint files in memory. It covers:
  - reading slots: merged cells read once, repeated strips grouped, timings not grouped;
  - the analysis rules;
  - filling: details by code, teacher standards first, AI-suggested standards, invented links dropped, clipping, group fan-out, copies of repeatable slides;
  - rendering: labels, guidance and formatting kept, copied slides keep their pictures;
  - each built-in layout;
  - the three routes, including 422 for an unreadable file.
- Server: `templates.test.ts` covers the built-in list and platform default, upload checks (no file, type, bytes, size) before the engine, drafts, slot edits and the field rule, the sample (latest lesson or the sample lesson, the file), fill and export with edited text, defaults (built-in layout for the plain download, delete clears it), and school sharing through School Hub links (the admin shares, linked teachers see read-only, strangers get 404, the teacher's own default wins). It also covers the built-in sections and previews, an upload's preview and original file, and the example plan (file checks, text kept and never the file, sent with each fill, 2,000-character Word fields, owner-only removal), and 4,000 characters for a large Word box (#1269).
- Client: `__tests__/templates.test.tsx` covers the built-in cards (sections, preview) and defaults, an upload's preview and download, the four sections in order, a SOL upload (refusing non-Word and a file without a week table, the columns it fills, preview, download and delete), adding and removing an example plan (none on a school template), upload → check → sample → save as default, refusing a non-Office file, a school admin sharing and setting the school default, a shared template read-only, filling, editing and downloading from My Lessons, and the helpers.
- Engine: `tests/test_detail.py` covers the detail block (the default for a long main part, the teacher's words and breakdown, a short part, matching by phase when the shape has more parts), the rules in the shape, lesson, quality-check and fill prompts, a long main part kept whole by `tidy_shape` and `tidy_plan`, and the detail reaching both the writing and the quality-check calls (#1269).
- Engine: `tests/test_formats.py` covers the slide deck (title, today's learning, one slide per timed step with teacher and pupils, the exit ticket), the PDF page matching the Word file (title, paper size, footer), each format's file name and type through the route, a refused format, and a real PDF where WeasyPrint is available.
- Engine: `tests/test_outline.py` covers reading a Word file in order (title and heading levels, bullets, tables, a merged cell once), a deck slide by slide, each built-in layout's preview, the example as text (and clipped, and refused when empty), the fill prompt carrying the example only when given, and the three routes.
- Engine: `tests/test_schemes.py` covers the prompt (class, units, layout, notes, support groups), exactly the weeks and lessons asked for, teacher versus AI-suggested standards, a missing week left empty, rewriting one week with the others as context, unbounded output schemas and both routes (422 past 20 weeks).
- Engine: `tests/test_sol.py` builds Word SOLs in memory. It covers headings to fields, finding the week table after another table, each field claimed once, refusing a file without one or not Word, one row per week in the school's formatting (example rows replaced, dates in the week column, an unmatched column left empty, other tables untouched), a table with only headings, the landscape standard layout, and the three routes.
- Server: `solTemplates.test.ts` covers uploading (the matched columns, the file sent to the engine and never back), the list, preview, original file, owner isolation and delete, refusing non-Word files, the scheme download in the standard layout (class details, week dates, numbered lessons, standards) and in a SOL template (another teacher's or a bad id is 404, an unplanned scheme 400), and the week-date helpers.
- Server: `schemes.test.ts` covers drafts (validation, another teacher's class refused), generating from the class profile, units, notes and start date, editing and regenerating one week, planning a week's lesson once (unit, topic, goal, length, Hub unit and topic ids, the link freed when the lesson is deleted), list views, ready, archive, delete, owner isolation and removal with the class.
- Client: `__tests__/pickOrType.test.tsx` covers the pick-or-type list: pick by click, Enter on typed words, filtering, Enter on a listed name, leaving the field and Escape.
- Client: `__tests__/schemes.test.tsx` covers the layouts, My Schemes of Learning (its menu item and tabs), the wizard with Hub units and topics, typed units for another curriculum and its checks, a failed generation kept as a draft, editing, regenerating and planning a week's lesson, downloading as Word (standard layout and a SOL template), ready, archive and delete, and the helpers.
- Engine: `tests/test_reflections.py` covers the reflections block (newest first, outcome words, next-time points, notes on one line) in every planner prompt, and that a context without reflections is unchanged.
- Server: `evaluations.test.ts` covers the two lists (newest first, search, class filter), recording on a ready lesson (it becomes taught, duplicate chips dropped) and removing, refusals (no plan, bad outcome, another teacher), and that only the same class's opted-in reflections reach the engine, newest first.
- Client: `__tests__/evaluations.test.tsx` covers the tabs, search and class filter, a quick reflection (required outcome, chips, notes, opt-in) moving the lesson to Previous Reflections, *Record evaluation* in the timetable panel, *Record* and *Edit teaching feedback* in My Lessons, and the helpers.
