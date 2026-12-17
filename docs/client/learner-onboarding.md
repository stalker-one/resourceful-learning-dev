# Learner onboarding and year group

New **student** accounts are sent to `/onboarding` after sign-up or sign-in until they choose a key stage, year group (Resource Hub codes such as `KS3` and `Year 8`), and a learning focus. The key-stage picker always offers **EYFS** even when the Resource Hub list starts at KS1; if EYFS years are missing from the mirror it falls back to Nursery and Reception (#786) without calling the years API (that path 404s and used to show a false error — #794). **Nursery** and **Reception** always map to EYFS for Skill Quest landing and grade pick — they never fall through to the Year 7 default (#791).

Student register clears any leftover year / onboarding flags in this browser (e.g. from a previous child session), and `?next=` values that belong to another role (`/parent`, `/teacher`, `/school`, `/admin`) are ignored so a signup started from the parent hub still lands on onboarding / Skill Quest (#776).

Values are stored in the learner's local profile — one local storage object per signed-in account, `studentProfile:<userId>` (a guest uses plain `studentProfile`). `utils/profile.js` switches to the right one whenever the session changes (`setProfileOwner`), so two learners sharing a computer never see each other's year group, revision plans, streak, friends or past paper marks (#1073). The old shared object moves to the first account that signs in after the change, once, and is then cleared:

| Field | Purpose |
|-------|---------|
| `keyStage` | Hub key-stage code (e.g. `KS3`) |
| `yearGroupName` | Hub year label (e.g. `Year 8`) — used for leaderboards and tool defaults |
| `learningFocus` | `maths`, `english`, `science`, `exams`, or `explore` |
| `onboardingComplete` | Set when onboarding finishes or the learner saves their year on the profile |

Finishing onboarding navigates to Skill Quest with the chosen `keyStage` and `year` in the URL (computed **after** save) so the board auto-selects that year instead of leaving “Select Year” empty (#796). It also resolves the year label (e.g. Nursery) to a CMS grade id from `/api/key-stages` and stores it so the year picker and subjects load (#798).

Learners can update key stage and year on **Profile** via **Change** next to the year group chip. Saving dispatches `profile:curriculum` so leaderboard scope refreshes.

Server-side learning profile (#34) will replace local storage later; until then this closes the gap described in #284.
