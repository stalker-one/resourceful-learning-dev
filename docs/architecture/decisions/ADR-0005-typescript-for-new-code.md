# ADR-0005 — TypeScript for all new client and server code

**Status:** Accepted · **Date:** 2026-09-11

## Context
The client is JSX and the server is plain ESM JavaScript. The roadmap adds many new modules with shared contracts between client, server and engine (Pydantic).

## Decision
- All **new** files on the client and server are TypeScript (`.ts`/`.tsx`) with `strict: true`.
- Legacy `.js`/`.jsx` files are migrated **only** when a file is substantially reworked under its own issue — never as a drive-by change.
- Request/response contracts are defined once with `zod` on the server and their inferred types are shared with the client; the engine mirrors them with Pydantic and documents JSON examples in the tool spec.
- Toolchain: Vite handles TS in the client; the server runs with `tsx` in development and compiles with `tsc` for production images; ESLint with `typescript-eslint` in both.

## Consequences
- Mixed JS/TS codebase for a while; `allowJs` keeps builds working.
- Contract drift between services is caught at compile time on the JS side and at test time against the engine.
