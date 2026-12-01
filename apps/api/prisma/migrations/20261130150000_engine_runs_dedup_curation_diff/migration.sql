-- Motor editorial: execuções reais, dedup rígido, cursores de paginação por fonte
CREATE TABLE IF NOT EXISTS "engine_runs" (
  "id" TEXT NOT NULL,
  "engine_id" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'running',
  "trigger" TEXT NOT NULL DEFAULT 'manual',
  "current_worker" INTEGER NOT NULL DEFAULT 1,
  "current_message" TEXT,
  "topic" TEXT,
  "query_used" TEXT,
  "planned_count" INTEGER NOT NULL DEFAULT 0,
  "collected_count" INTEGER NOT NULL DEFAULT 0,
  "duplicates_skipped" INTEGER NOT NULL DEFAULT 0,
  "verified_count" INTEGER NOT NULL DEFAULT 0,
  "scored_count" INTEGER NOT NULL DEFAULT 0,
  "retained_count" INTEGER NOT NULL DEFAULT 0,
  "drafts_created" INTEGER NOT NULL DEFAULT 0,
  "pages_fetched" INTEGER NOT NULL DEFAULT 0,
  "warnings" JSONB NOT NULL DEFAULT '[]',
  "events" JSONB NOT NULL DEFAULT '[]',
  "error" TEXT,
  "started_by_user_id" TEXT,
  "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finished_at" TIMESTAMP(3),
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "engine_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "engine_runs_engine_id_fkey" FOREIGN KEY ("engine_id") REFERENCES "editorial_engines"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "engine_runs_engine_id_started_at_idx" ON "engine_runs"("engine_id", "started_at");
CREATE INDEX IF NOT EXISTS "engine_runs_engine_id_status_idx" ON "engine_runs"("engine_id", "status");

ALTER TABLE "editorial_engines" ADD COLUMN IF NOT EXISTS "source_cursors" JSONB NOT NULL DEFAULT '{}';

ALTER TABLE "pautas" ADD COLUMN IF NOT EXISTS "source_canonical_hash" TEXT;

-- Backfill (melhor esforço): hash de DOI normalizado, senão URL normalizada, senão título normalizado.
-- Duplicatas legadas dentro do mesmo motor ficam com hash NULL (preservadas, mas fora do índice único).
WITH base AS (
  SELECT "id", "engine_id", "created_at",
    encode(sha256(convert_to(
      COALESCE(
        NULLIF(CASE WHEN lower(regexp_replace(COALESCE("persistent_id",''), '^(https?://(dx\.)?doi\.org/|doi:)', '', 'i')) ~ '^10\.'
                    THEN lower(trim(regexp_replace(COALESCE("persistent_id",''), '^(https?://(dx\.)?doi\.org/|doi:)', '', 'i'))) ELSE '' END, ''),
        NULLIF(lower(trim(regexp_replace(regexp_replace(COALESCE("url",''), '^https?://(www\.)?', '', 'i'), '[#?].*$|/+$', '', 'g'))), ''),
        lower(trim(regexp_replace("title", '\s+', ' ', 'g')))
      ), 'UTF8')), 'hex') AS h
  FROM "pautas"
), ranked AS (
  SELECT "id", h, row_number() OVER (PARTITION BY "engine_id", h ORDER BY "created_at" ASC, "id" ASC) AS rn FROM base
)
UPDATE "pautas" p SET "source_canonical_hash" = r.h FROM ranked r WHERE p."id" = r."id" AND r.rn = 1;

CREATE UNIQUE INDEX IF NOT EXISTS "pautas_engine_canonical_hash_key" ON "pautas"("engine_id", "source_canonical_hash");
CREATE INDEX IF NOT EXISTS "pautas_engine_id_stage_created_at_idx" ON "pautas"("engine_id", "stage", "created_at");

-- Trilha de auditoria por worker com tempos reais
ALTER TABLE "pauta_audit_steps"
  ADD COLUMN IF NOT EXISTS "run_id" TEXT,
  ADD COLUMN IF NOT EXISTS "started_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "finished_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "duration_ms" INTEGER;

-- Curadoria: snapshot da IA, diff humano e notas
ALTER TABLE "study_units"
  ADD COLUMN IF NOT EXISTS "ai_original_snapshot" JSONB,
  ADD COLUMN IF NOT EXISTS "human_edits_diff" JSONB,
  ADD COLUMN IF NOT EXISTS "curator_notes" TEXT;
CREATE INDEX IF NOT EXISTS "study_units_status_created_at_idx" ON "study_units"("status", "created_at");
CREATE INDEX IF NOT EXISTS "study_units_status_published_at_idx" ON "study_units"("status", "published_at");

-- Busca e-MEC: índices de apoio para listagem de cursos por IES
CREATE INDEX IF NOT EXISTS "academic_programs_org_status_name_idx" ON "academic_programs"("organization_id", "status", "name");
