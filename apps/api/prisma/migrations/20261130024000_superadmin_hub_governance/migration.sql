-- Superadmin Hub Governance Migration

-- 1. Users: account active status & cloud quota fields
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "cloud_monthly_quota" INTEGER NOT NULL DEFAULT 100000,
  ADD COLUMN IF NOT EXISTS "sponsored_quota_reason" TEXT;

-- 2. AuditLog: structured before/after snapshots & actor IP address
ALTER TABLE "audit_logs"
  ADD COLUMN IF NOT EXISTS "before_snapshot" JSONB,
  ADD COLUMN IF NOT EXISTS "after_snapshot" JSONB,
  ADD COLUMN IF NOT EXISTS "ip_address" TEXT;

-- 3. EditorialEngine: official hub flag, CRON schedule & last run timestamp
ALTER TABLE "editorial_engines"
  ADD COLUMN IF NOT EXISTS "is_official_hub" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "cron_schedule" TEXT,
  ADD COLUMN IF NOT EXISTS "last_run_at" TIMESTAMP(3);

-- 4. CollaboratorApplication: academic affiliation, institution & ORCID
ALTER TABLE "collaborator_applications"
  ADD COLUMN IF NOT EXISTS "academic_affiliation" TEXT,
  ADD COLUMN IF NOT EXISTS "institution_name" TEXT,
  ADD COLUMN IF NOT EXISTS "orcid_url" TEXT;

-- 5. GovernanceSettings: AI limits, plans, MEC sync metadata & anti-spam blocklist
ALTER TABLE "governance_settings"
  ADD COLUMN IF NOT EXISTS "daily_cost_limit_usd" DOUBLE PRECISION NOT NULL DEFAULT 25.0,
  ADD COLUMN IF NOT EXISTS "default_synthesis_model" TEXT NOT NULL DEFAULT 'editorial-engine-v2',
  ADD COLUMN IF NOT EXISTS "default_mrac_model" TEXT NOT NULL DEFAULT 'mrac-evaluator-v1',
  ADD COLUMN IF NOT EXISTS "free_monthly_executions" INTEGER NOT NULL DEFAULT 20,
  ADD COLUMN IF NOT EXISTS "cloud_monthly_executions" INTEGER NOT NULL DEFAULT 500,
  ADD COLUMN IF NOT EXISTS "last_mec_sync_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "last_mec_sync_summary" JSONB,
  ADD COLUMN IF NOT EXISTS "blocked_domains" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- 6. FederatedInstance: Opt-in Self-Hosted Federation (LGPD compliant)
CREATE TABLE IF NOT EXISTS "federated_instances" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "organization_name" TEXT NOT NULL,
  "base_url" TEXT NOT NULL,
  "platform_version" TEXT NOT NULL DEFAULT '0.1.0',
  "token_hash" TEXT NOT NULL,
  "sync_mode" TEXT NOT NULL DEFAULT 'READ_ONLY',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "shared_units_count" INTEGER NOT NULL DEFAULT 0,
  "last_heartbeat_at" TIMESTAMP(3),
  "revoked_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "federated_instances_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "federated_instances_token_hash_key" ON "federated_instances"("token_hash");
CREATE INDEX IF NOT EXISTS "federated_instances_status_idx" ON "federated_instances"("status");

-- 7. UniversityClaimRequest: Institutional admin/faculty governance claims
CREATE TABLE IF NOT EXISTS "university_claim_requests" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "institutional_email" TEXT NOT NULL,
  "requested_role" "OrganizationRole" NOT NULL DEFAULT 'ADMIN',
  "documentation_note" TEXT,
  "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
  "reviewed_by_id" TEXT,
  "review_notes" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "university_claim_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "university_claim_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "university_claim_requests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "university_claim_requests_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "university_claim_requests_status_idx" ON "university_claim_requests"("status");
CREATE INDEX IF NOT EXISTS "university_claim_requests_organization_id_idx" ON "university_claim_requests"("organization_id");

-- 8. RevokedCertificate: Invalidation registry for complementary-hours certificate hashes
CREATE TABLE IF NOT EXISTS "revoked_certificates" (
  "id" TEXT NOT NULL,
  "certificate_hash" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "revoked_by_id" TEXT,
  "revoked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "revoked_certificates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "revoked_certificates_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "revoked_certificates_revoked_by_id_fkey" FOREIGN KEY ("revoked_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "revoked_certificates_certificate_hash_key" ON "revoked_certificates"("certificate_hash");
CREATE INDEX IF NOT EXISTS "revoked_certificates_user_id_idx" ON "revoked_certificates"("user_id");
