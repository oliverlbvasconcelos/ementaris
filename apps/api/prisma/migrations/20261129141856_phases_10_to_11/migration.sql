-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "demo_session_id" TEXT,
ADD COLUMN     "is_demo" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "demo_session_id" TEXT,
ADD COLUMN     "is_demo" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "content_translations" (
    "id" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "field_name" TEXT NOT NULL,
    "source_locale" TEXT NOT NULL,
    "target_locale" TEXT NOT NULL,
    "original_text" TEXT NOT NULL,
    "translated_text" TEXT NOT NULL,
    "mechanism" TEXT NOT NULL,
    "is_machine_translated" BOOLEAN NOT NULL DEFAULT true,
    "is_human_reviewed" BOOLEAN NOT NULL DEFAULT false,
    "requested_by_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "content_translations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "demo_sessions" (
    "id" TEXT NOT NULL,
    "perspective" "Perspective" NOT NULL DEFAULT 'SELF_LEARNER',
    "locale" TEXT NOT NULL DEFAULT 'pt',
    "interests" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "demo_organization_id" TEXT,
    "reset_count" INTEGER NOT NULL DEFAULT 0,
    "last_reset_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "demo_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "content_translations_entity_type_entity_id_target_locale_idx" ON "content_translations"("entity_type", "entity_id", "target_locale");

-- CreateIndex
CREATE UNIQUE INDEX "content_translations_entity_type_entity_id_field_name_targe_key" ON "content_translations"("entity_type", "entity_id", "field_name", "target_locale", "requested_by_user_id");

-- CreateIndex
CREATE INDEX "organizations_demo_session_id_idx" ON "organizations"("demo_session_id");

-- CreateIndex
CREATE INDEX "users_demo_session_id_idx" ON "users"("demo_session_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_demo_session_id_fkey" FOREIGN KEY ("demo_session_id") REFERENCES "demo_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_demo_session_id_fkey" FOREIGN KEY ("demo_session_id") REFERENCES "demo_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_translations" ADD CONSTRAINT "content_translations_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
