-- CreateTable
CREATE TABLE "organisation_attendance_configs" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "work_hours_per_day" DECIMAL(4,2) NOT NULL DEFAULT 8.00,
    "half_day_threshold_hours" DECIMAL(4,2) NOT NULL DEFAULT 4.00,
    "require_selfie" BOOLEAN NOT NULL DEFAULT true,
    "require_gps" BOOLEAN NOT NULL DEFAULT true,
    "geofence_radius_meters" INTEGER,
    "selfie_retention_days" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "organisation_attendance_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workforce_profiles" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "worker_type" TEXT NOT NULL DEFAULT 'EMPLOYEE',
    "vendor_id" UUID,
    "trade_skill" TEXT,
    "employee_code" TEXT,
    "emergency_contact" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "workforce_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_workforce_assignments" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "assigned_from" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assigned_to" TIMESTAMPTZ(6),
    "shift_code" TEXT NOT NULL DEFAULT 'GENERAL',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "site_workforce_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_records" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "attendance_date" DATE NOT NULL,
    "shift_code" TEXT NOT NULL DEFAULT 'GENERAL',
    "shift_sequence" INTEGER NOT NULL DEFAULT 1,
    "check_in_time" TIMESTAMPTZ(6) NOT NULL,
    "check_out_time" TIMESTAMPTZ(6),
    "check_in_selfie_key" TEXT,
    "check_out_selfie_key" TEXT,
    "check_in_lat" DECIMAL(10,7),
    "check_in_lng" DECIMAL(10,7),
    "check_out_lat" DECIMAL(10,7),
    "check_out_lng" DECIMAL(10,7),
    "check_in_accuracy_meters" DECIMAL(8,2),
    "geofence_status" TEXT NOT NULL DEFAULT 'NO_GPS',
    "work_hours" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "status" TEXT NOT NULL DEFAULT 'PRESENT',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "attendance_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_corrections" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "attendance_record_id" UUID NOT NULL,
    "original_check_in_time" TIMESTAMPTZ(6) NOT NULL,
    "original_check_out_time" TIMESTAMPTZ(6),
    "corrected_check_in_time" TIMESTAMPTZ(6) NOT NULL,
    "corrected_check_out_time" TIMESTAMPTZ(6),
    "reason" TEXT NOT NULL,
    "corrected_by_user_id" UUID NOT NULL,
    "approval_status" TEXT NOT NULL DEFAULT 'APPROVED',
    "approved_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_corrections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_types" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "annual_quota_days" DECIMAL(5,2) NOT NULL DEFAULT 12.00,
    "max_carry_forward_days" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "is_paid" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leave_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_balances" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "leave_type_id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "allocated_days" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "carried_forward_days" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "used_days" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "remaining_days" DECIMAL(5,2) NOT NULL DEFAULT 0.00,

    CONSTRAINT "leave_balances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_requests" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "leave_type_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "total_days" DECIMAL(5,2) NOT NULL,
    "is_half_day" BOOLEAN NOT NULL DEFAULT false,
    "half_day_session" TEXT,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "approved_by_user_id" UUID,
    "approved_at" TIMESTAMPTZ(6),
    "rejection_reason" TEXT,
    "cancelled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "leave_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "holiday_calendars" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "holiday_date" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "is_optional" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "holiday_calendars_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organisation_attendance_configs_organisation_id_key" ON "organisation_attendance_configs"("organisation_id");

-- CreateIndex
CREATE UNIQUE INDEX "workforce_profiles_user_id_key" ON "workforce_profiles"("user_id");

-- CreateIndex
CREATE INDEX "workforce_profiles_organisation_id_worker_type_status_idx" ON "workforce_profiles"("organisation_id", "worker_type", "status");

-- CreateIndex
CREATE INDEX "workforce_profiles_vendor_id_idx" ON "workforce_profiles"("vendor_id");

-- CreateIndex
CREATE INDEX "site_workforce_assignments_organisation_id_project_id_user__idx" ON "site_workforce_assignments"("organisation_id", "project_id", "user_id", "is_active");

-- CreateIndex
CREATE INDEX "attendance_records_organisation_id_project_id_attendance_da_idx" ON "attendance_records"("organisation_id", "project_id", "attendance_date");

-- CreateIndex
CREATE INDEX "attendance_records_organisation_id_user_id_check_out_time_idx" ON "attendance_records"("organisation_id", "user_id", "check_out_time");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_records_organisation_id_user_id_attendance_date__key" ON "attendance_records"("organisation_id", "user_id", "attendance_date", "shift_code", "shift_sequence");

-- CreateIndex
CREATE INDEX "attendance_corrections_attendance_record_id_idx" ON "attendance_corrections"("attendance_record_id");

-- CreateIndex
CREATE UNIQUE INDEX "leave_types_organisation_id_code_key" ON "leave_types"("organisation_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "leave_balances_organisation_id_user_id_leave_type_id_year_key" ON "leave_balances"("organisation_id", "user_id", "leave_type_id", "year");

-- CreateIndex
CREATE INDEX "leave_requests_organisation_id_user_id_status_idx" ON "leave_requests"("organisation_id", "user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "holiday_calendars_organisation_id_holiday_date_key" ON "holiday_calendars"("organisation_id", "holiday_date");

-- AddForeignKey
ALTER TABLE "organisation_attendance_configs" ADD CONSTRAINT "organisation_attendance_configs_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workforce_profiles" ADD CONSTRAINT "workforce_profiles_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workforce_profiles" ADD CONSTRAINT "workforce_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workforce_profiles" ADD CONSTRAINT "workforce_profiles_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_workforce_assignments" ADD CONSTRAINT "site_workforce_assignments_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_workforce_assignments" ADD CONSTRAINT "site_workforce_assignments_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_workforce_assignments" ADD CONSTRAINT "site_workforce_assignments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_attendance_record_id_fkey" FOREIGN KEY ("attendance_record_id") REFERENCES "attendance_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_corrected_by_user_id_fkey" FOREIGN KEY ("corrected_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_types" ADD CONSTRAINT "leave_types_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_balances" ADD CONSTRAINT "leave_balances_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_balances" ADD CONSTRAINT "leave_balances_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_balances" ADD CONSTRAINT "leave_balances_leave_type_id_fkey" FOREIGN KEY ("leave_type_id") REFERENCES "leave_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_leave_type_id_fkey" FOREIGN KEY ("leave_type_id") REFERENCES "leave_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "holiday_calendars" ADD CONSTRAINT "holiday_calendars_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Partial unique index: allow multiple historical inactive assignments, prevent duplicate active assignments
CREATE UNIQUE INDEX "uq_active_site_assignment"
ON "site_workforce_assignments" ("organisation_id", "project_id", "user_id")
WHERE "is_active" = true;
