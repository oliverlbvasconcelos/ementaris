-- AlterTable: users (public username slug, avatar storage, legal terms consent)
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "username" TEXT,
  ADD COLUMN IF NOT EXISTS "avatar_storage_key" TEXT,
  ADD COLUMN IF NOT EXISTS "avatar_mime_type" TEXT,
  ADD COLUMN IF NOT EXISTS "terms_accepted_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "terms_version" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "users_username_key" ON "users"("username");

-- AlterTable: user_profiles (public profile fields, granular privacy controls, slug redirect history)
ALTER TABLE "user_profiles"
  ADD COLUMN IF NOT EXISTS "bio" TEXT,
  ADD COLUMN IF NOT EXISTS "headline" TEXT,
  ADD COLUMN IF NOT EXISTS "institution_text" TEXT,
  ADD COLUMN IF NOT EXISTS "course_or_area" TEXT,
  ADD COLUMN IF NOT EXISTS "website_url" TEXT,
  ADD COLUMN IF NOT EXISTS "is_public" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "show_bio" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "show_institution" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "show_interests" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "show_social_links" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "show_memberships" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "show_contributions" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "previous_slugs" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- AlterTable: organizations (institutional profile fields, logo storage, visibility, verification status)
ALTER TABLE "organizations"
  ADD COLUMN IF NOT EXISTS "logo_storage_key" TEXT,
  ADD COLUMN IF NOT EXISTS "logo_mime_type" TEXT,
  ADD COLUMN IF NOT EXISTS "website_url" TEXT,
  ADD COLUMN IF NOT EXISTS "social_links" JSONB,
  ADD COLUMN IF NOT EXISTS "knowledge_areas" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "is_public" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "show_members" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "verification_status" TEXT NOT NULL DEFAULT 'UNVERIFIED',
  ADD COLUMN IF NOT EXISTS "previous_slugs" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- AlterTable: organization_memberships (public/private affiliation toggle and optional title)
ALTER TABLE "organization_memberships"
  ADD COLUMN IF NOT EXISTS "is_public" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "title" TEXT;
