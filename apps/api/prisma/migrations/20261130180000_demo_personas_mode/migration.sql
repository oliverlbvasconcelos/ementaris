-- AlterTable
ALTER TABLE "users"
ADD COLUMN IF NOT EXISTS "demo_persona_key" TEXT,
ADD COLUMN IF NOT EXISTS "demo_persona_summary" JSONB;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "users_demo_persona_key_key" ON "users"("demo_persona_key");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "users_is_demo_idx" ON "users"("is_demo");
