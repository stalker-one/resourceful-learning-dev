# Dependencies and security alerts

Two npm workspaces, each with its own lock file: `client/` and `server/`. The engine's Python
dependencies live in `engine/requirements*.txt` and are checked by `pip-audit` in CI.

**Both lock files must be written by npm 11.6.1.** That is the version pinned in `client/Dockerfile`
and installed by CI before `npm ci`. A lock written by a different npm resolves peers differently
and `npm ci` then refuses it with `can only install packages when your package.json and
package-lock.json are in sync`.

## Keeping the alert count at zero

The `Release gate` check on a release into `master` runs `npm audit --audit-level=high` in each workspace. The target is
stricter than the gate: **zero vulnerabilities at every level**, so that a new `high` is visible the
moment it lands instead of hiding behind a backlog of moderates.

Most alerts are transitive packages whose parents already allow the patched version, so the first
thing to try is always:

```bash
cd client && npm update && npm audit
cd server && npm update && npm audit
```

That cleared 44 of the 49 alerts open on 2026-11-05 (#834), including both criticals —
`shell-quote` under `concurrently` and `proxy-addr` under `express`.

When a refresh is not enough, the parent pins the vulnerable version exactly. Use an `overrides`
entry **scoped to that parent** rather than a bare top-level one: a top-level override applies to
every copy in the tree, including the ones that want a different major.

## The overrides in place, and when each can go

### `client/package.json`

| Override | Why | Remove when |
|---|---|---|
| `canvas: file:./stubs/canvas` | jsdom loads the native node-canvas binding if it is present, which crashes Vitest on Windows. The stub is an empty package. | Never, unless a test needs a real canvas. |
| `@typescript-eslint/typescript-estree` → `minimatch: ^11.0.4` | GHSA-g3hv-75wg-m249 (globparts amplification) is fixed in minimatch 11.0.1, and `typescript-estree` still asks for `^10.2.2` as of typescript-eslint 8.72.1. | typescript-eslint moves to minimatch 11. |

A `brace-expansion: ^1.1.18` override used to sit here too. It held the whole family on 1.x, which
is why three separate 1.1.x advisories kept appearing against it. It was removed in #834: plain
resolution now gives `brace-expansion@1.1.21` to `minimatch@3` and `5.0.12` to `minimatch@11`, both
patched.

### `server/package.json`

| Override | Why | Remove when |
|---|---|---|
| `nodemon` → `minimatch: ^11.0.4` | Same minimatch advisory; nodemon asks for `^10.2.1`. | nodemon moves to minimatch 11. |
| `@typescript-eslint/typescript-estree` → `minimatch: ^11.0.4` | As in the client. | As in the client. |
| `csurf` → `cookie: ^0.7.2` | `csurf@1.11.0` pins `cookie` at exactly `0.4.0`, which carries GHSA-pxg6-pf52-xh8x, and csurf is unmaintained — no version of it reaches 0.7.x. | The session rewrite drops csurf (Sprint 2). |

`express` needs no override: `^4.22.2` reaches **4.22.3**, which widens its own `qs` range to
`~6.16.0` and brings `proxy-addr@2.0.8` and `body-parser@1.20.9` with it. An Express 5 migration is
a separate decision (#824), not a prerequisite for a clean audit.

## Dependabot

`.github/dependabot.yml` watches `client/`, `server/`, `engine/` and `.github/workflows`, weekly,
targeting `dev`, with minor and patch updates grouped per workspace. Its default limit of five open
PRs per ecosystem applies, so a long tail waits its turn — which is one reason to run `npm update`
by hand rather than merging bumps one at a time.

Two things to know when reviewing its PRs:

- **It cannot always produce a usable lock.** `npm ci` on a Dependabot branch may fail with
  `Missing: … from lock file`. On #831 (msw 2 → 3) the cause was `@vitest/mocker`'s *optional* peer
  on `msw@^2.4.9`: npm 11.6.1 wants a second, nested msw 2 tree, which Dependabot's lock does not
  contain. Such a PR is not mergeable until the peer range moves upstream.
- **`commit-policy` is skipped for `*[bot]` authors** (#832), because Dependabot's multi-line commit
  body is not ours to change. Everything else is checked exactly as for a human PR.
