-- CreateEnum
CREATE TYPE "CollaboratorStatus" AS ENUM ('NONE', 'PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "StudyUnitStatus" AS ENUM ('DRAFT_PENDING_CURATION', 'APPROVED_PUBLISHED', 'REJECTED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "EngineVisibility" AS ENUM ('PRIVATE', 'COMMUNITY_PENDING', 'COMMUNITY_APPROVED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Perspective" ADD VALUE 'COLLABORATOR';
ALTER TYPE "Perspective" ADD VALUE 'HUB_ADMIN';

-- AlterTable
ALTER TABLE "course_classes" ADD COLUMN     "is_public" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "mrac_criteria" JSONB;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "cloud_plan_active" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "collaborator_areas" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "collaborator_status" "CollaboratorStatus" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "github_url" TEXT,
ADD COLUMN     "is_hub_admin" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lattes_url" TEXT,
ADD COLUMN     "linkedin_url" TEXT;

-- CreateTable
CREATE TABLE "knowledge_areas" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#2A594B',
    "is_default" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "editorial_engines" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "area_slug" TEXT NOT NULL,
    "owner_user_id" TEXT NOT NULL,
    "organization_id" TEXT,
    "source_slugs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "prompt_template" TEXT NOT NULL,
    "prompt_version" TEXT NOT NULL DEFAULT 'mrac-prompt@1.4.0',
    "model_name" TEXT NOT NULL DEFAULT 'editorial-engine-v2',
    "mrac_weights" JSONB NOT NULL,
    "rules" JSONB NOT NULL DEFAULT '{}',
    "visibility" "EngineVisibility" NOT NULL DEFAULT 'PRIVATE',
    "institution_approved" BOOLEAN NOT NULL DEFAULT false,
    "imported_from_id" TEXT,
    "token_budget_monthly" INTEGER NOT NULL DEFAULT 100000,
    "tokens_used" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "editorial_engines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_units" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "summary" TEXT NOT NULL,
    "argumentation" TEXT NOT NULL,
    "area_slug" TEXT NOT NULL,
    "organization_id" TEXT,
    "program_id" TEXT,
    "component_id" TEXT,
    "engine_id" TEXT,
    "author_user_id" TEXT,
    "status" "StudyUnitStatus" NOT NULL DEFAULT 'DRAFT_PENDING_CURATION',
    "verified_facts" JSONB NOT NULL,
    "interpretations" JSONB NOT NULL,
    "uncertainties" JSONB NOT NULL,
    "cited_sources" JSONB NOT NULL,
    "practical_activity" TEXT,
    "mrac_score" DOUBLE PRECISION NOT NULL DEFAULT 0.8,
    "mrac_breakdown" JSONB NOT NULL,
    "link_type" TEXT NOT NULL DEFAULT 'explicita',
    "prompt_version" TEXT NOT NULL DEFAULT 'mrac-prompt@1.4.0',
    "model_used" TEXT NOT NULL DEFAULT 'editorial-engine-v2',
    "tokens_consumed" INTEGER NOT NULL DEFAULT 0,
    "curated_by_id" TEXT,
    "curated_at" TIMESTAMP(3),
    "curation_checklist" JSONB,
    "curation_decision_note" TEXT,
    "credit_minutes_awarded" INTEGER NOT NULL DEFAULT 0,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_unit_stars" (
    "id" TEXT NOT NULL,
    "unit_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "study_unit_stars_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_unit_comments" (
    "id" TEXT NOT NULL,
    "unit_id" TEXT NOT NULL,
    "class_id" TEXT,
    "author_user_id" TEXT NOT NULL,
    "parent_id" TEXT,
    "content" TEXT NOT NULL,
    "suggested_source_url" TEXT,
    "is_hidden" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_unit_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_study_units" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "unit_id" TEXT NOT NULL,
    "shared_by_user_id" TEXT NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_study_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "collaborator_applications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "requested_areas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "motivation" TEXT NOT NULL,
    "lattes_url" TEXT,
    "github_url" TEXT,
    "linkedin_url" TEXT,
    "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
    "reviewed_by_id" TEXT,
    "review_notes" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "collaborator_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_settings" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "sync_enabled" BOOLEAN NOT NULL DEFAULT false,
    "sync_hub_url" TEXT,
    "lgpd_anonymize_users" BOOLEAN NOT NULL DEFAULT true,
    "monthly_token_limit" INTEGER NOT NULL DEFAULT 1000000,
    "mrac_default_criteria" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_areas_slug_key" ON "knowledge_areas"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "editorial_engines_slug_key" ON "editorial_engines"("slug");

-- CreateIndex
CREATE INDEX "editorial_engines_owner_user_id_idx" ON "editorial_engines"("owner_user_id");

-- CreateIndex
CREATE INDEX "editorial_engines_visibility_idx" ON "editorial_engines"("visibility");

-- CreateIndex
CREATE INDEX "editorial_engines_area_slug_idx" ON "editorial_engines"("area_slug");

-- CreateIndex
CREATE UNIQUE INDEX "study_units_code_key" ON "study_units"("code");

-- CreateIndex
CREATE INDEX "study_units_status_area_slug_idx" ON "study_units"("status", "area_slug");

-- CreateIndex
CREATE INDEX "study_units_curated_by_id_idx" ON "study_units"("curated_by_id");

-- CreateIndex
CREATE INDEX "study_units_organization_id_idx" ON "study_units"("organization_id");

-- CreateIndex
CREATE INDEX "study_unit_stars_user_id_idx" ON "study_unit_stars"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "study_unit_stars_unit_id_user_id_key" ON "study_unit_stars"("unit_id", "user_id");

-- CreateIndex
CREATE INDEX "study_unit_comments_unit_id_class_id_idx" ON "study_unit_comments"("unit_id", "class_id");

-- CreateIndex
CREATE INDEX "class_study_units_class_id_idx" ON "class_study_units"("class_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_study_units_class_id_unit_id_key" ON "class_study_units"("class_id", "unit_id");

-- CreateIndex
CREATE INDEX "collaborator_applications_status_idx" ON "collaborator_applications"("status");

-- CreateIndex
CREATE INDEX "collaborator_applications_user_id_idx" ON "collaborator_applications"("user_id");

-- AddForeignKey
ALTER TABLE "editorial_engines" ADD CONSTRAINT "editorial_engines_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "editorial_engines" ADD CONSTRAINT "editorial_engines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_units" ADD CONSTRAINT "study_units_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_units" ADD CONSTRAINT "study_units_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "academic_programs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_units" ADD CONSTRAINT "study_units_component_id_fkey" FOREIGN KEY ("component_id") REFERENCES "curriculum_components"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_units" ADD CONSTRAINT "study_units_engine_id_fkey" FOREIGN KEY ("engine_id") REFERENCES "editorial_engines"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_units" ADD CONSTRAINT "study_units_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_units" ADD CONSTRAINT "study_units_curated_by_id_fkey" FOREIGN KEY ("curated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_unit_stars" ADD CONSTRAINT "study_unit_stars_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "study_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_unit_stars" ADD CONSTRAINT "study_unit_stars_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_unit_comments" ADD CONSTRAINT "study_unit_comments_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "study_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_unit_comments" ADD CONSTRAINT "study_unit_comments_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "course_classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_unit_comments" ADD CONSTRAINT "study_unit_comments_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_study_units" ADD CONSTRAINT "class_study_units_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "course_classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_study_units" ADD CONSTRAINT "class_study_units_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "study_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_study_units" ADD CONSTRAINT "class_study_units_shared_by_user_id_fkey" FOREIGN KEY ("shared_by_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collaborator_applications" ADD CONSTRAINT "collaborator_applications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collaborator_applications" ADD CONSTRAINT "collaborator_applications_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
