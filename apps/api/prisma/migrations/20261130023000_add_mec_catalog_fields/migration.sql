-- Enable extensions for fast accent-insensitive and trigram search
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- Immutable unaccent wrapper for functional GIN/B-Tree indexes
CREATE OR REPLACE FUNCTION public.f_unaccent(text)
RETURNS text
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
AS $$
  SELECT public.unaccent('public.unaccent', $1);
$$;

-- AlterTable organizations: allow nullable created_by_id and add official e-MEC / INEP fields
ALTER TABLE "organizations"
  DROP CONSTRAINT IF EXISTS "organizations_created_by_id_fkey";

ALTER TABLE "organizations"
  ALTER COLUMN "created_by_id" DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS "mec_ies_code" INTEGER,
  ADD COLUMN IF NOT EXISTS "acronym" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "category" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "organization_type" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "uf" CHAR(2),
  ADD COLUMN IF NOT EXISTS "municipality" VARCHAR(200),
  ADD COLUMN IF NOT EXISTS "municipality_ibge_code" VARCHAR(20),
  ADD COLUMN IF NOT EXISTS "status" VARCHAR(32) NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS "source" VARCHAR(64);

ALTER TABLE "organizations"
  ADD CONSTRAINT "organizations_created_by_id_fkey"
  FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable academic_programs: add official e-MEC / INEP course fields
ALTER TABLE "academic_programs"
  ADD COLUMN IF NOT EXISTS "mec_course_code" INTEGER,
  ADD COLUMN IF NOT EXISTS "degree" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "modality" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "cine_area_code" VARCHAR(32),
  ADD COLUMN IF NOT EXISTS "cine_area_name" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "ementaris_area_slug" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "uf" CHAR(2),
  ADD COLUMN IF NOT EXISTS "municipality" VARCHAR(200),
  ADD COLUMN IF NOT EXISTS "status" VARCHAR(32) NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS "source" VARCHAR(64);

-- Unique & B-Tree indexes on organizations
CREATE UNIQUE INDEX IF NOT EXISTS "organizations_mec_ies_code_key" ON "organizations"("mec_ies_code");
CREATE INDEX IF NOT EXISTS "organizations_uf_idx" ON "organizations"("uf");
CREATE INDEX IF NOT EXISTS "organizations_category_idx" ON "organizations"("category");
CREATE INDEX IF NOT EXISTS "organizations_status_idx" ON "organizations"("status");
CREATE INDEX IF NOT EXISTS "organizations_source_idx" ON "organizations"("source");

-- Trigram GIN indexes for instant accent-insensitive search on organizations
CREATE INDEX IF NOT EXISTS "organizations_name_trgm_idx"
  ON "organizations" USING GIN (lower(public.f_unaccent("name")) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "organizations_acronym_trgm_idx"
  ON "organizations" USING GIN (lower(public.f_unaccent(COALESCE("acronym", ''))) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "organizations_municipality_trgm_idx"
  ON "organizations" USING GIN (lower(public.f_unaccent(COALESCE("municipality", ''))) gin_trgm_ops);

-- Unique & B-Tree indexes on academic_programs
CREATE UNIQUE INDEX IF NOT EXISTS "academic_programs_mec_course_code_key" ON "academic_programs"("mec_course_code");
CREATE INDEX IF NOT EXISTS "academic_programs_uf_idx" ON "academic_programs"("uf");
CREATE INDEX IF NOT EXISTS "academic_programs_modality_idx" ON "academic_programs"("modality");
CREATE INDEX IF NOT EXISTS "academic_programs_ementaris_area_slug_idx" ON "academic_programs"("ementaris_area_slug");
CREATE INDEX IF NOT EXISTS "academic_programs_status_idx" ON "academic_programs"("status");

-- Trigram GIN indexes for instant accent-insensitive search on academic_programs
CREATE INDEX IF NOT EXISTS "academic_programs_name_trgm_idx"
  ON "academic_programs" USING GIN (lower(public.f_unaccent("name")) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "academic_programs_municipality_trgm_idx"
  ON "academic_programs" USING GIN (lower(public.f_unaccent(COALESCE("municipality", ''))) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "academic_programs_cine_area_name_trgm_idx"
  ON "academic_programs" USING GIN (lower(public.f_unaccent(COALESCE("cine_area_name", ''))) gin_trgm_ops);

