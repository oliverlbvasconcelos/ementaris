-- AlterTable
ALTER TABLE "editorial_engines" ADD COLUMN     "cadence" TEXT NOT NULL DEFAULT 'WEEKLY',
ADD COLUMN     "curriculum_context" TEXT,
ADD COLUMN     "extraction_prompt" TEXT,
ADD COLUMN     "filters" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "linked_component_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "linked_program_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "mrac_scoring_prompt" TEXT,
ADD COLUMN     "next_run_at" TIMESTAMP(3),
ADD COLUMN     "run_initial_test" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "synthesis_prompt" TEXT,
ADD COLUMN     "terms_accepted_at" TIMESTAMP(3),
ADD COLUMN     "terms_version" TEXT;

-- AlterTable
ALTER TABLE "federated_instances" ALTER COLUMN "updated_at" DROP DEFAULT;

-- CreateTable
CREATE TABLE "source_requests" (
    "id" TEXT NOT NULL,
    "requested_by_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "official_url" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "justification" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reviewed_by_id" TEXT,
    "review_notes" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "approved_source_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "source_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prompt_versions" (
    "id" TEXT NOT NULL,
    "engine_id" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prompt_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pautas" (
    "id" TEXT NOT NULL,
    "engine_id" TEXT NOT NULL,
    "run_id" TEXT,
    "is_initial_test" BOOLEAN NOT NULL DEFAULT false,
    "source_slug" TEXT NOT NULL,
    "source_name" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "persistent_id" TEXT,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "authors" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "published_at" TIMESTAMP(3),
    "abstract_text" TEXT,
    "language" TEXT,
    "raw_payload" JSONB,
    "payload_hash" TEXT,
    "stage" TEXT NOT NULL DEFAULT 'COLLECTED',
    "verification_result" JSONB,
    "mrac_score" DOUBLE PRECISION,
    "mrac_tier" TEXT,
    "mrac_breakdown" JSONB,
    "curriculum_link_type" TEXT,
    "curriculum_excerpt" TEXT,
    "study_unit_id" TEXT,
    "total_tokens" INTEGER NOT NULL DEFAULT 0,
    "estimated_cost_usd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pautas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pauta_audit_steps" (
    "id" TEXT NOT NULL,
    "pauta_id" TEXT NOT NULL,
    "worker_name" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "prompt_type" TEXT,
    "prompt_version" TEXT,
    "model_used" TEXT,
    "latency_ms" INTEGER NOT NULL DEFAULT 0,
    "tokens_used" INTEGER NOT NULL DEFAULT 0,
    "cost_usd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "summary" TEXT,
    "details" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pauta_audit_steps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "source_requests_status_created_at_idx" ON "source_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "source_requests_requested_by_id_idx" ON "source_requests"("requested_by_id");

-- CreateIndex
CREATE INDEX "prompt_versions_engine_id_stage_idx" ON "prompt_versions"("engine_id", "stage");

-- CreateIndex
CREATE INDEX "pautas_engine_id_stage_idx" ON "pautas"("engine_id", "stage");

-- CreateIndex
CREATE INDEX "pautas_engine_id_created_at_idx" ON "pautas"("engine_id", "created_at");

-- CreateIndex
CREATE INDEX "pauta_audit_steps_pauta_id_created_at_idx" ON "pauta_audit_steps"("pauta_id", "created_at");

-- AddForeignKey
ALTER TABLE "source_requests" ADD CONSTRAINT "source_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_requests" ADD CONSTRAINT "source_requests_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_versions" ADD CONSTRAINT "prompt_versions_engine_id_fkey" FOREIGN KEY ("engine_id") REFERENCES "editorial_engines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pautas" ADD CONSTRAINT "pautas_engine_id_fkey" FOREIGN KEY ("engine_id") REFERENCES "editorial_engines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pautas" ADD CONSTRAINT "pautas_study_unit_id_fkey" FOREIGN KEY ("study_unit_id") REFERENCES "study_units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pauta_audit_steps" ADD CONSTRAINT "pauta_audit_steps_pauta_id_fkey" FOREIGN KEY ("pauta_id") REFERENCES "pautas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
