# Resourceful Learning — Documentation

Everything about how the system is built and how work happens. Start with the workflow, then the architecture, then the guide for the service you are changing.

| Section | What you will find |
|---------|--------------------|
| [workflow/](workflow/) | [GitHub workflow](workflow/github-workflow.md) · [Commit & PR rules](workflow/commit-and-pr-rules.md) · [Definition of done](workflow/definition-of-done.md) · [Feature module standard](workflow/feature-module-standard.md) · [Agent operating rules](workflow/agent-operating-rules.md) · [Git cheatsheet](workflow/git-cheatsheet.md) · [Ownership & sprints](workflow/ownership-and-sprints.md) |
| [architecture/](architecture/) | [System overview](architecture/overview.md) · [Roles & permissions](architecture/roles-and-permissions.md) · [Decision records (ADRs)](architecture/decisions/) |
| [client/](client/README.md) | React app structure, styling system, feature folders, testing · [Accessibility](client/accessibility.md) |
| [server/](server/README.md) | Express gateway: modules, auth, validation, engine gateway, testing |
| [engine/](engine/README.md) | Python AI engine: tools, generation pipeline, Resource Hub sync, RAG, caching |
| [infra/](infra/) | [Docker Compose](infra/docker.md) · [CI/CD](infra/ci-cd.md) · [Environments & variables](infra/environments.md) |
| [tools/](tools/README.md) | Product tool catalogue, phases, and one spec per tool |
| [roadmap/](roadmap/sprints.md) | Sprint plan mirrored from GitHub milestones |

## Conventions for docs

- One topic per file; link rather than duplicate.
- Update the doc in the same PR as the code it describes.
- Decisions that change the architecture get an ADR (`architecture/decisions/ADR-NNNN-title.md`); never edit an accepted ADR — supersede it.
- Never put secrets, real hostnames of private services, or credentials in docs.
