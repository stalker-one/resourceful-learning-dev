# School Hub (`school-hub`)

The school / tuition centre home page at `/school`. A `school_admin` manages teacher licences,
teacher accounts, class codes, student progress reports, the school subscription and organisation
settings. XP, streaks, trophies, rewards and student leaderboards stay on student accounts.

## Why

School and tuition-centre accounts are for organisation management, not learning. They must not
land on the learner Profile / Rewards / Leaderboard, and they must not use the platform CMS
(`platform_admin` only).

## Client (`client/src/features/school-hub`)

| Route | Page |
|-------|------|
| `/school` | Organisation dashboard: licence counts, teacher accounts, class codes, student reports, name + subscription |

- Registered in `features/registry.ts` behind the `school-hub` flag, `roles: ['school_admin']`,
  with **no nav item**. Account menu item is **School dashboard**. `landingFor('school_admin')`
  is `/school`.
- `SchoolGuard` sends signed-out visitors to login and tells other roles the page is for school
  accounts. Server routes are `school_admin` only and scoped to that admin’s organisation.
- Account menu / shell: school admins do not see Profile, Rewards, Leaderboard, streak or XP
  (#540). Parents and teachers already had the same treatment (#426, #430).

## HTTP contract

| Method & path | Body | Response |
|---------------|------|----------|
| `GET /api/school` | — | organisation overview |
| `PATCH /api/school` | `{ name }` | `{ name, teacherLicenceLimit }` |
| `GET /api/school/teachers` | — | `{ teachers: TeacherAccount[] }` |
| `POST /api/school/teachers` | `{ email }` | `201 TeacherAccount` (or `200` if already linked) |
| `DELETE /api/school/teachers/:id` | — | `204` |
| `GET /api/school/classes` | — | `{ classes: [{ teacherId, teacherName, code, studentCount }] }` |
| `GET /api/school/reports` | — | `{ students: [{ id, name, email, teacherName, topicsCompleted, activitiesWeek, minutesWeek }] }` |

Overview: `{ name, teacherLicenceLimit, teacherLicenceUsed, teacherCount, classCount, studentCount, plan, hasActiveSubscription }`.
`TeacherAccount`: `{ id, name, email, linkedAt, classCode, studentCount }`.

Errors use `{ code, message }` with `SCHOOL_HUB_` prefixes. Linking looks up `User` with
`role: 'teacher'` by email. A school cannot see another school’s teachers or students.
Default licence cap is 10 (`SCHOOL_HUB_LICENCE_LIMIT` when it is full).

School sign-up (`I'm signing up my school`) creates a `school_admin` session with
`organisationName` and lands on `/school`.
