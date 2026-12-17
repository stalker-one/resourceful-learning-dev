# My Exam Planner

*One day at a time. Plan your exams and make time to revise.* Feature key: `exam-plan`. Page: `/exam-plan`. Built to the client's video in #1149, replacing the mock-only wizard, Today and week screens.

## What it is

A learner keeps named **exam plans** ("Final GCSE Exams", "January Mocks"). A plan is the weeks between its first and last exam and nothing else; exams and revision outside those dates are not on it. Each plan is a ring-bound sheet with four views:

| View | Shows | Moves by |
|------|-------|----------|
| All weeks | Every week of the plan | — |
| Month (opens here) | The plan's weeks in one month | Month |
| Week | Seven days by the hour | Week |
| Day | One day by the hour; every hour offers "Add revision" | Day |

Click a date to open its day, a week label to open its week, **+** to add an exam that day, and an exam or session to edit it. **Print plan** prints every week on A4 landscape whichever view is on screen. The page opens on the plan that is on now, else the next one, else the last.

## Who it is for

Everyone sees it in the header and on Tools & Games while the flag is on: it has no `roles` in the feature catalogue. Only a student can open a planner: the API answers anyone else 403 and the page says it is for students.

Students only, on a subscription that includes it (`FULL_ACCESS` in `server/src/core/features/catalogue.ts`). Which students is `EXAM_PLAN_ACCESS` in the root `.env`:

| Value | Who |
|-------|-----|
| `everyone` (default) | Every student, while it is being tested |
| `exam-years` | Years 10 to 13, for release |

`GET /api/exam-plans` carries the setting as `access`, and `access.ts` applies it to the year the learner gave at onboarding. The year decides over the key stage, and a year we do not know is let in. The year lives on the device (`utils/profile.js`), so this is a client rule; the server does not know a learner's year.

It is open all year round, for students on a paid plan that includes it.

## How it looks

The tools' shared theme: `ToolBanner` with the toolkit artwork (4:1 here from 62rem up, where other tools are 3:1; the picture is kept whole), the strip of reasons, icon headings, brand-gradient actions and the kit's buttons, fields and dialogs. Inside it, the client's ring-bound sheet and coloured exam cards.

Four pale, outlined progress cards (`ExamStats`, worked out in `progress.ts`) show the countdown to the next exam, exams finished, revision done and time revised, with one line of encouragement. Ticking a session off sets off confetti and a message that is read out; the confetti does not run for somebody who asked for less motion.

## Connected to the Revision Planner

There is one revision calendar, the learner's Revision Planner (`/api/learning/revision-plans`, `core/revisionPlans`). This tool stores exams and keeps its revision there. The two views show different amounts (#1230):

- **The profile Revision Planner shows everything**: revision and exams from this tool, homework, Skill Quest, and sessions added on the profile.
- **This tool shows only what was planned in it**, inside the plan's dates: its exams and the revision added here. Homework and sessions added from the profile or Skill Quest are left out. A session added here is saved with `source: 'exam-plan'` (kept by the account's copy too, `parent-hub/revisionPlans.ts`). Sessions saved here before the marker (`type: 'other'`, activity `Revision`, a pair the profile planner has not written since #1070) still count as this tool's (`plannedHere` in `revision.ts`). Sessions with no time sit in an "Any time" row.
- Revision added, edited, ticked or deleted here is written to the Revision Planner itself.
- What to revise is chosen from the Resource Hub mirror (`/api/curriculum`, `core/curriculum`): the subjects of the learner's key stage, then units, then topics. The key stage is kept on the plan, because a learner's year is kept on the device (`utils/profile.js`) and a phone would otherwise offer other subjects than a laptop. It comes from the first device that knows the year (`curriculum.ts`); a form asks only when none has, and Edit plan changes it. Only the hub's subjects are offered and nothing is typed (#1159). While the hub cannot be reached the form says so and offers another go. Something already saved with a subject the hub does not have keeps it.
- An exam's subject is chosen the same way, with the unit and topic it covers if the learner wants to say.
- Names are saved, never hub ids: the planner's `topicId` and `unitId` are Skill Quest's and open its pages, so sessions that have one are Skill Quest's and do not show here.
- Exams appear on the Revision Planner (`features/profile/examPlanSessions.ts`). They cannot be ticked, do not count as tasks, and read as done once they have finished by the UK clock.
- Deleting a plan deletes its exams and leaves revision alone.

## API

Learner only. Bodies are validated in `server/src/modules/exam-plan/schemas.ts`. Every write answers with the whole plan, except delete (204).

| Route | Body |
|-------|------|
| `GET /api/exam-plans` | → `{ plans: ExamPlan[], access }`, by start date |
| `POST /api/exam-plans` | `{ name, startDate, endDate, keyStage? }` |
| `PUT /api/exam-plans/:id` | the same |
| `PUT /api/exam-plans/:id/key-stage` | `{ keyStage }`, `KS1` to `KS5` |
| `DELETE /api/exam-plans/:id` | |
| `POST /api/exam-plans/:id/exams` | `{ subject, paper, unitName, topic, date, startTime, durationMinutes }`; `paper`, `unitName` and `topic` may be empty |
| `PUT /api/exam-plans/:id/exams/:examId` | the same |
| `DELETE /api/exam-plans/:id/exams/:examId` | |

```json
{
  "id": "6b0d…",
  "name": "Final GCSE Exams",
  "startDate": "2027-05-10",
  "endDate": "2027-06-18",
  "exams": [
    { "id": "6b0e…", "subject": "Mathematics", "paper": "Paper 1 - Non-calculator", "date": "2027-05-10", "startTime": "09:00", "durationMinutes": 90 }
  ]
}
```

Dates are calendar days and times are wall-clock times, never instants, so nothing moves when the clocks change.

| Code | Status | When |
|------|--------|------|
| `EXAM_PLAN_FORBIDDEN` | 403 | Not a student |
| `PLAN_REQUIRED` | 402 | The subscription does not include it |
| `EXAM_PLAN_NOT_FOUND` | 404 | No such plan, or somebody else's |
| `EXAM_PLAN_EXAM_NOT_FOUND` | 404 | No such exam on this plan |
| `EXAM_PLAN_EXAM_OUTSIDE` | 400 | The exam is outside the plan's dates |
| `EXAM_PLAN_EXAMS_OUTSIDE` | 409 | New plan dates would leave an exam outside |
| `EXAM_PLAN_LIMIT` / `EXAM_PLAN_EXAM_LIMIT` | 409 | 12 plans; 60 exams on a plan |

A plan covers up to 26 weeks. Stored in MongoDB, collection `exam_plan_plans`, one document per plan with its exams inside.

## Turning it on

The flag is `exam-plan`. Where `FEATURES_ENABLED` is set it is an allowlist, so add `exam-plan` to it. Off, the module is not mounted and `/exam-plan` shows Coming soon.

## Not built

Generated revision timetables, the exam catalogue with auto-filled dates, and automatic re-planning (#56, #57) are not part of this tool as it stands.
