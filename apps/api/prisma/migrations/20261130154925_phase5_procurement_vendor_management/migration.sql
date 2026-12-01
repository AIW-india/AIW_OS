-- CreateTable
CREATE TABLE "organisation_procurement_configs" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "tier1_threshold_amount" DECIMAL(18,2) NOT NULL DEFAULT 50000.00,
    "tier2_threshold_amount" DECIMAL(18,2) NOT NULL DEFAULT 500000.00,
    "price_tolerance_pct" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "qty_tolerance_pct" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "max_rounding_variance" DECIMAL(18,2) NOT NULL DEFAULT 5.00,
    "default_retention_pct" DECIMAL(5,2) NOT NULL DEFAULT 5.00,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "organisation_procurement_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendors" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "vendor_number" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "trade_name" TEXT,
    "category" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "rating" DECIMAL(3,2) NOT NULL DEFAULT 0.00,
    "pan_number" TEXT,
    "gstin" TEXT,
    "msme_type" TEXT,
    "msme_reg_no" TEXT,
    "primary_email" TEXT,
    "primary_phone" TEXT,
    "website" TEXT,
    "registered_address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "pincode" TEXT,
    "country" TEXT NOT NULL DEFAULT 'India',
    "credit_days" INTEGER NOT NULL DEFAULT 30,
    "standard_payment_term" TEXT,
    "odoo_partner_id" INTEGER,
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "vendors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_bank_details" (
    "id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "account_holder" TEXT NOT NULL,
    "bank_name" TEXT NOT NULL,
    "account_number" TEXT NOT NULL,
    "ifsc_code" TEXT NOT NULL,
    "branch_name" TEXT,
    "is_primary" BOOLEAN NOT NULL DEFAULT true,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "verified_at" TIMESTAMPTZ(6),
    "verified_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "vendor_bank_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_contacts" (
    "id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "designation" TEXT,
    "email" TEXT,
    "phone" TEXT NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "vendor_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_documents" (
    "id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "documentType" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_key" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "file_size_bytes" INTEGER NOT NULL,
    "uploaded_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_material_prices" (
    "id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "unit_rate" DECIMAL(18,2) NOT NULL,
    "lead_time_days" INTEGER,
    "min_order_qty" DECIMAL(18,4),
    "valid_until" TIMESTAMPTZ(6),
    "is_preferred" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "vendor_material_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_requisitions" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "requisition_number" TEXT NOT NULL,
    "project_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "required_by_date" TIMESTAMPTZ(6) NOT NULL,
    "site_delivery_address" TEXT,
    "is_budget_overrun" BOOLEAN NOT NULL DEFAULT false,
    "remarks" TEXT,
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "purchase_requisitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_requisition_items" (
    "id" UUID NOT NULL,
    "requisition_id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "boq_item_id" UUID,
    "requested_qty" DECIMAL(18,4) NOT NULL,
    "approved_qty" DECIMAL(18,4),
    "ordered_qty" DECIMAL(18,4) NOT NULL DEFAULT 0.00,
    "specifications" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "purchase_requisition_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_requisition_approvals" (
    "id" UUID NOT NULL,
    "requisition_id" UUID NOT NULL,
    "approver_user_id" UUID NOT NULL,
    "level" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "comments" TEXT,
    "action_date" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_requisition_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rfqs" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "rfq_number" TEXT NOT NULL,
    "requisition_id" UUID,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "due_date" TIMESTAMPTZ(6) NOT NULL,
    "remarks" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rfqs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rfq_items" (
    "id" UUID NOT NULL,
    "rfq_id" UUID NOT NULL,
    "pr_item_id" UUID,
    "material_id" UUID NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "target_rate" DECIMAL(18,2),

    CONSTRAINT "rfq_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rfq_vendors" (
    "id" UUID NOT NULL,
    "rfq_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'INVITED',
    "quote_ref_number" TEXT,
    "quoted_at" TIMESTAMPTZ(6),
    "total_amount" DECIMAL(18,2),
    "delivery_terms" TEXT,
    "payment_terms" TEXT,
    "valid_until" TIMESTAMPTZ(6),

    CONSTRAINT "rfq_vendors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rfq_vendor_quote_items" (
    "id" UUID NOT NULL,
    "rfq_vendor_id" UUID NOT NULL,
    "rfq_item_id" UUID NOT NULL,
    "unit_rate" DECIMAL(18,2) NOT NULL,
    "tax_rate" DECIMAL(5,2) NOT NULL DEFAULT 18.00,
    "freight_amount" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "line_total" DECIMAL(18,2) NOT NULL,
    "lead_time_days" INTEGER,

    CONSTRAINT "rfq_vendor_quote_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rfq_comparisons" (
    "id" UUID NOT NULL,
    "rfq_id" UUID NOT NULL,
    "selected_vendor_id" UUID NOT NULL,
    "justification" TEXT NOT NULL,
    "is_l1_bidder" BOOLEAN NOT NULL,
    "approved_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rfq_comparisons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_orders" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "po_number" TEXT NOT NULL,
    "revision_number" INTEGER NOT NULL DEFAULT 0,
    "project_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "requisition_id" UUID,
    "design_version_id" UUID,
    "orderType" TEXT NOT NULL DEFAULT 'STANDARD_MATERIAL',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "delivery_address" TEXT NOT NULL,
    "expected_delivery_date" TIMESTAMPTZ(6) NOT NULL,
    "payment_terms" TEXT NOT NULL,
    "shipping_terms" TEXT,
    "subtotal_amount" DECIMAL(18,2) NOT NULL,
    "tax_amount" DECIMAL(18,2) NOT NULL,
    "freight_amount" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "total_amount" DECIMAL(18,2) NOT NULL,
    "retention_percentage" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "advance_percentage" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "is_amendment" BOOLEAN NOT NULL DEFAULT false,
    "amendment_reason" TEXT,
    "parent_po_id" UUID,
    "odoo_po_id" INTEGER,
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_order_items" (
    "id" UUID NOT NULL,
    "po_id" UUID NOT NULL,
    "pr_item_id" UUID,
    "material_id" UUID NOT NULL,
    "description" TEXT,
    "quantity" DECIMAL(18,4) NOT NULL,
    "unit_rate" DECIMAL(18,2) NOT NULL,
    "tax_rate" DECIMAL(5,2) NOT NULL DEFAULT 18.00,
    "tax_amount" DECIMAL(18,2) NOT NULL,
    "line_total" DECIMAL(18,2) NOT NULL,
    "received_qty" DECIMAL(18,4) NOT NULL DEFAULT 0.00,
    "invoiced_qty" DECIMAL(18,4) NOT NULL DEFAULT 0.00,

    CONSTRAINT "purchase_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_order_approvals" (
    "id" UUID NOT NULL,
    "po_id" UUID NOT NULL,
    "tier_level" INTEGER NOT NULL,
    "approver_user_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "comments" TEXT,
    "action_date" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_order_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goods_receipt_notes" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "grn_number" TEXT NOT NULL,
    "po_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "delivery_challan_no" TEXT NOT NULL,
    "delivery_challan_date" TIMESTAMPTZ(6) NOT NULL,
    "vehicle_number" TEXT,
    "transporter_name" TEXT,
    "gate_pass_number" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "qc_inspection_remarks" TEXT,
    "inspected_by_user_id" UUID,
    "inspected_at" TIMESTAMPTZ(6),
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "goods_receipt_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goods_receipt_note_items" (
    "id" UUID NOT NULL,
    "grn_id" UUID NOT NULL,
    "po_item_id" UUID NOT NULL,
    "challan_qty" DECIMAL(18,4) NOT NULL,
    "received_qty" DECIMAL(18,4) NOT NULL,
    "accepted_qty" DECIMAL(18,4) NOT NULL,
    "rejected_qty" DECIMAL(18,4) NOT NULL DEFAULT 0.00,
    "rejection_reason" TEXT,

    CONSTRAINT "goods_receipt_note_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goods_receipt_attachments" (
    "id" UUID NOT NULL,
    "grn_id" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_key" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "goods_receipt_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_invoices" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "po_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "invoice_number" TEXT NOT NULL,
    "invoice_date" TIMESTAMPTZ(6) NOT NULL,
    "received_date" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "subtotal_amount" DECIMAL(18,2) NOT NULL,
    "tax_amount" DECIMAL(18,2) NOT NULL,
    "total_amount" DECIMAL(18,2) NOT NULL,
    "retention_deduction" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "advance_deduction" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "net_payable_amount" DECIMAL(18,2) NOT NULL,
    "paid_amount" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "matchStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "variance_notes" TEXT,
    "invoice_file_url" TEXT,
    "odoo_bill_id" INTEGER,
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "vendor_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_invoice_items" (
    "id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "po_item_id" UUID NOT NULL,
    "billed_qty" DECIMAL(18,4) NOT NULL,
    "unit_rate" DECIMAL(18,2) NOT NULL,
    "tax_rate" DECIMAL(5,2) NOT NULL,
    "tax_amount" DECIMAL(18,2) NOT NULL,
    "line_total" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "vendor_invoice_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_grn_matches" (
    "id" UUID NOT NULL,
    "invoice_item_id" UUID NOT NULL,
    "grn_item_id" UUID NOT NULL,
    "matched_qty" DECIMAL(18,4) NOT NULL,
    "quantity_variance" DECIMAL(18,4) NOT NULL DEFAULT 0.00,
    "price_variance" DECIMAL(18,2) NOT NULL DEFAULT 0.00,

    CONSTRAINT "invoice_grn_matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_payments" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "payment_number" TEXT NOT NULL,
    "vendor_id" UUID NOT NULL,
    "po_id" UUID,
    "invoice_id" UUID,
    "paymentType" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "paymentMode" TEXT NOT NULL,
    "payment_reference" TEXT,
    "payment_date" TIMESTAMPTZ(6) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "remarks" TEXT,
    "odoo_payment_id" INTEGER,
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "vendor_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_performance_reviews" (
    "id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "project_id" UUID,
    "qualityScore" INTEGER NOT NULL,
    "deliveryScore" INTEGER NOT NULL,
    "pricingScore" INTEGER NOT NULL,
    "communicationScore" INTEGER NOT NULL,
    "overallRating" DECIMAL(3,2) NOT NULL,
    "review_notes" TEXT,
    "reviewed_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_performance_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "procurement_outbox_events" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "aggregate_type" TEXT NOT NULL,
    "aggregate_id" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "processed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "procurement_outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organisation_procurement_configs_organisation_id_key" ON "organisation_procurement_configs"("organisation_id");

-- CreateIndex
CREATE INDEX "vendors_organisation_id_status_idx" ON "vendors"("organisation_id", "status");

-- CreateIndex
CREATE INDEX "vendors_organisation_id_category_idx" ON "vendors"("organisation_id", "category");

-- CreateIndex
CREATE INDEX "vendors_organisation_id_gstin_idx" ON "vendors"("organisation_id", "gstin");

-- CreateIndex
CREATE UNIQUE INDEX "vendors_organisation_id_vendor_number_key" ON "vendors"("organisation_id", "vendor_number");

-- CreateIndex
CREATE INDEX "vendor_bank_details_vendor_id_idx" ON "vendor_bank_details"("vendor_id");

-- CreateIndex
CREATE INDEX "vendor_contacts_vendor_id_idx" ON "vendor_contacts"("vendor_id");

-- CreateIndex
CREATE INDEX "vendor_documents_vendor_id_idx" ON "vendor_documents"("vendor_id");

-- CreateIndex
CREATE INDEX "vendor_material_prices_material_id_idx" ON "vendor_material_prices"("material_id");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_material_prices_vendor_id_material_id_key" ON "vendor_material_prices"("vendor_id", "material_id");

-- CreateIndex
CREATE INDEX "purchase_requisitions_organisation_id_status_idx" ON "purchase_requisitions"("organisation_id", "status");

-- CreateIndex
CREATE INDEX "purchase_requisitions_project_id_idx" ON "purchase_requisitions"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_requisitions_organisation_id_requisition_number_key" ON "purchase_requisitions"("organisation_id", "requisition_number");

-- CreateIndex
CREATE INDEX "purchase_requisition_items_requisition_id_idx" ON "purchase_requisition_items"("requisition_id");

-- CreateIndex
CREATE INDEX "purchase_requisition_items_material_id_idx" ON "purchase_requisition_items"("material_id");

-- CreateIndex
CREATE INDEX "purchase_requisition_approvals_requisition_id_idx" ON "purchase_requisition_approvals"("requisition_id");

-- CreateIndex
CREATE INDEX "rfqs_organisation_id_status_idx" ON "rfqs"("organisation_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "rfqs_organisation_id_rfq_number_key" ON "rfqs"("organisation_id", "rfq_number");

-- CreateIndex
CREATE INDEX "rfq_items_rfq_id_idx" ON "rfq_items"("rfq_id");

-- CreateIndex
CREATE UNIQUE INDEX "rfq_vendors_rfq_id_vendor_id_key" ON "rfq_vendors"("rfq_id", "vendor_id");

-- CreateIndex
CREATE INDEX "rfq_vendor_quote_items_rfq_vendor_id_idx" ON "rfq_vendor_quote_items"("rfq_vendor_id");

-- CreateIndex
CREATE INDEX "rfq_comparisons_rfq_id_idx" ON "rfq_comparisons"("rfq_id");

-- CreateIndex
CREATE INDEX "purchase_orders_organisation_id_status_idx" ON "purchase_orders"("organisation_id", "status");

-- CreateIndex
CREATE INDEX "purchase_orders_project_id_idx" ON "purchase_orders"("project_id");

-- CreateIndex
CREATE INDEX "purchase_orders_vendor_id_idx" ON "purchase_orders"("vendor_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_organisation_id_po_number_revision_number_key" ON "purchase_orders"("organisation_id", "po_number", "revision_number");

-- CreateIndex
CREATE INDEX "purchase_order_items_po_id_idx" ON "purchase_order_items"("po_id");

-- CreateIndex
CREATE INDEX "purchase_order_items_material_id_idx" ON "purchase_order_items"("material_id");

-- CreateIndex
CREATE INDEX "purchase_order_approvals_po_id_idx" ON "purchase_order_approvals"("po_id");

-- CreateIndex
CREATE INDEX "goods_receipt_notes_organisation_id_status_idx" ON "goods_receipt_notes"("organisation_id", "status");

-- CreateIndex
CREATE INDEX "goods_receipt_notes_po_id_idx" ON "goods_receipt_notes"("po_id");

-- CreateIndex
CREATE UNIQUE INDEX "goods_receipt_notes_organisation_id_grn_number_key" ON "goods_receipt_notes"("organisation_id", "grn_number");

-- CreateIndex
CREATE INDEX "goods_receipt_note_items_grn_id_idx" ON "goods_receipt_note_items"("grn_id");

-- CreateIndex
CREATE INDEX "goods_receipt_note_items_po_item_id_idx" ON "goods_receipt_note_items"("po_item_id");

-- CreateIndex
CREATE INDEX "goods_receipt_attachments_grn_id_idx" ON "goods_receipt_attachments"("grn_id");

-- CreateIndex
CREATE INDEX "vendor_invoices_organisation_id_status_idx" ON "vendor_invoices"("organisation_id", "status");

-- CreateIndex
CREATE INDEX "vendor_invoices_po_id_idx" ON "vendor_invoices"("po_id");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_invoices_organisation_id_vendor_id_invoice_number_key" ON "vendor_invoices"("organisation_id", "vendor_id", "invoice_number");

-- CreateIndex
CREATE INDEX "vendor_invoice_items_invoice_id_idx" ON "vendor_invoice_items"("invoice_id");

-- CreateIndex
CREATE INDEX "invoice_grn_matches_invoice_item_id_idx" ON "invoice_grn_matches"("invoice_item_id");

-- CreateIndex
CREATE INDEX "invoice_grn_matches_grn_item_id_idx" ON "invoice_grn_matches"("grn_item_id");

-- CreateIndex
CREATE INDEX "vendor_payments_organisation_id_status_idx" ON "vendor_payments"("organisation_id", "status");

-- CreateIndex
CREATE INDEX "vendor_payments_vendor_id_idx" ON "vendor_payments"("vendor_id");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_payments_organisation_id_payment_number_key" ON "vendor_payments"("organisation_id", "payment_number");

-- CreateIndex
CREATE INDEX "vendor_performance_reviews_vendor_id_idx" ON "vendor_performance_reviews"("vendor_id");

-- CreateIndex
CREATE INDEX "procurement_outbox_events_organisation_id_status_retry_coun_idx" ON "procurement_outbox_events"("organisation_id", "status", "retry_count", "created_at");

-- CreateIndex
CREATE INDEX "procurement_outbox_events_aggregate_id_idx" ON "procurement_outbox_events"("aggregate_id");

-- AddForeignKey
ALTER TABLE "organisation_procurement_configs" ADD CONSTRAINT "organisation_procurement_configs_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_bank_details" ADD CONSTRAINT "vendor_bank_details_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_bank_details" ADD CONSTRAINT "vendor_bank_details_verified_by_user_id_fkey" FOREIGN KEY ("verified_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_contacts" ADD CONSTRAINT "vendor_contacts_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_documents" ADD CONSTRAINT "vendor_documents_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_documents" ADD CONSTRAINT "vendor_documents_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_material_prices" ADD CONSTRAINT "vendor_material_prices_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_material_prices" ADD CONSTRAINT "vendor_material_prices_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_requisitions" ADD CONSTRAINT "purchase_requisitions_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_requisitions" ADD CONSTRAINT "purchase_requisitions_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_requisitions" ADD CONSTRAINT "purchase_requisitions_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_requisition_items" ADD CONSTRAINT "purchase_requisition_items_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "purchase_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_requisition_items" ADD CONSTRAINT "purchase_requisition_items_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_requisition_items" ADD CONSTRAINT "purchase_requisition_items_boq_item_id_fkey" FOREIGN KEY ("boq_item_id") REFERENCES "boq_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_requisition_approvals" ADD CONSTRAINT "purchase_requisition_approvals_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "purchase_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_requisition_approvals" ADD CONSTRAINT "purchase_requisition_approvals_approver_user_id_fkey" FOREIGN KEY ("approver_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfqs" ADD CONSTRAINT "rfqs_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfqs" ADD CONSTRAINT "rfqs_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "purchase_requisitions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_items" ADD CONSTRAINT "rfq_items_rfq_id_fkey" FOREIGN KEY ("rfq_id") REFERENCES "rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_items" ADD CONSTRAINT "rfq_items_pr_item_id_fkey" FOREIGN KEY ("pr_item_id") REFERENCES "purchase_requisition_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_items" ADD CONSTRAINT "rfq_items_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_vendors" ADD CONSTRAINT "rfq_vendors_rfq_id_fkey" FOREIGN KEY ("rfq_id") REFERENCES "rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_vendors" ADD CONSTRAINT "rfq_vendors_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_vendor_quote_items" ADD CONSTRAINT "rfq_vendor_quote_items_rfq_vendor_id_fkey" FOREIGN KEY ("rfq_vendor_id") REFERENCES "rfq_vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_vendor_quote_items" ADD CONSTRAINT "rfq_vendor_quote_items_rfq_item_id_fkey" FOREIGN KEY ("rfq_item_id") REFERENCES "rfq_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_comparisons" ADD CONSTRAINT "rfq_comparisons_rfq_id_fkey" FOREIGN KEY ("rfq_id") REFERENCES "rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_comparisons" ADD CONSTRAINT "rfq_comparisons_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "purchase_requisitions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_design_version_id_fkey" FOREIGN KEY ("design_version_id") REFERENCES "design_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_po_id_fkey" FOREIGN KEY ("po_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_pr_item_id_fkey" FOREIGN KEY ("pr_item_id") REFERENCES "purchase_requisition_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_approvals" ADD CONSTRAINT "purchase_order_approvals_po_id_fkey" FOREIGN KEY ("po_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_approvals" ADD CONSTRAINT "purchase_order_approvals_approver_user_id_fkey" FOREIGN KEY ("approver_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_notes" ADD CONSTRAINT "goods_receipt_notes_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_notes" ADD CONSTRAINT "goods_receipt_notes_po_id_fkey" FOREIGN KEY ("po_id") REFERENCES "purchase_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_notes" ADD CONSTRAINT "goods_receipt_notes_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_notes" ADD CONSTRAINT "goods_receipt_notes_inspected_by_user_id_fkey" FOREIGN KEY ("inspected_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_notes" ADD CONSTRAINT "goods_receipt_notes_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_note_items" ADD CONSTRAINT "goods_receipt_note_items_grn_id_fkey" FOREIGN KEY ("grn_id") REFERENCES "goods_receipt_notes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_note_items" ADD CONSTRAINT "goods_receipt_note_items_po_item_id_fkey" FOREIGN KEY ("po_item_id") REFERENCES "purchase_order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_attachments" ADD CONSTRAINT "goods_receipt_attachments_grn_id_fkey" FOREIGN KEY ("grn_id") REFERENCES "goods_receipt_notes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_invoices" ADD CONSTRAINT "vendor_invoices_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_invoices" ADD CONSTRAINT "vendor_invoices_po_id_fkey" FOREIGN KEY ("po_id") REFERENCES "purchase_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_invoices" ADD CONSTRAINT "vendor_invoices_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_invoices" ADD CONSTRAINT "vendor_invoices_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_invoice_items" ADD CONSTRAINT "vendor_invoice_items_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "vendor_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_invoice_items" ADD CONSTRAINT "vendor_invoice_items_po_item_id_fkey" FOREIGN KEY ("po_item_id") REFERENCES "purchase_order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_grn_matches" ADD CONSTRAINT "invoice_grn_matches_invoice_item_id_fkey" FOREIGN KEY ("invoice_item_id") REFERENCES "vendor_invoice_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_grn_matches" ADD CONSTRAINT "invoice_grn_matches_grn_item_id_fkey" FOREIGN KEY ("grn_item_id") REFERENCES "goods_receipt_note_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_payments" ADD CONSTRAINT "vendor_payments_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_payments" ADD CONSTRAINT "vendor_payments_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_payments" ADD CONSTRAINT "vendor_payments_po_id_fkey" FOREIGN KEY ("po_id") REFERENCES "purchase_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_payments" ADD CONSTRAINT "vendor_payments_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "vendor_invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_payments" ADD CONSTRAINT "vendor_payments_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_performance_reviews" ADD CONSTRAINT "vendor_performance_reviews_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_performance_reviews" ADD CONSTRAINT "vendor_performance_reviews_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procurement_outbox_events" ADD CONSTRAINT "procurement_outbox_events_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
