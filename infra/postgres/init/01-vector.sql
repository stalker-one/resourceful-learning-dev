-- Runs once, on first start of an empty pg_data volume (docker-entrypoint-initdb.d).
-- The pgvector image ships the extension; it still has to be enabled per database.
CREATE EXTENSION IF NOT EXISTS vector;
