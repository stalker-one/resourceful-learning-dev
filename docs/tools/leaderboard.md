# Student Leaderboards (`leaderboard`)

Students compare real Skill Quest XP on `/leaderboard`. Parents and teachers may open authorised
boards for a linked child or class. They never earn XP, keep streaks, collect trophies or appear
as ranked competitors.

## Categories

| Scope | Who is listed |
|-------|----------------|
| **Friends** | Mutual approved friends only (both students listed each other). No privacy toggle — friends who are not mutual stay off the board. |
| **My Class** | Students who share a teacher link (`TeacherStudent`). Honours the **My Class** toggle except for an authorised parent/teacher view of that child or class. |
| **My Year** | Students with the same year group (Parent Hub year or the student's saved year). Honours the **My Year** toggle. |
| **All Students** | Student accounts on the platform. Honours the **All Students** toggle. |

Selecting a category reloads rankings in place. Rankings use lifetime XP, highest to lowest. Equal
XP shares a rank; the next distinct total skips ahead (1, 1, 3). A student with no Skill Quest XP
keeps a **0** on their own row; other empty accounts get a stable stand-in total so the board is
not a wall of zeros. **My Year** lists only students whose saved year matches the viewer's
(the same text, ignoring case and extra spaces). A student with no year saved stays off every
year board, and a viewer with no year sees the empty "set your year" state.

## Privacy

Independent persisted toggles on `leaderboard_settings`: All Students, My Year, My Class. Default
is **on**. Opting out removes that student from that board's participant list. XP, levels and
trophies are unchanged. The Friends board never uses those toggles.

Public rows are `{ id, displayName, avatar, rank, xp }` only. Email, passwords and private profile
fields never leave the API.

## HTTP contract

| Method & path | Who | Body / query | Response |
|---------------|-----|--------------|----------|
| `GET /api/leaderboard` | student, parent, teacher | `scope=friends\|class\|year\|all`, optional `childId` | Board payload |
| `PATCH /api/leaderboard/privacy` | student | `{ all?, year?, class?, yearGroup? }` | `{ privacy }` |
| `PUT /api/leaderboard/friends` | student | `{ friendIds: string[] }` | `{ friendIds }` (existing student ids only) |

Parents pass `childId` for a linked child (`ParentChild`). Teachers see their linked class on
`scope=class` and are omitted from `entries` / `me`. Other roles receive `403`.

The flag `leaderboard` is on by default and stays on if a production `FEATURES_ENABLED` allowlist
omits it.

## Client

`client/src/features/leaderboard` — two-column page (categories / rankings + settings), podium for
the top three, a **Your rank** panel, privacy switches, and safety notes. `/leaderboard` is behind
`RequireAuth`. The account menu keeps **Leaderboard** for students and adds a read-only entry for
parents (**Children's leaderboard**) and teachers (**Class leaderboard**).
