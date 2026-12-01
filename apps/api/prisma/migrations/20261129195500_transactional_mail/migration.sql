-- AlterTable
ALTER TABLE "integration_logs" ALTER COLUMN "source_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "instance_mail_settings" (
    "id" TEXT NOT NULL,
    "driver" VARCHAR(32) NOT NULL DEFAULT 'console',
    "app_web_url" VARCHAR(500),
    "from_name" VARCHAR(150) NOT NULL DEFAULT 'Plataforma Ementaris',
    "from_email" VARCHAR(255) NOT NULL DEFAULT 'noreply@localhost',
    "reply_to" VARCHAR(255),
    "smtp_host" VARCHAR(255),
    "smtp_port" INTEGER,
    "smtp_secure" BOOLEAN NOT NULL DEFAULT false,
    "smtp_user" VARCHAR(255),
    "encrypted_secret" TEXT,
    "updated_by_user_id" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "instance_mail_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "background_jobs" (
    "id" TEXT NOT NULL,
    "type" VARCHAR(100) NOT NULL,
    "payload" JSONB NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "next_run_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMP(3),
    "last_error" TEXT,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "background_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "background_jobs_status_next_run_at_idx" ON "background_jobs"("status", "next_run_at");

-- AddForeignKey
ALTER TABLE "instance_mail_settings" ADD CONSTRAINT "instance_mail_settings_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
