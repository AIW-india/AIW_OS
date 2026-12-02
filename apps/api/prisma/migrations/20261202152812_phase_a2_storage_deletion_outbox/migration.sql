-- AlterTable
ALTER TABLE "organisation_attendance_configs" ADD COLUMN     "pending_selfie_ttl_minutes" INTEGER NOT NULL DEFAULT 60;

-- CreateTable
CREATE TABLE "storage_deletion_outbox" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "object_key" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "locked_by" TEXT,
    "lease_expires_at" TIMESTAMPTZ(6),
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "max_retries" INTEGER NOT NULL DEFAULT 10,
    "next_retry_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_error" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),

    CONSTRAINT "storage_deletion_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pending_selfie_uploads" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "file_name" TEXT NOT NULL,
    "object_key" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "attendance_record_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_selfie_uploads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "storage_deletion_outbox_status_next_retry_at_created_at_idx" ON "storage_deletion_outbox"("status", "next_retry_at", "created_at");

-- CreateIndex
CREATE INDEX "storage_deletion_outbox_status_lease_expires_at_idx" ON "storage_deletion_outbox"("status", "lease_expires_at");

-- CreateIndex
CREATE INDEX "storage_deletion_outbox_organisation_id_status_idx" ON "storage_deletion_outbox"("organisation_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "pending_selfie_uploads_file_name_key" ON "pending_selfie_uploads"("file_name");

-- CreateIndex
CREATE UNIQUE INDEX "pending_selfie_uploads_object_key_key" ON "pending_selfie_uploads"("object_key");

-- CreateIndex
CREATE INDEX "pending_selfie_uploads_status_expires_at_idx" ON "pending_selfie_uploads"("status", "expires_at");

-- CreateIndex
CREATE INDEX "pending_selfie_uploads_organisation_id_user_id_status_idx" ON "pending_selfie_uploads"("organisation_id", "user_id", "status");

-- CreateIndex
CREATE INDEX "pending_selfie_uploads_attendance_record_id_idx" ON "pending_selfie_uploads"("attendance_record_id");

-- AddForeignKey
ALTER TABLE "storage_deletion_outbox" ADD CONSTRAINT "storage_deletion_outbox_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pending_selfie_uploads" ADD CONSTRAINT "pending_selfie_uploads_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pending_selfie_uploads" ADD CONSTRAINT "pending_selfie_uploads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pending_selfie_uploads" ADD CONSTRAINT "pending_selfie_uploads_attendance_record_id_fkey" FOREIGN KEY ("attendance_record_id") REFERENCES "attendance_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Partial unique index for active outbox idempotency (Phase A2.2)
CREATE UNIQUE INDEX "uq_active_storage_deletion_object_key"
ON "storage_deletion_outbox" ("object_key")
WHERE "status" IN ('PENDING', 'PROCESSING');
