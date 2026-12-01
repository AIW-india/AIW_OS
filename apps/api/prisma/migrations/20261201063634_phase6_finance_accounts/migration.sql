-- CreateTable
CREATE TABLE "organisation_financial_configs" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "financial_year_start_month" INTEGER NOT NULL DEFAULT 4,
    "default_currency" TEXT NOT NULL DEFAULT 'INR',
    "gstin" TEXT,
    "state_code" TEXT,
    "default_gst_rate" DECIMAL(5,2) NOT NULL DEFAULT 18.00,
    "invoice_prefix" TEXT NOT NULL DEFAULT 'INV',
    "payment_prefix" TEXT NOT NULL DEFAULT 'REC',
    "expense_approval_threshold" DECIMAL(18,2) NOT NULL DEFAULT 25000.00,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "organisation_financial_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_invoices" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "invoice_number" TEXT NOT NULL,
    "revision_number" INTEGER NOT NULL DEFAULT 0,
    "project_id" UUID NOT NULL,
    "quotation_id" UUID,
    "milestone_id" UUID,
    "parent_invoice_id" UUID,
    "customer_id" UUID NOT NULL,
    "invoiceType" TEXT NOT NULL DEFAULT 'MILESTONE',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "issue_date" TIMESTAMPTZ(6) NOT NULL,
    "due_date" TIMESTAMPTZ(6) NOT NULL,
    "subtotal_amount" DECIMAL(18,2) NOT NULL,
    "tax_amount" DECIMAL(18,2) NOT NULL,
    "total_amount" DECIMAL(18,2) NOT NULL,
    "paid_amount" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "notes" TEXT,
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "customer_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_invoice_items" (
    "id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "hsn_sac_code" TEXT,
    "quantity" DECIMAL(18,4) NOT NULL,
    "unit_rate" DECIMAL(18,2) NOT NULL,
    "tax_rate" DECIMAL(5,2) NOT NULL DEFAULT 18.00,
    "tax_amount" DECIMAL(18,2) NOT NULL,
    "line_total" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "customer_invoice_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_payments" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "payment_number" TEXT NOT NULL,
    "customer_id" UUID NOT NULL,
    "project_id" UUID,
    "paymentType" TEXT NOT NULL DEFAULT 'MILESTONE',
    "amount" DECIMAL(18,2) NOT NULL,
    "allocated_amount" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "unallocated_amount" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "paymentMode" TEXT NOT NULL,
    "payment_reference" TEXT,
    "payment_date" TIMESTAMPTZ(6) NOT NULL,
    "settlement_status" TEXT NOT NULL DEFAULT 'RECORDED',
    "remarks" TEXT,
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "customer_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_payment_allocations" (
    "id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "allocated_amount" DECIMAL(18,2) NOT NULL,
    "allocated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_payment_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_categories" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expense_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_claims" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "claim_number" TEXT NOT NULL,
    "project_id" UUID,
    "category_id" UUID NOT NULL,
    "submitted_by_user_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "expense_date" TIMESTAMPTZ(6) NOT NULL,
    "total_amount" DECIMAL(18,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "receipt_file_url" TEXT,
    "remarks" TEXT,
    "approved_by_user_id" UUID,
    "approved_at" TIMESTAMPTZ(6),
    "reimbursed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "expense_claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_salary_structures" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "basic_salary" DECIMAL(18,2) NOT NULL,
    "hra" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "special_allowance" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "conveyance_allowance" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "pf_deduction" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "esi_deduction" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "pt_deduction" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "tds_deduction" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "effective_from" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "employee_salary_structures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_runs" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "run_number" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PROCESSED',
    "total_gross" DECIMAL(18,2) NOT NULL,
    "total_deductions" DECIMAL(18,2) NOT NULL,
    "total_net_payable" DECIMAL(18,2) NOT NULL,
    "approved_by_user_id" UUID,
    "approved_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payroll_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payslips" (
    "id" UUID NOT NULL,
    "payroll_run_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "gross_earnings" DECIMAL(18,2) NOT NULL,
    "total_deductions" DECIMAL(18,2) NOT NULL,
    "advance_recovery" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "net_payable" DECIMAL(18,2) NOT NULL,
    "payment_status" TEXT NOT NULL DEFAULT 'PENDING',
    "paid_at" TIMESTAMPTZ(6),

    CONSTRAINT "payslips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contractor_work_certificates" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "certificate_number" TEXT NOT NULL,
    "project_id" UUID NOT NULL,
    "milestone_id" UUID,
    "vendor_id" UUID NOT NULL,
    "work_description" TEXT NOT NULL,
    "approved_qty" DECIMAL(18,4) NOT NULL,
    "contract_rate" DECIMAL(18,2) NOT NULL,
    "gross_amount" DECIMAL(18,2) NOT NULL,
    "retention_pct" DECIMAL(5,2) NOT NULL DEFAULT 5.00,
    "retention_amount" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "advance_recovery" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "net_payable_amount" DECIMAL(18,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "certified_by_user_id" UUID,
    "approved_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "contractor_work_certificates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contractor_payments" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "payment_number" TEXT NOT NULL,
    "certificate_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "paymentMode" TEXT NOT NULL,
    "payment_reference" TEXT,
    "payment_date" TIMESTAMPTZ(6) NOT NULL,
    "settlement_status" TEXT NOT NULL DEFAULT 'RECORDED',
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contractor_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organisation_financial_configs_organisation_id_key" ON "organisation_financial_configs"("organisation_id");

-- CreateIndex
CREATE INDEX "customer_invoices_organisation_id_status_idx" ON "customer_invoices"("organisation_id", "status");

-- CreateIndex
CREATE INDEX "customer_invoices_project_id_idx" ON "customer_invoices"("project_id");

-- CreateIndex
CREATE INDEX "customer_invoices_customer_id_idx" ON "customer_invoices"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_invoices_organisation_id_invoice_number_revision_n_key" ON "customer_invoices"("organisation_id", "invoice_number", "revision_number");

-- CreateIndex
CREATE INDEX "customer_invoice_items_invoice_id_idx" ON "customer_invoice_items"("invoice_id");

-- CreateIndex
CREATE INDEX "customer_payments_organisation_id_customer_id_idx" ON "customer_payments"("organisation_id", "customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_payments_organisation_id_payment_number_key" ON "customer_payments"("organisation_id", "payment_number");

-- CreateIndex
CREATE INDEX "customer_payment_allocations_payment_id_idx" ON "customer_payment_allocations"("payment_id");

-- CreateIndex
CREATE INDEX "customer_payment_allocations_invoice_id_idx" ON "customer_payment_allocations"("invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "expense_categories_organisation_id_code_key" ON "expense_categories"("organisation_id", "code");

-- CreateIndex
CREATE INDEX "expense_claims_organisation_id_status_idx" ON "expense_claims"("organisation_id", "status");

-- CreateIndex
CREATE INDEX "expense_claims_project_id_idx" ON "expense_claims"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "expense_claims_organisation_id_claim_number_key" ON "expense_claims"("organisation_id", "claim_number");

-- CreateIndex
CREATE UNIQUE INDEX "employee_salary_structures_user_id_key" ON "employee_salary_structures"("user_id");

-- CreateIndex
CREATE INDEX "employee_salary_structures_organisation_id_idx" ON "employee_salary_structures"("organisation_id");

-- CreateIndex
CREATE INDEX "payroll_runs_organisation_id_status_idx" ON "payroll_runs"("organisation_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_runs_organisation_id_month_year_key" ON "payroll_runs"("organisation_id", "month", "year");

-- CreateIndex
CREATE UNIQUE INDEX "payslips_payroll_run_id_user_id_key" ON "payslips"("payroll_run_id", "user_id");

-- CreateIndex
CREATE INDEX "contractor_work_certificates_organisation_id_status_idx" ON "contractor_work_certificates"("organisation_id", "status");

-- CreateIndex
CREATE INDEX "contractor_work_certificates_project_id_idx" ON "contractor_work_certificates"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "contractor_work_certificates_organisation_id_certificate_nu_key" ON "contractor_work_certificates"("organisation_id", "certificate_number");

-- CreateIndex
CREATE INDEX "contractor_payments_organisation_id_vendor_id_idx" ON "contractor_payments"("organisation_id", "vendor_id");

-- CreateIndex
CREATE UNIQUE INDEX "contractor_payments_organisation_id_payment_number_key" ON "contractor_payments"("organisation_id", "payment_number");

-- AddForeignKey
ALTER TABLE "organisation_financial_configs" ADD CONSTRAINT "organisation_financial_configs_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_invoices" ADD CONSTRAINT "customer_invoices_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_invoices" ADD CONSTRAINT "customer_invoices_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_invoices" ADD CONSTRAINT "customer_invoices_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "project_milestones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_invoices" ADD CONSTRAINT "customer_invoices_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_invoice_items" ADD CONSTRAINT "customer_invoice_items_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "customer_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_payments" ADD CONSTRAINT "customer_payments_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_payments" ADD CONSTRAINT "customer_payments_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_payments" ADD CONSTRAINT "customer_payments_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_payment_allocations" ADD CONSTRAINT "customer_payment_allocations_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "customer_payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_payment_allocations" ADD CONSTRAINT "customer_payment_allocations_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "customer_invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_categories" ADD CONSTRAINT "expense_categories_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_claims" ADD CONSTRAINT "expense_claims_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_claims" ADD CONSTRAINT "expense_claims_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_claims" ADD CONSTRAINT "expense_claims_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "expense_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_claims" ADD CONSTRAINT "expense_claims_submitted_by_user_id_fkey" FOREIGN KEY ("submitted_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_claims" ADD CONSTRAINT "expense_claims_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_salary_structures" ADD CONSTRAINT "employee_salary_structures_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_salary_structures" ADD CONSTRAINT "employee_salary_structures_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_payroll_run_id_fkey" FOREIGN KEY ("payroll_run_id") REFERENCES "payroll_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contractor_work_certificates" ADD CONSTRAINT "contractor_work_certificates_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contractor_work_certificates" ADD CONSTRAINT "contractor_work_certificates_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contractor_work_certificates" ADD CONSTRAINT "contractor_work_certificates_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "project_milestones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contractor_work_certificates" ADD CONSTRAINT "contractor_work_certificates_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contractor_work_certificates" ADD CONSTRAINT "contractor_work_certificates_certified_by_user_id_fkey" FOREIGN KEY ("certified_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contractor_work_certificates" ADD CONSTRAINT "contractor_work_certificates_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contractor_payments" ADD CONSTRAINT "contractor_payments_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contractor_payments" ADD CONSTRAINT "contractor_payments_certificate_id_fkey" FOREIGN KEY ("certificate_id") REFERENCES "contractor_work_certificates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contractor_payments" ADD CONSTRAINT "contractor_payments_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contractor_payments" ADD CONSTRAINT "contractor_payments_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
