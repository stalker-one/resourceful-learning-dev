# Teacher Hub (`teacher-hub`)

The teacher's home page at `/teacher`. The overview is a welcome board: greeting, Create
class / Assign homework, three stat cards, classes + recent activity, and teaching
resource tiles that reuse the Resources Hub 3D stills. Teachers open lesson resources and
link existing student accounts so they can monitor progress and assign worksheets. Full
school classes and homework workflows stay on the schools tenancy track (#30).

## Why

Teachers who sign up as `teacher` must not land on the learner Profile (friends, trophies, XP).
Those boards are for students. The hub is their account home. They may open a read-only class
leaderboard for linked students (#544).

## Client (`client/src/features/teacher-hub`)

| Route | Page |
|-------|------|
| `/teacher` | Dashboard: welcome board, class code, class reports (completed activities / learning time), teaching resources (past papers, packs, Skills Quest, Worksheet Builder), My students (link by email). **Classes** is the class board — roster, class code, assign homework, **rename** or **delete** a class (#804). |

- Registered in `features/registry.ts` behind the `teacher-hub` flag, `roles: ['teacher']`,
  with **no nav item** (not a tool). Account menu item is **Teacher home**.
- `TeacherGuard` sends signed-out visitors to login and tells other roles the page is for
  teachers. Server routes are teacher-only.
- Account menu / shell: teachers do not see Profile, Rewards, streak or XP (#430). They can open
  a read-only **Class leaderboard** to monitor linked students; they never compete (#544).
- `/profile` still redirects teachers to `/teacher`. Teachers have no XP, streaks or trophies.

## HTTP contract

| Method & path | Body | Response |
|---------------|------|----------|
| `GET /api/teacher/students` | — | `{ students: LinkedStudent[] }` |
| `POST /api/teacher/students` | `{ email }` | `201 LinkedStudent` (or `200` if already linked) |
| `DELETE /api/teacher/students/:id` | — | `204` |
| `GET /api/teacher/class` | — | `{ code, studentCount }` |
| `POST /api/teacher/class/rotate` | — | `{ code, studentCount }` |
| `GET /api/teacher/reports` | — | `{ students: [{ id, name, email, topicsCompleted, activitiesWeek, minutesWeek }] }` |

`LinkedStudent`: `{ id, name, email, linkedAt }`. Errors use `{ code, message }` with
`TEACHER_HUB_` prefixes (`TEACHER_HUB_STUDENT_NOT_FOUND` when the email is not a student).

Linking looks up `User` with `role: 'student'` by email — students who joined individually
can still be added.

### Homework (#935)

**Assign Homework** (Classes tab) has three steps:

1. **Task type:** Worksheet, Past Paper or Skills Quest.
   - Worksheet: a list of ready worksheets, with Browse Library and Create Worksheet links.
   - Past Paper: a searchable list from `GET /api/past-papers`.
   - Skills Quest: Year → Subject → Unit → Topic, from `GET /api/key-stages`, `/api/skillquest/subjects` and `/api/skillquest/skills`.
2. **Assign to:** whole class or individual students.
3. **Due date:** Tomorrow and Next week shortcuts.

Worksheets post `POST /api/worksheets/:id/assign` `{ studentIds, dueAt? }`. Past papers and Skills Quest topics post `POST /api/teacher/homework` `{ classroomId, type, resourceId, studentIds, dueAt? }`, the draft contract in #934.

The **Homework** tab reads `GET /api/teacher/classrooms/:id/homework`. It has All / Active / Due Soon / Overdue / Completed filters with counts. The task table shows the type icon, title and tags, who it is assigned to, the due date (relative, orange when due within 3 days or overdue) and progress (done / assigned). Below 44rem of panel width each row becomes a card.

Until the #934 endpoints answer (any 404 or error):
- Past Paper and Skills Quest show **Coming soon**.
- The list is rebuilt from worksheet assignments, with "Progress not tracked yet" in place of numbers.

Nothing changes on the client when the server ships.

Status rules live in `features/teacher-hub/homework.ts`:
- completed = progress done ≥ total;
- due soon = due within 3 days;
- overdue = past the due date and not finished by everyone;
- Active is everything not completed, so due-soon and overdue work count under it (#1192).

## Homework: past papers and Skills Quests (#934)

Teachers set a **past paper** or a **Skills Quest topic** for a classroom, or for some of its students, from the Assign Homework dialog. Before this, those two options showed "Coming soon"; they switch on by themselves now that the endpoints answer. Worksheets keep `POST /api/worksheets/:id/assign`.

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/api/teacher/classrooms/:classroomId/homework` | the class's teacher | Newest first, with `progress { completed, total }`. Worksheets set the old way are listed too, with `progress: null`. |
| POST | `/api/teacher/homework` | the class's teacher | `{ classroomId, type: past-paper \| skills-quest, resourceId, studentIds, dueAt? }`. Every student must be in the class. |
| GET | `/api/homework/mine` | student (`homework` flag) | What is set for me: title, tags, `href` (the paper's PDF or `/skill-quest/topic/:id`), due date, `done` |
| POST | `/api/homework/:id/done` | student | `{ done }`: marks a past paper done or not done |

Stored in `class_homework` (`server/src/modules/teacher-hub/homework.ts`).

**When it counts as done:**
- A Skills Quest topic counts as done once the student has any Skill Quest progress on it.
- A past paper counts as done when the student marks it done.

**Where students see it:** set homework shows on the profile planner next to worksheets, with a type badge. A past paper has a **Mark done** button.

## Create Class and the Assign Homework flow (#1049)

**Create Class** asks for a class name (required), a subject (optional) and a year group (EYFS, KS1, KS2, KS3, KS4, GCSE, A Level). `Classroom` stores `subject` and `yearGroup`, and `POST /api/classrooms` accepts both.

**Assign Homework** opens from the dashboard and from a class:
- **Intro:** From SkillQuest, From your resources, or Custom Homework.
- **Step 1, Choose content:**
  - **SkillQuest:** Key Stage, then Year, Subject, Unit, then Topic.
  - **Resources:** a worksheet, a past paper or a flashcard pack. All three use one picker (`ResourcePicker`, #1130): a search box, a **Filters** button showing how many are on, four drop-downs and **Clear all**, then the matching list. Filters: worksheets by Key Stage, Year, Subject and Difficulty; past papers by Exam Board, Subject, Paper and Year (newest first, rows titled `AQA · English Language · Paper 1 · June 2025`); flashcard packs by Key Stage, Year, Subject and Unit. The old **Browse all resources** link is gone.
  - **Custom:** a title, an optional file and notes.
- **Step 2, Task details:** title, instructions, task type (learn, practice, quiz or revision), and due date and time.
- **Step 3, Assign:** one or more classes; all students, or chosen ones.

`POST /api/teacher/homework` takes these fields:

| Field | Notes |
|---|---|
| `classroomIds` | One or more of the teacher's classes; one task is created per class. |
| `type` | `worksheet`, `skills-quest`, `past-paper`, `flashcards` or `custom`. |
| `resourceId` | What is set. Not used for `custom`. |
| `title`, `instructions`, `taskType`, `dueAt` | The task details. |
| `attachmentUrl` | A custom task's file, from `POST /api/teacher/homework/attachment` (PDF, Word, PowerPoint or a picture, up to 10 MB). |
| `studentIds` | Optional. Left out, every student in each chosen class gets it. |

**Worksheets:** setting one also adds the students' worksheet assignments, so they can open it.

**Flashcard packs:** `GET /api/teacher/flashcard-decks` lists the packs a teacher can set.

**Progress per student:** `GET /api/teacher/classrooms/:id/homework` also returns each student's `{ assigned, done }`. This feeds the class table's Homework and Progress columns and the Homework completion tile.

**Students:** anything a teacher set can be ticked off with `POST /api/homework/:id/done`. A Skills Quest topic ticks itself once played.

## Following up homework (#1192)

A teacher can see who a task was set for and how each of them got on.

- **Open a task:** click a task's title or its "Assigned to" cell in the Homework tab, or a task in the Upcoming homework sidebar. A drawer opens with:
  - the task's instructions and a link to open it;
  - each student it was set for, with done or not done, the date it was done, their result, and their study time this week.
- **Open a student:** click a student's name in the class table, or in a task's drawer. Their drawer lists everything set for them in this class, with results, time learning this week, and when they were last active.
- Old worksheet assignments, set before Assign Homework existed, have no record to open.

| Method | Path | Returns |
|--------|------|---------|
| GET | `/api/teacher/homework/:id` | `{ homework: { …item, href, classroomId, classroomName }, students: [{ id, name, minutesThisWeek, lastActiveAt, done, doneAt, result, scorePct }] }`. The teacher who set the task only; 404 for anyone else. |
| GET | `/api/teacher/classrooms/:classroomId/students/:studentId` | `{ student: { id, name, minutesThisWeek, streakDays, lastActiveAt, week }, homework: [{ …item, href, done, doneAt, result, scorePct }] }`. The class's teacher only, and the student must be in the class. |

**Results** are what the platform records (`server/src/modules/teacher-hub/detail.ts`):

| Task type | Result |
|-----------|--------|
| Skills Quest | The latest quiz score on the topic, plus mastery and points: "Quiz 7/10 (70%) · Stronger · 40 points". |
| Flashcards | Cards reviewed since the task was set, and how many were known. |
| Past paper | Done or not done. Marks are kept on the student's own device. |
| Worksheet, custom | Done or not done, when ticked off. |

**Study time** in the class overview, the reports and these drawers comes from the parent hub's `learnerStatsFor`. That is the study-time heartbeat, or the time estimated from quizzes and activities, whichever is larger for each day. Before this change the class page counted only activity minutes, and most tools log 0.

**Flashcard picker:** each filter offers only the values that fit the other filters chosen, so choosing Year 4 narrows Subject to Year 4's subjects. For Reception to Year 6 (EYFS, KS1, KS2):
- Biology, Chemistry and Physics show as **Science**;
- Mathematics shows as **Maths**.

This logic is `packSubject` in `features/teacher-hub/homework.ts`.
