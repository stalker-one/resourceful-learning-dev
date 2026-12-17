# ADR-0001 — MongoDB stays for the product; PostgreSQL + pgvector for the AI engine

**Status:** Accepted · **Date:** 2026-09-11

## Context
The existing platform (users, Skill Quest, packs, past papers, Stripe subscriptions, admin CMS) runs on MongoDB/Mongoose and is in production. The new AI engine needs relational curriculum mirroring, vector search for RAG over Resource Hub slides, and a generation cache. A full migration to PostgreSQL was considered.

## Decision
- **MongoDB** remains the system of record for the Express server: users, schools, sessions, subscriptions, Skill Quest content and progress, packs, past papers, the One Learning Profile, and metadata of tool artefacts.
- **PostgreSQL 17 with pgvector** is introduced, **owned exclusively by the engine**: Resource Hub mirror tables, document chunks + embeddings, generation cache, prompt/version metadata, engine jobs, per-tool tables.
- The server never connects to PostgreSQL; the engine never connects to MongoDB. Cross-store references use stable ids (hub ids, Mongo ObjectIds as strings) carried in API payloads.

## Consequences
- No migration risk for the live product; the engine can be built in parallel.
- Two databases to operate (backups, monitoring) — covered in the Docker/infra work.
- Reports that join product data with engine data are built at the API layer, not in SQL.

## Alternatives considered
- Migrate everything to PostgreSQL (cleaner long-term, but a multi-week migration blocking the tools roadmap) — deferred; may be revisited after v1.0.
- MongoDB Atlas Vector Search for RAG — rejected: keeps the engine tied to Mongo and lacks the SQL modelling needed for the curriculum mirror.
