-- CreateEnum
CREATE TYPE "DocumentFormat" AS ENUM ('PDF', 'DOCX', 'CSV', 'XLSX');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('UPLOADED', 'EXTRACTED', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'FAILED');

-- CreateEnum
CREATE TYPE "ReviewDecision" AS ENUM ('IN_REVIEW', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "SourceCategory" AS ENUM ('BRAZILIAN_PUBLIC', 'INTERNATIONAL_ACADEMIC', 'CODE_REPOSITORY', 'RSS_FEED', 'CUSTOM');

-- CreateEnum
CREATE TYPE "SourceOperationalStatus" AS ENUM ('ACTIVE', 'DEGRADED', 'INACTIVE');

-- CreateEnum
CREATE TYPE "SourceAuthType" AS ENUM ('NONE', 'API_KEY', 'USER_AGENT');

-- CreateEnum
CREATE TYPE "SourceLinkType" AS ENUM ('PRIMARY_BIBLIOGRAPHY', 'COMPLEMENTARY', 'REGULATORY', 'RESEARCH');

-- CreateEnum
CREATE TYPE "ProposalStatus" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'REJECTED', 'APPLIED');

-- CreateTable
CREATE TABLE "documents" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "uploaded_by_id" TEXT NOT NULL,
    "program_id" TEXT,
    "base_curriculum_id" TEXT,
    "approved_curriculum_id" TEXT,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "format" "DocumentFormat" NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "status" "DocumentStatus" NOT NULL DEFAULT 'UPLOADED',
    "duplicate_of_id" TEXT,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_extractions" (
    "id" TEXT NOT NULL,
    "document_id" TEXT NOT NULL,
    "raw_text" TEXT NOT NULL,
    "detected_program_name" TEXT,
    "detected_version_code" TEXT,
    "items" JSONB NOT NULL,
    "diff_summary" JSONB,
    "overall_confidence" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "warnings" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_extractions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_reviews" (
    "id" TEXT NOT NULL,
    "document_id" TEXT NOT NULL,
    "reviewer_id" TEXT NOT NULL,
    "decision" "ReviewDecision" NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sources" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "SourceCategory" NOT NULL,
    "description" TEXT NOT NULL,
    "documentation_url" TEXT,
    "official_url" TEXT NOT NULL,
    "license" TEXT NOT NULL,
    "auth_type" "SourceAuthType" NOT NULL DEFAULT 'NONE',
    "rate_limit_per_minute" INTEGER NOT NULL DEFAULT 30,
    "update_frequency" TEXT NOT NULL,
    "operational_status" "SourceOperationalStatus" NOT NULL DEFAULT 'ACTIVE',
    "attribution_policy" TEXT NOT NULL,
    "limitations" TEXT,
    "is_built_in" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "source_records" (
    "id" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "organization_id" TEXT,
    "imported_by_id" TEXT,
    "external_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "authors" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "published_at" TIMESTAMP(3),
    "collected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "url" TEXT NOT NULL,
    "doi" TEXT,
    "abstract" TEXT,
    "keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "license" TEXT,
    "attribution" TEXT NOT NULL,
    "validation_status" TEXT NOT NULL DEFAULT 'VERIFIED_METADATA',
    "raw_metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "source_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "source_snapshots" (
    "id" TEXT NOT NULL,
    "source_record_id" TEXT NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "fetched_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "source_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integration_logs" (
    "id" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "organization_id" TEXT,
    "query" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "http_status" INTEGER,
    "duration_ms" INTEGER NOT NULL,
    "result_count" INTEGER NOT NULL DEFAULT 0,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "integration_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_source_links" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "component_id" TEXT NOT NULL,
    "source_record_id" TEXT NOT NULL,
    "linked_by_id" TEXT NOT NULL,
    "link_type" "SourceLinkType" NOT NULL DEFAULT 'COMPLEMENTARY',
    "relevance_score" DOUBLE PRECISION NOT NULL DEFAULT 0.8,
    "rationale" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curriculum_source_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "generated_proposals" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "component_id" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "reviewed_by_id" TEXT,
    "title" TEXT NOT NULL,
    "status" "ProposalStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "extracted_data" JSONB NOT NULL,
    "system_inferences" JSONB NOT NULL,
    "ai_content" JSONB NOT NULL,
    "cited_record_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "edited_syllabus" TEXT,
    "edited_bibliography" TEXT,
    "review_notes" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "generated_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "documents_organization_id_created_at_idx" ON "documents"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "documents_organization_id_sha256_idx" ON "documents"("organization_id", "sha256");

-- CreateIndex
CREATE UNIQUE INDEX "document_extractions_document_id_key" ON "document_extractions"("document_id");

-- CreateIndex
CREATE INDEX "document_reviews_document_id_idx" ON "document_reviews"("document_id");

-- CreateIndex
CREATE UNIQUE INDEX "sources_slug_key" ON "sources"("slug");

-- CreateIndex
CREATE INDEX "source_records_organization_id_idx" ON "source_records"("organization_id");

-- CreateIndex
CREATE INDEX "source_records_source_id_idx" ON "source_records"("source_id");

-- CreateIndex
CREATE UNIQUE INDEX "source_records_source_id_organization_id_external_id_key" ON "source_records"("source_id", "organization_id", "external_id");

-- CreateIndex
CREATE INDEX "source_snapshots_source_record_id_idx" ON "source_snapshots"("source_record_id");

-- CreateIndex
CREATE INDEX "integration_logs_source_id_created_at_idx" ON "integration_logs"("source_id", "created_at");

-- CreateIndex
CREATE INDEX "integration_logs_organization_id_created_at_idx" ON "integration_logs"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "curriculum_source_links_organization_id_idx" ON "curriculum_source_links"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_source_links_component_id_source_record_id_key" ON "curriculum_source_links"("component_id", "source_record_id");

-- CreateIndex
CREATE INDEX "generated_proposals_organization_id_component_id_idx" ON "generated_proposals"("organization_id", "component_id");

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "academic_programs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_base_curriculum_id_fkey" FOREIGN KEY ("base_curriculum_id") REFERENCES "curriculum_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_approved_curriculum_id_fkey" FOREIGN KEY ("approved_curriculum_id") REFERENCES "curriculum_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_extractions" ADD CONSTRAINT "document_extractions_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_reviews" ADD CONSTRAINT "document_reviews_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_reviews" ADD CONSTRAINT "document_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_records" ADD CONSTRAINT "source_records_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_records" ADD CONSTRAINT "source_records_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_records" ADD CONSTRAINT "source_records_imported_by_id_fkey" FOREIGN KEY ("imported_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_snapshots" ADD CONSTRAINT "source_snapshots_source_record_id_fkey" FOREIGN KEY ("source_record_id") REFERENCES "source_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integration_logs" ADD CONSTRAINT "integration_logs_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integration_logs" ADD CONSTRAINT "integration_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_source_links" ADD CONSTRAINT "curriculum_source_links_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_source_links" ADD CONSTRAINT "curriculum_source_links_component_id_fkey" FOREIGN KEY ("component_id") REFERENCES "curriculum_components"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_source_links" ADD CONSTRAINT "curriculum_source_links_source_record_id_fkey" FOREIGN KEY ("source_record_id") REFERENCES "source_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_source_links" ADD CONSTRAINT "curriculum_source_links_linked_by_id_fkey" FOREIGN KEY ("linked_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_proposals" ADD CONSTRAINT "generated_proposals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_proposals" ADD CONSTRAINT "generated_proposals_component_id_fkey" FOREIGN KEY ("component_id") REFERENCES "curriculum_components"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_proposals" ADD CONSTRAINT "generated_proposals_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_proposals" ADD CONSTRAINT "generated_proposals_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
