# Tool suggestions

Learners suggest new tools and games from the **Tools & Games** hub (**Suggest a tool or game**). Ideas are moderated in **Admin → Tool suggestions** before they appear in the public list.

## API

| Method | Path | Auth |
|--------|------|------|
| GET | `/api/tool-suggestions?tab=popular\|latest\|mine` | Optional (mine requires session) |
| POST | `/api/tool-suggestions` | Session |
| POST | `/api/tool-suggestions/:id/upvote` | Session |
| GET/POST | `/api/tool-suggestions/:id/comments` | GET optional; POST session |
| GET/PATCH | `/api/admin/tool-suggestions` | Admin cookie |
| PATCH | `/api/admin/tool-suggestions/comments/:id` | Admin cookie (`hidden: false` releases a comment) |

New comments are **hidden until an admin releases them**; authors see their own pending comment. Writes are capped per learner per UTC day (suggestions and comments).

Mounted with the `tools-hub` feature flag. Admin routes live under `/api/admin/tool-suggestions` only (they do not wrap all of `/api/admin`).
