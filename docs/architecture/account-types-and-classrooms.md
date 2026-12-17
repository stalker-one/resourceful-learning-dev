# Account types and classroom membership

Canonical rules (see also #30, #499):

- **One student user** per learner — classroom join adds a `ClassroomMember` row, never a new `User`.
- **Class codes** are unique (e.g. `KAREN-7B24`); validated server-side before linking.
- **Teacher visibility** is learning data only (time, topics, activities, progress / leaderboard when enabled). Joining a class does **not** grant access to student passwords, billing, or account settings.
- **Limits** live in `server/src/core/accountPlans/config.ts` (prices, family child cap, teacher classroom cap, students per class).

## API (phase 1 — #499)

| Method | Path | Role | Purpose |
|--------|------|------|---------|
| POST | `/api/classrooms` | teacher | Create classroom + code (enforces teacher tier limit) |
| GET | `/api/classrooms` | teacher | List own classrooms + member counts |
| POST | `/api/classrooms/join` | student | Join by code |
| GET | `/api/classrooms/memberships` | student | List joined classrooms |
| GET | `/api/classrooms/:id/students` | teacher | Roster for one class |
| POST | `/api/classrooms/:id/reset-code` | teacher | New unique class code |
| PATCH | `/api/classrooms/:id` | teacher | Rename classroom (`{ name }`) (#804) |
| DELETE | `/api/classrooms/:id` | teacher | Delete classroom and its memberships (#804) |

## School / tuition centre (Pro Teacher)

Configured in `server/src/core/accountPlans/config.ts`:

- **4 Pro Teacher licences:** £349 (AED 1,750)
- **Each additional licence:** +£80
- Each licensed teacher (`subscriptionPlan: school-pro-teacher`, active): **5 classrooms**, **30 students** per class, teaching resources access
- `GET /api/teacher/overview` — time spent and tasks completed (from `learning_activity`) for classroom students

Stripe SKUs and school admin provisioning follow in #30 / billing issues.
