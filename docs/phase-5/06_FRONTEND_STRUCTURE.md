# AIW OS — Phase 5: Procurement & Vendor Management
## Document 06: Frontend Page Structure & Navigation

### 1. Navigation Integration
In `apps/web/src/components/layout/AppShell.tsx`, a dedicated top-level section **Procurement** is introduced with the following navigation items:
- **Procurement Overview** (`/procurement`)
- **Vendor Directory** (`/procurement/vendors`)
- **Material Requisitions** (`/procurement/requisitions`)
- **RFQs & Comparative** (`/procurement/rfqs`)
- **Purchase Orders** (`/procurement/purchase-orders`)
- **Goods Receipts (GRN)** (`/procurement/grns`)
- **Vendor Invoices** (`/procurement/invoices`)
- **Payment Vouchers** (`/procurement/payments`)

---

### 2. Module Directory Structure

```
apps/web/src/modules/procurement/
├── components/
│   ├── ComparativeStatementTable.tsx     // Side-by-side vendor quotes with L1 highlight
│   ├── GrnInspectionModal.tsx            // Physical count input, photo dropzone, damage logging
│   ├── MaterialRequisitionItemTable.tsx  // Material picker with BOQ budget consumption bar
│   ├── PoApprovalTimeline.tsx            // Multi-tier signature status (PM -> Commercial -> MD)
│   ├── SensitiveBankDetailsView.tsx      // Masked/unmasked toggle with audit logging
│   ├── ThreeWayMatchAuditCard.tsx        // PO vs GRN vs Invoice line verification card
│   └── VendorRatingStars.tsx             // Interactive vendor review badge
├── hooks/
│   ├── useComparativeStatement.ts
│   ├── useProcurementDashboard.ts
│   ├── usePurchaseOrders.ts
│   └── useVendors.ts
├── pages/
│   ├── ComparativeStatementPage.tsx      // Evaluation & vendor selection
│   ├── CreateGoodsReceiptPage.tsx         // Site delivery registration
│   ├── CreatePurchaseOrderPage.tsx        // PO builder with material/fabrication picker
│   ├── CreateRequisitionPage.tsx          // Project material requisition builder
│   ├── CreateVendorPage.tsx               // Multi-step vendor registration
│   ├── GoodsReceiptDetailsPage.tsx        // GRN inspection card & gate pass
│   ├── GoodsReceiptsListPage.tsx          // Filterable GRN log
│   ├── ProcurementDashboardPage.tsx       // Financial metrics, aging POs, delivery status
│   ├── PurchaseOrderDetailsPage.tsx       // PO view, print format, dispatch, approvals
│   ├── PurchaseOrdersListPage.tsx         // PO management table
│   ├── RequisitionDetailsPage.tsx         // PR breakdown & conversion to RFQ/PO
│   ├── RequisitionsListPage.tsx           // PR list with urgency badges
│   ├── VendorDetailsPage.tsx              // Profile, contacts, documents, rates, rating
│   ├── VendorInvoicesListPage.tsx         // Invoice list & 3-way match status
│   └── VendorsListPage.tsx                // Vendor search, category filters, verification
└── types/
    └── procurement.types.ts
```

---

### 3. Screen Specifications & UX Guidelines

#### 3.1 Procurement Dashboard Page (`/procurement`)
- **KPI Metrics Cards:**
  - Active Purchase Orders & Total Committed Value.
  - Requisitions Pending Approval (with Overrun Alerts).
  - Deliveries Expected Today / Overdue Goods Receipts.
  - Invoices Awaiting 3-Way Match Verification.
  - Total Retention Amount Held.
- **Visual Analytics:**
  - Cost Commitment by Project vs Baseline Budget (progress bar).
  - Vendor On-Time Delivery Performance Distribution.

#### 3.2 Vendor Details Page (`/procurement/vendors/:id`)
- **Header:** Vendor Name, Vendor Number, Category Badge, Verification Status, Average Rating.
- **Tabs:**
  1. **Overview & Profile:** Business address, PAN, GSTIN, MSME badge, primary contacts.
  2. **Sensitive / Bank Details:** Masked display (`•••• •••• 4821`). "Reveal Details" button audits access and checks `vendors.manage_sensitive`.
  3. **Contracted Rates:** Table of contracted materials (`Material`, Unit, Contracted Rate, Lead Time).
  4. **Purchase History:** Tabular list of all POs awarded to this vendor with delivery status.
  5. **Performance Reviews:** Historic evaluation scores across Quality, Delivery, and Pricing.
  6. **Documents:** Uploaded GST certificates, MSME registrations, and agreements.

#### 3.3 Purchase Order Details Page (`/procurement/purchase-orders/:id`)
- **Header:** PO Number, Revision Number, Project Link, Vendor Name, Total Amount (INR), Status Badge.
- **Fabrication Drawing Banner:** If `designVersionId` is present, displays a direct preview link to the approved drawing package (Phase 4 integration).
- **Approval Workflow Stepper:** Visual timeline displaying Tier 1, Tier 2, and Tier 3 approvers with timestamps and status badges.
- **Actions:**
  - `Submit for Approval`
  - `Approve PO` (renders dialog with comment box based on user's authorized tier)
  - `Dispatch to Vendor` (generates PDF and triggers email/outbox sync)
  - `Create Amendment / Revision`
  - `Record Goods Receipt (GRN)` (quick action shortcut for site engineers)
