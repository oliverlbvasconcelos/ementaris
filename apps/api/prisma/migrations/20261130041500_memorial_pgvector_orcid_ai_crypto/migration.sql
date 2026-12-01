-- Memorial Técnico alignment: pgvector hybrid search, curator ORCID credit, AES-256-GCM institutional AI key storage, and deduplication indexes

DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS vector;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'pgvector extension not available on this PostgreSQL build; JSONB semantic vectors remain active.';
END
$$;

-- Curator ORCID nominal credit
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "orcid_url" TEXT;

-- Semantic embedding vector for hybrid (lexical + semantic) search on StudyUnit
ALTER TABLE "study_units" ADD COLUMN IF NOT EXISTS "embedding_vector" JSONB;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') THEN
    ALTER TABLE "study_units" ADD COLUMN IF NOT EXISTS "embedding_pgvector" vector(128);
  END IF;
END
$$;

-- AES-256-GCM encrypted institutional AI API key & provider override
ALTER TABLE "governance_settings" ADD COLUMN IF NOT EXISTS "encrypted_ai_api_key" TEXT;
ALTER TABLE "governance_settings" ADD COLUMN IF NOT EXISTS "ai_api_key_hint" TEXT;
ALTER TABLE "governance_settings" ADD COLUMN IF NOT EXISTS "ai_api_url" TEXT;
ALTER TABLE "governance_settings" ADD COLUMN IF NOT EXISTS "ai_model" TEXT;

-- Performance & deduplication indexes
CREATE INDEX IF NOT EXISTS "pautas_engine_id_payload_hash_idx" ON "pautas"("engine_id", "payload_hash");
CREATE INDEX IF NOT EXISTS "study_unit_comments_parent_id_idx" ON "study_unit_comments"("parent_id");
