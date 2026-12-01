-- CreateEnum
CREATE TYPE "LearningPathStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ClassRole" AS ENUM ('TEACHER', 'STUDENT');

-- CreateEnum
CREATE TYPE "MaterialType" AS ENUM ('READING', 'SLIDES', 'VIDEO', 'LINK', 'REPOSITORY', 'GUIDE');

-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('EXERCISE', 'SEMINAR', 'PROJECT_GUIDE', 'READING_GUIDE', 'DISCUSSION');

-- CreateEnum
CREATE TYPE "ClassVisibility" AS ENUM ('CLASS_ONLY', 'ORG_MEMBERS');

-- CreateEnum
CREATE TYPE "CommunityVisibility" AS ENUM ('PRIVATE', 'PUBLIC');

-- CreateEnum
CREATE TYPE "CommunityPublicationStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'UNPUBLISHED');

-- CreateTable
CREATE TABLE "personal_collections" (
    "id" TEXT NOT NULL,
    "personal_space_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "personal_collections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "collection_items" (
    "id" TEXT NOT NULL,
    "collection_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT,
    "notes" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "collection_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_paths" (
    "id" TEXT NOT NULL,
    "personal_space_id" TEXT NOT NULL,
    "component_id" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "goal" TEXT,
    "status" "LearningPathStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learning_paths_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_path_steps" (
    "id" TEXT NOT NULL,
    "learning_path_id" TEXT NOT NULL,
    "order_index" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "resource_url" TEXT,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_path_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_classes" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "component_id" TEXT,
    "created_by_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "description" TEXT,
    "invite_code" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_memberships" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "ClassRole" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teaching_materials" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "component_id" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "material_type" "MaterialType" NOT NULL DEFAULT 'READING',
    "url" TEXT,
    "content" TEXT,
    "visibility" "ClassVisibility" NOT NULL DEFAULT 'CLASS_ONLY',
    "published" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "teaching_materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_activities" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "component_id" TEXT,
    "title" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "activity_type" "ActivityType" NOT NULL DEFAULT 'EXERCISE',
    "estimated_minutes" INTEGER,
    "due_date" TIMESTAMP(3),
    "visibility" "ClassVisibility" NOT NULL DEFAULT 'CLASS_ONLY',
    "published" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learning_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_resources" (
    "id" TEXT NOT NULL,
    "author_user_id" TEXT NOT NULL,
    "organization_id" TEXT,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "subject_area" TEXT NOT NULL,
    "license" TEXT NOT NULL DEFAULT 'CC-BY-4.0',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "visibility" "CommunityVisibility" NOT NULL DEFAULT 'PRIVATE',
    "publication_status" "CommunityPublicationStatus" NOT NULL DEFAULT 'DRAFT',
    "current_version" INTEGER NOT NULL DEFAULT 1,
    "published_at" TIMESTAMP(3),
    "unpublished_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "community_resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_versions" (
    "id" TEXT NOT NULL,
    "resource_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "changelog" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resource_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_publications" (
    "id" TEXT NOT NULL,
    "resource_id" TEXT NOT NULL,
    "action" "CommunityPublicationStatus" NOT NULL,
    "privacy_warnings" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resource_publications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_ratings" (
    "id" TEXT NOT NULL,
    "resource_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "comment" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "resource_ratings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_bookmarks" (
    "id" TEXT NOT NULL,
    "resource_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resource_bookmarks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_copies" (
    "id" TEXT NOT NULL,
    "source_resource_id" TEXT NOT NULL,
    "copied_by_user_id" TEXT NOT NULL,
    "target_personal_res_id" TEXT NOT NULL,
    "original_author_name" TEXT NOT NULL,
    "original_title" TEXT NOT NULL,
    "original_version" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resource_copies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "personal_collections_personal_space_id_idx" ON "personal_collections"("personal_space_id");

-- CreateIndex
CREATE INDEX "collection_items_collection_id_idx" ON "collection_items"("collection_id");

-- CreateIndex
CREATE INDEX "learning_paths_personal_space_id_idx" ON "learning_paths"("personal_space_id");

-- CreateIndex
CREATE INDEX "learning_path_steps_learning_path_id_order_index_idx" ON "learning_path_steps"("learning_path_id", "order_index");

-- CreateIndex
CREATE UNIQUE INDEX "course_classes_invite_code_key" ON "course_classes"("invite_code");

-- CreateIndex
CREATE INDEX "course_classes_organization_id_idx" ON "course_classes"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "course_classes_organization_id_code_term_key" ON "course_classes"("organization_id", "code", "term");

-- CreateIndex
CREATE INDEX "class_memberships_user_id_idx" ON "class_memberships"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_memberships_class_id_user_id_key" ON "class_memberships"("class_id", "user_id");

-- CreateIndex
CREATE INDEX "teaching_materials_class_id_idx" ON "teaching_materials"("class_id");

-- CreateIndex
CREATE INDEX "teaching_materials_organization_id_idx" ON "teaching_materials"("organization_id");

-- CreateIndex
CREATE INDEX "learning_activities_class_id_idx" ON "learning_activities"("class_id");

-- CreateIndex
CREATE INDEX "learning_activities_organization_id_idx" ON "learning_activities"("organization_id");

-- CreateIndex
CREATE INDEX "community_resources_visibility_publication_status_idx" ON "community_resources"("visibility", "publication_status");

-- CreateIndex
CREATE INDEX "community_resources_author_user_id_idx" ON "community_resources"("author_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "resource_versions_resource_id_version_number_key" ON "resource_versions"("resource_id", "version_number");

-- CreateIndex
CREATE INDEX "resource_publications_resource_id_idx" ON "resource_publications"("resource_id");

-- CreateIndex
CREATE UNIQUE INDEX "resource_ratings_resource_id_user_id_key" ON "resource_ratings"("resource_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "resource_bookmarks_resource_id_user_id_key" ON "resource_bookmarks"("resource_id", "user_id");

-- CreateIndex
CREATE INDEX "resource_copies_copied_by_user_id_idx" ON "resource_copies"("copied_by_user_id");

-- AddForeignKey
ALTER TABLE "personal_collections" ADD CONSTRAINT "personal_collections_personal_space_id_fkey" FOREIGN KEY ("personal_space_id") REFERENCES "personal_spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collection_items" ADD CONSTRAINT "collection_items_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "personal_collections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_paths" ADD CONSTRAINT "learning_paths_personal_space_id_fkey" FOREIGN KEY ("personal_space_id") REFERENCES "personal_spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_paths" ADD CONSTRAINT "learning_paths_component_id_fkey" FOREIGN KEY ("component_id") REFERENCES "curriculum_components"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_path_steps" ADD CONSTRAINT "learning_path_steps_learning_path_id_fkey" FOREIGN KEY ("learning_path_id") REFERENCES "learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_classes" ADD CONSTRAINT "course_classes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_classes" ADD CONSTRAINT "course_classes_component_id_fkey" FOREIGN KEY ("component_id") REFERENCES "curriculum_components"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_classes" ADD CONSTRAINT "course_classes_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_memberships" ADD CONSTRAINT "class_memberships_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "course_classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_memberships" ADD CONSTRAINT "class_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_materials" ADD CONSTRAINT "teaching_materials_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_materials" ADD CONSTRAINT "teaching_materials_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "course_classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_materials" ADD CONSTRAINT "teaching_materials_component_id_fkey" FOREIGN KEY ("component_id") REFERENCES "curriculum_components"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_activities" ADD CONSTRAINT "learning_activities_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_activities" ADD CONSTRAINT "learning_activities_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "course_classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_activities" ADD CONSTRAINT "learning_activities_component_id_fkey" FOREIGN KEY ("component_id") REFERENCES "curriculum_components"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_resources" ADD CONSTRAINT "community_resources_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_resources" ADD CONSTRAINT "community_resources_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_versions" ADD CONSTRAINT "resource_versions_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "community_resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_publications" ADD CONSTRAINT "resource_publications_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "community_resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_ratings" ADD CONSTRAINT "resource_ratings_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "community_resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_ratings" ADD CONSTRAINT "resource_ratings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_bookmarks" ADD CONSTRAINT "resource_bookmarks_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "community_resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_bookmarks" ADD CONSTRAINT "resource_bookmarks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_copies" ADD CONSTRAINT "resource_copies_source_resource_id_fkey" FOREIGN KEY ("source_resource_id") REFERENCES "community_resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_copies" ADD CONSTRAINT "resource_copies_copied_by_user_id_fkey" FOREIGN KEY ("copied_by_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
