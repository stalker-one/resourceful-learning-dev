# Architecture decision records

| ADR | Title | Status |
|-----|-------|--------|
| [0001](ADR-0001-database-split.md) | MongoDB stays for the product; PostgreSQL + pgvector for the AI engine | Accepted |
| [0002](ADR-0002-resource-hub-source-of-truth.md) | Resource Hub is the only curriculum source for new tools | Accepted |
| [0003](ADR-0003-express-gateway-internal-engine.md) | Express is the public gateway; the engine is internal | Accepted |
| [0004](ADR-0004-unified-auth-rbac.md) | One session model with refresh tokens and RBAC + schools | Accepted (amended by 0007, 0008) |
| [0005](ADR-0005-typescript-for-new-code.md) | TypeScript for all new client/server code | Accepted |
| [0006](ADR-0006-gemini-models-and-generation-pipeline.md) | Gemini via a provider abstraction; generate → validate → repair | Accepted |
| [0007](ADR-0007-session-rules.md) | Session rules: one active session, a 3-day idle window, a 90-day cap | Accepted (idle window amended by 0008) |
| [0008](ADR-0008-thirty-day-idle-window.md) | A 30-day idle window, and the legacy cookie renewed on refresh | Accepted |

Format: Context · Decision · Consequences · Alternatives considered. New ADRs get the next number; superseding an ADR links both ways.
