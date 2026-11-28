-- CreateTable
CREATE TABLE "design_packages" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "package_number" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "assigned_designer_id" UUID,
    "created_by_user_id" UUID,
    "start_date" TIMESTAMPTZ(6),
    "due_date" TIMESTAMPTZ(6),
    "is_execution_ready" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "design_packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "design_versions" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "design_package_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "changelog" TEXT,
    "internal_review_status" TEXT NOT NULL DEFAULT 'DRAFT',
    "submitted_at" TIMESTAMPTZ(6),
    "submitted_by_user_id" UUID,
    "client_approval_status" TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "design_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "design_attachments" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "design_version_id" UUID NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_size" INTEGER NOT NULL,
    "mime_type" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'DRAWING',
    "description" TEXT,
    "uploaded_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "design_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "design_reviews" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "design_version_id" UUID NOT NULL,
    "reviewer_user_id" UUID,
    "role_at_review" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "comments" TEXT,
    "revision_reason" TEXT,
    "decided_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "design_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_design_approvals" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "design_version_id" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "client_contact_name" TEXT NOT NULL,
    "client_contact_email" TEXT,
    "client_contact_phone" TEXT,
    "approval_date" TIMESTAMPTZ(6) NOT NULL,
    "comments" TEXT,
    "revision_reason" TEXT,
    "evidence_url" TEXT,
    "recorded_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "client_design_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "design_comments" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "design_package_id" UUID NOT NULL,
    "design_version_id" UUID,
    "author_user_id" UUID,
    "commentType" TEXT NOT NULL DEFAULT 'INTERNAL',
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "design_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "design_activities" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "design_package_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "action" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "design_activities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "design_packages_organisation_id_status_idx" ON "design_packages"("organisation_id", "status");

-- CreateIndex
CREATE INDEX "design_packages_project_id_status_idx" ON "design_packages"("project_id", "status");

-- CreateIndex
CREATE INDEX "design_packages_assigned_designer_id_idx" ON "design_packages"("assigned_designer_id");

-- CreateIndex
CREATE UNIQUE INDEX "design_packages_organisation_id_package_number_key" ON "design_packages"("organisation_id", "package_number");

-- CreateIndex
CREATE INDEX "design_versions_organisation_id_internal_review_status_idx" ON "design_versions"("organisation_id", "internal_review_status");

-- CreateIndex
CREATE INDEX "design_versions_design_package_id_is_current_idx" ON "design_versions"("design_package_id", "is_current");

-- CreateIndex
CREATE UNIQUE INDEX "design_versions_design_package_id_version_number_key" ON "design_versions"("design_package_id", "version_number");

-- CreateIndex
CREATE INDEX "design_attachments_organisation_id_idx" ON "design_attachments"("organisation_id");

-- CreateIndex
CREATE INDEX "design_attachments_design_version_id_idx" ON "design_attachments"("design_version_id");

-- CreateIndex
CREATE INDEX "design_reviews_organisation_id_idx" ON "design_reviews"("organisation_id");

-- CreateIndex
CREATE INDEX "design_reviews_design_version_id_decided_at_idx" ON "design_reviews"("design_version_id", "decided_at");

-- CreateIndex
CREATE INDEX "client_design_approvals_organisation_id_idx" ON "client_design_approvals"("organisation_id");

-- CreateIndex
CREATE INDEX "client_design_approvals_design_version_id_approval_date_idx" ON "client_design_approvals"("design_version_id", "approval_date");

-- CreateIndex
CREATE INDEX "design_comments_organisation_id_idx" ON "design_comments"("organisation_id");

-- CreateIndex
CREATE INDEX "design_comments_design_package_id_created_at_idx" ON "design_comments"("design_package_id", "created_at");

-- CreateIndex
CREATE INDEX "design_comments_design_version_id_idx" ON "design_comments"("design_version_id");

-- CreateIndex
CREATE INDEX "design_activities_organisation_id_idx" ON "design_activities"("organisation_id");

-- CreateIndex
CREATE INDEX "design_activities_design_package_id_created_at_idx" ON "design_activities"("design_package_id", "created_at");

-- AddForeignKey
ALTER TABLE "design_packages" ADD CONSTRAINT "design_packages_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_packages" ADD CONSTRAINT "design_packages_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_packages" ADD CONSTRAINT "design_packages_assigned_designer_id_fkey" FOREIGN KEY ("assigned_designer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_packages" ADD CONSTRAINT "design_packages_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_versions" ADD CONSTRAINT "design_versions_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_versions" ADD CONSTRAINT "design_versions_design_package_id_fkey" FOREIGN KEY ("design_package_id") REFERENCES "design_packages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_versions" ADD CONSTRAINT "design_versions_submitted_by_user_id_fkey" FOREIGN KEY ("submitted_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_versions" ADD CONSTRAINT "design_versions_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_attachments" ADD CONSTRAINT "design_attachments_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_attachments" ADD CONSTRAINT "design_attachments_design_version_id_fkey" FOREIGN KEY ("design_version_id") REFERENCES "design_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_attachments" ADD CONSTRAINT "design_attachments_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_reviews" ADD CONSTRAINT "design_reviews_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_reviews" ADD CONSTRAINT "design_reviews_design_version_id_fkey" FOREIGN KEY ("design_version_id") REFERENCES "design_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_reviews" ADD CONSTRAINT "design_reviews_reviewer_user_id_fkey" FOREIGN KEY ("reviewer_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_design_approvals" ADD CONSTRAINT "client_design_approvals_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_design_approvals" ADD CONSTRAINT "client_design_approvals_design_version_id_fkey" FOREIGN KEY ("design_version_id") REFERENCES "design_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_design_approvals" ADD CONSTRAINT "client_design_approvals_recorded_by_user_id_fkey" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_comments" ADD CONSTRAINT "design_comments_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_comments" ADD CONSTRAINT "design_comments_design_package_id_fkey" FOREIGN KEY ("design_package_id") REFERENCES "design_packages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_comments" ADD CONSTRAINT "design_comments_design_version_id_fkey" FOREIGN KEY ("design_version_id") REFERENCES "design_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_comments" ADD CONSTRAINT "design_comments_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_activities" ADD CONSTRAINT "design_activities_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_activities" ADD CONSTRAINT "design_activities_design_package_id_fkey" FOREIGN KEY ("design_package_id") REFERENCES "design_packages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_activities" ADD CONSTRAINT "design_activities_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
