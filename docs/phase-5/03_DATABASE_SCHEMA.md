# AIW OS — Phase 5: Procurement & Vendor Management
## Document 03: Database Schema Specification (Prisma)

### 1. Data Design Principles
- **Organisation Multi-Tenancy:** Every top-level entity includes `organisationId` with an index and foreign key cascade to `Organisation`.
- **Decimal Precision:** Financial amounts (`Decimal(18, 2)`), quantities (`Decimal(18, 4)`), and tax rates (`Decimal(5, 2)`). Never use JavaScript floating-point numbers.
- **Audit Tracking:** All operational entities track `createdByUserId`, `updatedAt`, and immutable timeline activities.
- **Outbox Pattern:** Dedicated `ProcurementOutboxEvent` table to decouple external ERP (Odoo) operations.

---

### 2. Proposed Prisma Models

```prisma
// ==============================================================================
// PHASE 5: PROCUREMENT & VENDOR MANAGEMENT
// ==============================================================================

// ------------------------------------------------------------------------------
// VENDOR DIRECTORY & SENSITIVE DETAILS
// ------------------------------------------------------------------------------

model Vendor {
  id                  String    @id @default(uuid()) @db.Uuid
  organisationId      String    @map("organisation_id") @db.Uuid
  vendorNumber        String    @map("vendor_number") // e.g. VND-0001
  name                String
  tradeName           String?   @map("trade_name")
  category            String    // CIVIL_MATERIALS, ELECTRICAL, PLUMBING, WOODWORK, FINISHES, SUBCONTRACTOR, SERVICES
  status              String    @default("DRAFT") // DRAFT, UNDER_VERIFICATION, ACTIVE, SUSPENDED, BLACKLISTED
  rating              Decimal   @default(0.00) @db.Decimal(3, 2) // 0.00 to 5.00
  
  // Business Identifiers
  panNumber           String?   @map("pan_number")
  gstin               String?   @map("gstin")
  msmeType            String?   @map("msme_type") // MICRO, SMALL, MEDIUM, NONE
  msmeRegistrationNo  String?   @map("msme_reg_no")
  
  // Contact & Address
  primaryEmail        String?   @map("primary_email")
  primaryPhone        String?   @map("primary_phone")
  website             String?
  registeredAddress   String?   @map("registered_address")
  city                String?
  state               String?
  pincode             String?
  country             String    @default("India")
  
  // Payment Terms
  creditDays          Int       @default(30) @map("credit_days")
  standardPaymentTerm String?   @map("standard_payment_term") // NET30, ADVANCE_50, MILESTONE
  
  // External ERP Link (Odoo)
  odooPartnerId       Int?      @map("odoo_partner_id")

  createdByUserId     String?   @map("created_by_user_id") @db.Uuid
  createdAt           DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt           DateTime  @updatedAt @map("updated_at") @db.Timestamptz(6)

  // Relations
  organisation        Organisation        @relation(fields: [organisationId], references: [id], onDelete: Cascade)
  createdBy           User?               @relation("VendorCreatedBy", fields: [createdByUserId], references: [id], onDelete: SetNull)
  bankDetails         VendorBankDetail[]
  contacts            VendorContact[]
  documents           VendorDocument[]
  materialRates       VendorMaterialPrice[]
  purchaseOrders      PurchaseOrder[]
  rfqVendors          RfqVendor[]
  grns                GoodsReceiptNote[]
  invoices            VendorInvoice[]
  payments            VendorPayment[]
  performanceReviews  VendorPerformanceReview[]

  @@unique([organisationId, vendorNumber])
  @@index([organisationId, status])
  @@index([organisationId, category])
  @@index([organisationId, gstin])
  @@map("vendors")
}

model VendorBankDetail {
  id             String   @id @default(uuid()) @db.Uuid
  vendorId       String   @map("vendor_id") @db.Uuid
  accountHolder  String   @map("account_holder")
  bankName       String   @map("bank_name")
  accountNumber  String   @map("account_number") // Stored encrypted/restricted
  ifscCode       String   @map("ifsc_code")
  branchName     String?  @map("branch_name")
  isPrimary      Boolean  @default(true) @map("is_primary")
  isVerified     Boolean  @default(false) @map("is_verified")
  verifiedAt     DateTime? @map("verified_at") @db.Timestamptz(6)
  verifiedByUserId String? @map("verified_by_user_id") @db.Uuid
  createdAt      DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt      DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  vendor         Vendor   @relation(fields: [vendorId], references: [id], onDelete: Cascade)

  @@index([vendorId])
  @@map("vendor_bank_details")
}

model VendorContact {
  id             String   @id @default(uuid()) @db.Uuid
  vendorId       String   @map("vendor_id") @db.Uuid
  name           String
  designation    String?
  email          String?
  phone          String
  isPrimary      Boolean  @default(false) @map("is_primary")
  createdAt      DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt      DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  vendor         Vendor   @relation(fields: [vendorId], references: [id], onDelete: Cascade)

  @@index([vendorId])
  @@map("vendor_contacts")
}

model VendorDocument {
  id             String   @id @default(uuid()) @db.Uuid
  vendorId       String   @map("vendor_id") @db.Uuid
  documentType   String   // GST_CERTIFICATE, PAN_CARD, CANCELLED_CHEQUE, MSME_CERT, AGREEMENT
  fileName       String   @map("file_name")
  fileKey        String   @map("file_key")
  fileUrl        String   @map("file_url")
  mimeType       String   @map("mime_type")
  fileSizeBytes  Int      @map("file_size_bytes")
  uploadedByUserId String? @map("uploaded_by_user_id") @db.Uuid
  createdAt      DateTime @default(now()) @map("created_at") @db.Timestamptz(6)

  vendor         Vendor   @relation(fields: [vendorId], references: [id], onDelete: Cascade)

  @@index([vendorId])
  @@map("vendor_documents")
}

// ------------------------------------------------------------------------------
// VENDOR CATALOG & CONTRACTED RATES
// ------------------------------------------------------------------------------

model VendorMaterialPrice {
  id             String   @id @default(uuid()) @db.Uuid
  vendorId       String   @map("vendor_id") @db.Uuid
  materialId     String   @map("material_id") @db.Uuid
  unitRate       Decimal  @map("unit_rate") @db.Decimal(18, 2)
  leadTimeDays   Int?     @map("lead_time_days")
  minOrderQty    Decimal? @map("min_order_qty") @db.Decimal(18, 4)
  validUntil     DateTime? @map("valid_until") @db.Timestamptz(6)
  isPreferred    Boolean  @default(false) @map("is_preferred")
  createdAt      DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt      DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  vendor         Vendor   @relation(fields: [vendorId], references: [id], onDelete: Cascade)
  material       Material @relation(fields: [materialId], references: [id], onDelete: Cascade)

  @@unique([vendorId, materialId])
  @@index([materialId])
  @@map("vendor_material_prices")
}

// ------------------------------------------------------------------------------
// MATERIAL REQUISITIONS (PURCHASE REQUISITION - PR)
// ------------------------------------------------------------------------------

model PurchaseRequisition {
  id                  String    @id @default(uuid()) @db.Uuid
  organisationId      String    @map("organisation_id") @db.Uuid
  requisitionNumber   String    @map("requisition_number") // e.g. PR-0001
  projectId           String    @map("project_id") @db.Uuid
  title               String
  priority            String    @default("MEDIUM") // LOW, MEDIUM, HIGH, URGENT
  status              String    @default("DRAFT")  // DRAFT, SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED, CANCELLED
  requiredByDate      DateTime  @map("required_by_date") @db.Timestamptz(6)
  siteDeliveryAddress String?   @map("site_delivery_address")
  isBudgetOverrun     Boolean   @default(false) @map("is_budget_overrun")
  remarks             String?

  createdByUserId     String?   @map("created_by_user_id") @db.Uuid
  createdAt           DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt           DateTime  @updatedAt @map("updated_at") @db.Timestamptz(6)

  // Relations
  organisation        Organisation  @relation(fields: [organisationId], references: [id], onDelete: Cascade)
  project             Project       @relation(fields: [projectId], references: [id], onDelete: Cascade)
  createdBy           User?         @relation("PRCreatedBy", fields: [createdByUserId], references: [id], onDelete: SetNull)
  items               PurchaseRequisitionItem[]
  approvals           PurchaseRequisitionApproval[]
  rfqs                Rfq[]
  purchaseOrders      PurchaseOrder[]

  @@unique([organisationId, requisitionNumber])
  @@index([organisationId, status])
  @@index([projectId])
  @@map("purchase_requisitions")
}

model PurchaseRequisitionItem {
  id                  String   @id @default(uuid()) @db.Uuid
  requisitionId       String   @map("requisition_id") @db.Uuid
  materialId          String   @map("material_id") @db.Uuid
  boqItemId           String?  @map("boq_item_id") @db.Uuid
  requestedQty        Decimal  @map("requested_qty") @db.Decimal(18, 4)
  approvedQty         Decimal? @map("approved_qty") @db.Decimal(18, 4)
  orderedQty          Decimal  @default(0.00) @map("ordered_qty") @db.Decimal(18, 4)
  specifications      String?
  createdAt           DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt           DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  requisition         PurchaseRequisition @relation(fields: [requisitionId], references: [id], onDelete: Cascade)
  material            Material            @relation(fields: [materialId], references: [id], onDelete: Restrict)
  boqItem             BoqItem?            @relation(fields: [boqItemId], references: [id], onDelete: SetNull)
  rfqItems            RfqItem[]
  poItems             PurchaseOrderItem[]

  @@index([requisitionId])
  @@index([materialId])
  @@map("purchase_requisition_items")
}

model PurchaseRequisitionApproval {
  id             String    @id @default(uuid()) @db.Uuid
  requisitionId  String    @map("requisition_id") @db.Uuid
  approverUserId String    @map("approver_user_id") @db.Uuid
  level          Int       @default(1) // 1: PM, 2: Commercial Head, 3: Director
  status         String    @default("PENDING") // PENDING, APPROVED, REJECTED
  comments       String?
  actionDate     DateTime? @map("action_date") @db.Timestamptz(6)
  createdAt      DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)

  requisition    PurchaseRequisition @relation(fields: [requisitionId], references: [id], onDelete: Cascade)
  approver       User                @relation(fields: [approverUserId], references: [id], onDelete: Restrict)

  @@index([requisitionId])
  @@map("purchase_requisition_approvals")
}

// ------------------------------------------------------------------------------
// RFQ & COMPARATIVE QUOTES
// ------------------------------------------------------------------------------

model Rfq {
  id             String    @id @default(uuid()) @db.Uuid
  organisationId String    @map("organisation_id") @db.Uuid
  rfqNumber      String    @map("rfq_number") // RFQ-0001
  requisitionId  String?   @map("requisition_id") @db.Uuid
  title          String
  status         String    @default("DRAFT") // DRAFT, ISSUED, EVALUATED, CLOSED
  dueDate        DateTime  @map("due_date") @db.Timestamptz(6)
  remarks        String?
  createdAt      DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt      DateTime  @updatedAt @map("updated_at") @db.Timestamptz(6)

  organisation   Organisation @relation(fields: [organisationId], references: [id], onDelete: Cascade)
  requisition    PurchaseRequisition? @relation(fields: [requisitionId], references: [id], onDelete: SetNull)
  items          RfqItem[]
  vendors        RfqVendor[]
  comparisons    RfqComparison[]

  @@unique([organisationId, rfqNumber])
  @@index([organisationId, status])
  @@map("rfqs")
}

model RfqItem {
  id             String   @id @default(uuid()) @db.Uuid
  rfqId          String   @map("rfq_id") @db.Uuid
  prItemId       String?  @map("pr_item_id") @db.Uuid
  materialId     String   @map("material_id") @db.Uuid
  quantity       Decimal  @db.Decimal(18, 4)
  targetRate     Decimal? @map("target_rate") @db.Decimal(18, 2)

  rfq            Rfq      @relation(fields: [rfqId], references: [id], onDelete: Cascade)
  prItem         PurchaseRequisitionItem? @relation(fields: [prItemId], references: [id], onDelete: SetNull)
  material       Material @relation(fields: [materialId], references: [id], onDelete: Restrict)
  vendorQuotes   RfqVendorQuoteItem[]

  @@index([rfqId])
  @@map("rfq_items")
}

model RfqVendor {
  id             String    @id @default(uuid()) @db.Uuid
  rfqId          String    @map("rfq_id") @db.Uuid
  vendorId       String    @map("vendor_id") @db.Uuid
  status         String    @default("INVITED") // INVITED, QUOTED, DECLINED, SELECTED
  quoteRefNumber String?   @map("quote_ref_number")
  quotedAt       DateTime? @map("quoted_at") @db.Timestamptz(6)
  totalAmount    Decimal?  @map("total_amount") @db.Decimal(18, 2)
  deliveryTerms  String?   @map("delivery_terms")
  paymentTerms   String?   @map("payment_terms")
  validUntil     DateTime? @map("valid_until") @db.Timestamptz(6)

  rfq            Rfq       @relation(fields: [rfqId], references: [id], onDelete: Cascade)
  vendor         Vendor    @relation(fields: [vendorId], references: [id], onDelete: Cascade)
  quoteItems     RfqVendorQuoteItem[]

  @@unique([rfqId, vendorId])
  @@map("rfq_vendors")
}

model RfqVendorQuoteItem {
  id             String   @id @default(uuid()) @db.Uuid
  rfqVendorId    String   @map("rfq_vendor_id") @db.Uuid
  rfqItemId      String   @map("rfq_item_id") @db.Uuid
  unitRate       Decimal  @map("unit_rate") @db.Decimal(18, 2)
  taxRate        Decimal  @default(18.00) @map("tax_rate") @db.Decimal(5, 2)
  freightAmount  Decimal  @default(0.00) @map("freight_amount") @db.Decimal(18, 2)
  lineTotal      Decimal  @map("line_total") @db.Decimal(18, 2)
  leadTimeDays   Int?     @map("lead_time_days")

  rfqVendor      RfqVendor @relation(fields: [rfqVendorId], references: [id], onDelete: Cascade)
  rfqItem        RfqItem   @relation(fields: [rfqItemId], references: [id], onDelete: Cascade)

  @@index([rfqVendorId])
  @@map("rfq_vendor_quote_items")
}

model RfqComparison {
  id             String   @id @default(uuid()) @db.Uuid
  rfqId          String   @map("rfq_id") @db.Uuid
  selectedVendorId String @map("selected_vendor_id") @db.Uuid
  justification  String
  isL1Bidder     Boolean  @map("is_l1_bidder")
  approvedByUserId String @map("approved_by_user_id") @db.Uuid
  createdAt      DateTime @default(now()) @map("created_at") @db.Timestamptz(6)

  rfq            Rfq      @relation(fields: [rfqId], references: [id], onDelete: Cascade)

  @@index([rfqId])
  @@map("rfq_comparisons")
}

// ------------------------------------------------------------------------------
// PURCHASE ORDERS (PO) & APPROVAL MATRIX
// ------------------------------------------------------------------------------

model PurchaseOrder {
  id                  String    @id @default(uuid()) @db.Uuid
  organisationId      String    @map("organisation_id") @db.Uuid
  poNumber            String    @map("po_number") // e.g. PO-0001
  revisionNumber      Int       @default(0) @map("revision_number")
  projectId           String    @map("project_id") @db.Uuid
  vendorId            String    @map("vendor_id") @db.Uuid
  requisitionId       String?   @map("requisition_id") @db.Uuid
  designVersionId     String?   @map("design_version_id") @db.Uuid // Optional linkage to Phase 4 drawing
  orderType           String    @default("STANDARD_MATERIAL") // STANDARD_MATERIAL, CUSTOM_FABRICATION, SERVICE_SUBCONTRACT
  status              String    @default("DRAFT") // DRAFT, PENDING_APPROVAL, APPROVED, DISPATCHED, PARTIALLY_RECEIVED, COMPLETED, CANCELLED
  
  // Delivery & Terms
  deliveryAddress     String    @map("delivery_address")
  expectedDeliveryDate DateTime @map("expected_delivery_date") @db.Timestamptz(6)
  paymentTerms        String    @map("payment_terms")
  shippingTerms       String?   @map("shipping_terms") // FOR_SITE, EX_FACTORY
  
  // Financial Summary
  subtotalAmount      Decimal   @map("subtotal_amount") @db.Decimal(18, 2)
  taxAmount           Decimal   @map("tax_amount") @db.Decimal(18, 2)
  freightAmount       Decimal   @default(0.00) @map("freight_amount") @db.Decimal(18, 2)
  totalAmount         Decimal   @map("total_amount") @db.Decimal(18, 2)
  retentionPercentage Decimal   @default(0.00) @map("retention_percentage") @db.Decimal(5, 2)
  advancePercentage   Decimal   @default(0.00) @map("advance_percentage") @db.Decimal(5, 2)

  // Tracking Flags
  isAmendment         Boolean   @default(false) @map("is_amendment")
  amendmentReason     String?   @map("amendment_reason")
  parentPoId          String?   @map("parent_po_id") @db.Uuid // For PO revision lineage
  
  // External ERP Link (Odoo)
  odooPoId            Int?      @map("odoo_po_id")

  createdByUserId     String?   @map("created_by_user_id") @db.Uuid
  createdAt           DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt           DateTime  @updatedAt @map("updated_at") @db.Timestamptz(6)

  // Relations
  organisation        Organisation  @relation(fields: [organisationId], references: [id], onDelete: Cascade)
  project             Project       @relation(fields: [projectId], references: [id], onDelete: Cascade)
  vendor              Vendor        @relation(fields: [vendorId], references: [id], onDelete: Restrict)
  requisition         PurchaseRequisition? @relation(fields: [requisitionId], references: [id], onDelete: SetNull)
  designVersion       DesignVersion? @relation(fields: [designVersionId], references: [id], onDelete: SetNull)
  createdBy           User?         @relation("POCreatedBy", fields: [createdByUserId], references: [id], onDelete: SetNull)
  
  items               PurchaseOrderItem[]
  approvals           PurchaseOrderApproval[]
  grns                GoodsReceiptNote[]
  invoices            VendorInvoice[]
  payments            VendorPayment[]

  @@unique([organisationId, poNumber, revisionNumber])
  @@index([organisationId, status])
  @@index([projectId])
  @@index([vendorId])
  @@map("purchase_orders")
}

model PurchaseOrderItem {
  id             String   @id @default(uuid()) @db.Uuid
  poId           String   @map("po_id") @db.Uuid
  prItemId       String?  @map("pr_item_id") @db.Uuid
  materialId     String   @map("material_id") @db.Uuid
  description    String?
  quantity       Decimal  @db.Decimal(18, 4)
  unitRate       Decimal  @map("unit_rate") @db.Decimal(18, 2)
  taxRate        Decimal  @default(18.00) @map("tax_rate") @db.Decimal(5, 2)
  taxAmount      Decimal  @map("tax_amount") @db.Decimal(18, 2)
  lineTotal      Decimal  @map("line_total") @db.Decimal(18, 2)
  receivedQty    Decimal  @default(0.00) @map("received_qty") @db.Decimal(18, 4)
  invoicedQty    Decimal  @default(0.00) @map("invoiced_qty") @db.Decimal(18, 4)

  purchaseOrder  PurchaseOrder @relation(fields: [poId], references: [id], onDelete: Cascade)
  prItem         PurchaseRequisitionItem? @relation(fields: [prItemId], references: [id], onDelete: SetNull)
  material       Material      @relation(fields: [materialId], references: [id], onDelete: Restrict)
  grnItems       GoodsReceiptNoteItem[]
  invoiceItems   VendorInvoiceItem[]

  @@index([poId])
  @@index([materialId])
  @@map("purchase_order_items")
}

model PurchaseOrderApproval {
  id             String    @id @default(uuid()) @db.Uuid
  poId           String    @map("po_id") @db.Uuid
  tierLevel      Int       @map("tier_level") // 1: PM (<=50k), 2: Commercial (<=5L), 3: MD (>5L)
  approverUserId String    @map("approver_user_id") @db.Uuid
  status         String    @default("PENDING") // PENDING, APPROVED, REJECTED
  comments       String?
  actionDate     DateTime? @map("action_date") @db.Timestamptz(6)
  createdAt      DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)

  purchaseOrder  PurchaseOrder @relation(fields: [poId], references: [id], onDelete: Cascade)
  approver       User          @relation(fields: [approverUserId], references: [id], onDelete: Restrict)

  @@index([poId])
  @@map("purchase_order_approvals")
}

// ------------------------------------------------------------------------------
// GOODS RECEIPT NOTE (GRN) & SITE INSPECTION
// ------------------------------------------------------------------------------

model GoodsReceiptNote {
  id                  String    @id @default(uuid()) @db.Uuid
  organisationId      String    @map("organisation_id") @db.Uuid
  grnNumber           String    @map("grn_number") // GRN-0001
  poId                String    @map("po_id") @db.Uuid
  vendorId            String    @map("vendor_id") @db.Uuid
  deliveryChallanNo   String    @map("delivery_challan_no")
  deliveryChallanDate DateTime  @map("delivery_challan_date") @db.Timestamptz(6)
  vehicleNumber       String?   @map("vehicle_number")
  transporterName     String?   @map("transporter_name")
  gatePassNumber      String?   @map("gate_pass_number")
  status              String    @default("SUBMITTED") // SUBMITTED, INSPECTED, CERTIFIED, REJECTED
  qcInspectionRemarks String?   @map("qc_inspection_remarks")
  inspectedByUserId   String?   @map("inspected_by_user_id") @db.Uuid
  inspectedAt         DateTime? @map("inspected_at") @db.Timestamptz(6)

  createdByUserId     String?   @map("created_by_user_id") @db.Uuid
  createdAt           DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt           DateTime  @updatedAt @map("updated_at") @db.Timestamptz(6)

  organisation        Organisation  @relation(fields: [organisationId], references: [id], onDelete: Cascade)
  purchaseOrder       PurchaseOrder @relation(fields: [poId], references: [id], onDelete: Restrict)
  vendor              Vendor        @relation(fields: [vendorId], references: [id], onDelete: Restrict)
  items               GoodsReceiptNoteItem[]
  attachments         GoodsReceiptAttachment[]

  @@unique([organisationId, grnNumber])
  @@index([organisationId, status])
  @@index([poId])
  @@map("goods_receipt_notes")
}

model GoodsReceiptNoteItem {
  id             String   @id @default(uuid()) @db.Uuid
  grnId          String   @map("grn_id") @db.Uuid
  poItemId       String   @map("po_item_id") @db.Uuid
  challanQty     Decimal  @map("challan_qty") @db.Decimal(18, 4)
  receivedQty    Decimal  @map("received_qty") @db.Decimal(18, 4)
  acceptedQty    Decimal  @map("accepted_qty") @db.Decimal(18, 4)
  rejectedQty    Decimal  @default(0.00) @map("rejected_qty") @db.Decimal(18, 4)
  rejectionReason String? @map("rejection_reason")

  grn            GoodsReceiptNote  @relation(fields: [grnId], references: [id], onDelete: Cascade)
  poItem         PurchaseOrderItem @relation(fields: [poItemId], references: [id], onDelete: Restrict)
  invoiceMatches InvoiceGrnMatch[]

  @@index([grnId])
  @@index([poItemId])
  @@map("goods_receipt_note_items")
}

model GoodsReceiptAttachment {
  id             String   @id @default(uuid()) @db.Uuid
  grnId          String   @map("grn_id") @db.Uuid
  category       String   // CHALLAN_SCAN, DAMAGE_PHOTO, WEIGHMENT_SLIP, GATE_PASS
  fileName       String   @map("file_name")
  fileKey        String   @map("file_key")
  fileUrl        String   @map("file_url")
  createdAt      DateTime @default(now()) @map("created_at") @db.Timestamptz(6)

  grn            GoodsReceiptNote @relation(fields: [grnId], references: [id], onDelete: Cascade)

  @@index([grnId])
  @@map("goods_receipt_attachments")
}

// ------------------------------------------------------------------------------
// VENDOR INVOICES & 3-WAY MATCHING
// ------------------------------------------------------------------------------

model VendorInvoice {
  id                  String    @id @default(uuid()) @db.Uuid
  organisationId      String    @map("organisation_id") @db.Uuid
  poId                String    @map("po_id") @db.Uuid
  vendorId            String    @map("vendor_id") @db.Uuid
  invoiceNumber       String    @map("invoice_number")
  invoiceDate         DateTime  @map("invoice_date") @db.Timestamptz(6)
  receivedDate        DateTime  @default(now()) @map("received_date") @db.Timestamptz(6)
  subtotalAmount      Decimal   @map("subtotal_amount") @db.Decimal(18, 2)
  taxAmount           Decimal   @map("tax_amount") @db.Decimal(18, 2)
  totalAmount         Decimal   @map("total_amount") @db.Decimal(18, 2)
  retentionDeduction  Decimal   @default(0.00) @map("retention_deduction") @db.Decimal(18, 2)
  advanceDeduction    Decimal   @default(0.00) @map("advance_deduction") @db.Decimal(18, 2)
  netPayableAmount    Decimal   @map("net_payable_amount") @db.Decimal(18, 2)
  paidAmount          Decimal   @default(0.00) @map("paid_amount") @db.Decimal(18, 2)
  
  matchStatus         String    @default("PENDING") // PENDING, PERFECT_MATCH, VARIANCE_DETECTED, EXCEPTION_APPROVED
  status              String    @default("SUBMITTED") // SUBMITTED, VERIFIED, APPROVED_FOR_PAYMENT, PARTIALLY_PAID, PAID, REJECTED
  varianceNotes       String?   @map("variance_notes")
  invoiceFileUrl      String?   @map("invoice_file_url")

  // External ERP Link (Odoo Vendor Bill)
  odooBillId          Int?      @map("odoo_bill_id")

  createdByUserId     String?   @map("created_by_user_id") @db.Uuid
  createdAt           DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt           DateTime  @updatedAt @map("updated_at") @db.Timestamptz(6)

  organisation        Organisation  @relation(fields: [organisationId], references: [id], onDelete: Cascade)
  purchaseOrder       PurchaseOrder @relation(fields: [poId], references: [id], onDelete: Restrict)
  vendor              Vendor        @relation(fields: [vendorId], references: [id], onDelete: Restrict)
  items               VendorInvoiceItem[]
  payments            VendorPayment[]

  @@unique([organisationId, vendorId, invoiceNumber])
  @@index([organisationId, status])
  @@index([poId])
  @@map("vendor_invoices")
}

model VendorInvoiceItem {
  id             String   @id @default(uuid()) @db.Uuid
  invoiceId      String   @map("invoice_id") @db.Uuid
  poItemId       String   @map("po_item_id") @db.Uuid
  billedQty      Decimal  @map("billed_qty") @db.Decimal(18, 4)
  unitRate       Decimal  @map("unit_rate") @db.Decimal(18, 2)
  taxRate        Decimal  @map("tax_rate") @db.Decimal(5, 2)
  taxAmount      Decimal  @map("tax_amount") @db.Decimal(18, 2)
  lineTotal      Decimal  @map("line_total") @db.Decimal(18, 2)

  invoice        VendorInvoice     @relation(fields: [invoiceId], references: [id], onDelete: Cascade)
  poItem         PurchaseOrderItem @relation(fields: [poItemId], references: [id], onDelete: Restrict)
  matches        InvoiceGrnMatch[]

  @@index([invoiceId])
  @@map("vendor_invoice_items")
}

model InvoiceGrnMatch {
  id                 String   @id @default(uuid()) @db.Uuid
  invoiceItemId      String   @map("invoice_item_id") @db.Uuid
  grnItemId          String   @map("grn_item_id") @db.Uuid
  matchedQty         Decimal  @map("matched_qty") @db.Decimal(18, 4)
  quantityVariance   Decimal  @default(0.00) @map("quantity_variance") @db.Decimal(18, 4)
  priceVariance      Decimal  @default(0.00) @map("price_variance") @db.Decimal(18, 2)

  invoiceItem        VendorInvoiceItem    @relation(fields: [invoiceItemId], references: [id], onDelete: Cascade)
  grnItem            GoodsReceiptNoteItem @relation(fields: [grnItemId], references: [id], onDelete: Cascade)

  @@index([invoiceItemId])
  @@index([grnItemId])
  @@map("invoice_grn_matches")
}

// ------------------------------------------------------------------------------
// VENDOR PAYMENTS & FINANCIAL SETTLEMENTS
// ------------------------------------------------------------------------------

model VendorPayment {
  id                  String    @id @default(uuid()) @db.Uuid
  organisationId      String    @map("organisation_id") @db.Uuid
  paymentNumber       String    @map("payment_number") // PAY-0001
  vendorId            String    @map("vendor_id") @db.Uuid
  poId                String?   @map("po_id") @db.Uuid
  invoiceId           String?   @map("invoice_id") @db.Uuid
  paymentType         String    // ADVANCE, PROGRESS, RETENTION_RELEASE
  amount              Decimal   @db.Decimal(18, 2)
  paymentMode         String    // NEFT, RTGS, CHEQUE, UPI
  paymentReference    String?   @map("payment_reference") // UTR number
  paymentDate         DateTime  @map("payment_date") @db.Timestamptz(6)
  status              String    @default("PENDING") // PENDING, PROCESSED, PAID, FAILED, CANCELLED
  remarks             String?

  // External ERP Link (Odoo Payment)
  odooPaymentId       Int?      @map("odoo_payment_id")

  createdByUserId     String?   @map("created_by_user_id") @db.Uuid
  createdAt           DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt           DateTime  @updatedAt @map("updated_at") @db.Timestamptz(6)

  organisation        Organisation   @relation(fields: [organisationId], references: [id], onDelete: Cascade)
  vendor              Vendor         @relation(fields: [vendorId], references: [id], onDelete: Restrict)
  purchaseOrder       PurchaseOrder? @relation(fields: [poId], references: [id], onDelete: SetNull)
  invoice             VendorInvoice? @relation(fields: [invoiceId], references: [id], onDelete: SetNull)

  @@unique([organisationId, paymentNumber])
  @@index([organisationId, status])
  @@index([vendorId])
  @@map("vendor_payments")
}

// ------------------------------------------------------------------------------
// VENDOR EVALUATION & REVIEWS
// ------------------------------------------------------------------------------

model VendorPerformanceReview {
  id                 String   @id @default(uuid()) @db.Uuid
  vendorId           String   @map("vendor_id") @db.Uuid
  projectId          String?  @map("project_id") @db.Uuid
  qualityScore       Int      // 1 to 5
  deliveryScore      Int      // 1 to 5
  pricingScore       Int      // 1 to 5
  communicationScore Int      // 1 to 5
  overallRating      Decimal  @db.Decimal(3, 2)
  reviewNotes        String?  @map("review_notes")
  reviewedByUserId   String   @map("reviewed_by_user_id") @db.Uuid
  createdAt          DateTime @default(now()) @map("created_at") @db.Timestamptz(6)

  vendor             Vendor   @relation(fields: [vendorId], references: [id], onDelete: Cascade)

  @@index([vendorId])
  @@map("vendor_performance_reviews")
}

// ------------------------------------------------------------------------------
// INTEGRATION OUTBOX (ODOO ERP SYNCHRONIZATION)
// ------------------------------------------------------------------------------

model ProcurementOutboxEvent {
  id             String    @id @default(uuid()) @db.Uuid
  organisationId String    @map("organisation_id") @db.Uuid
  eventType      String    @map("event_type") // VENDOR_SYNC, PO_CONFIRM, GRN_STOCK_MOVE, INVOICE_POST, PAYMENT_RECORD
  aggregateType  String    @map("aggregate_type") // Vendor, PurchaseOrder, GoodsReceiptNote, VendorInvoice, VendorPayment
  aggregateId    String    @map("aggregate_id") @db.Uuid
  payload        Json
  status         String    @default("PENDING") // PENDING, PROCESSING, COMPLETED, FAILED
  retryCount     Int       @default(0) @map("retry_count")
  lastError      String?   @map("last_error")
  processedAt    DateTime? @map("processed_at") @db.Timestamptz(6)
  createdAt      DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)

  @@index([status, retryCount, createdAt])
  @@index([aggregateId])
  @@map("procurement_outbox_events")
}
```
