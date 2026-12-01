-- Federation node handshake state (self-hosted AES-256-GCM encrypted token & sync telemetry)
ALTER TABLE "governance_settings" ADD COLUMN IF NOT EXISTS "federation_node_id" TEXT;
ALTER TABLE "governance_settings" ADD COLUMN IF NOT EXISTS "encrypted_federation_token" TEXT;
ALTER TABLE "governance_settings" ADD COLUMN IF NOT EXISTS "last_federation_sync_at" TIMESTAMP(3);
ALTER TABLE "governance_settings" ADD COLUMN IF NOT EXISTS "last_federation_error" TEXT;
