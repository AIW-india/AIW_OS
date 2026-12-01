# AIW OS — Phase 5: Procurement & Vendor Management
## Document 01: Architecture Overview, Existing System Reuse & Odoo Boundary

### 1. Executive Summary & Objective
Phase 5 introduces **Procurement & Vendor Management** to AIW OS, bridging commercial estimates (Phase 2), active site execution (Phase 3), and technical drawing specifications (Phase 4) with physical procurement, vendor contracting, goods receipt verification, and three-way invoice matching.

The overarching design principle for Phase 5 is:
1. **Zero Model Duplication:** Reuse existing organizational hierarchy, project entities, and core material master data (`Material`, `MaterialCategory`).
2. **Clear Boundary Separation with Odoo:** AIW OS is the primary operational ERP for site operations, commercial commitments, multi-level purchase approval chains, site goods inspection, and vendor billing approvals. Odoo remains the source of truth for physical inventory storage, multi-warehouse stock picking/valuation, and corporate double-entry general ledger.
3. **Asynchronous Outbox Integration:** AIW OS must never synchronously block or fail user actions based on external ERP availability. All synchronization with Odoo is event-driven and outbox-based.
4. **Strict Financial Integrity:** Commercial numbers (rates, taxes, totals, retentions) strictly utilize high-precision decimal storage (`Decimal(18,2)` or `Decimal(18,4)`) and explicit multi-tier approval gates.

---

### 2. Existing Architecture & Reusability Matrix

AIW OS already possesses robust foundational infrastructure. The table below outlines how existing modules and models are reused without creating redundant concepts:

| Existing Entity / Service | Location in Codebase | Phase 5 Role & Integration | Duplication Avoidance Rule |
| :--- | :--- | :--- | :--- |
| `Organisation` | `apps/api/prisma/schema.prisma` | Multi-tenancy root. All procurement documents (Requisitions, RFQs, POs, GRNs, Invoices, Payments, Vendors) enforce `organisationId` isolation. | Never create tenant-less procurement records. |
| `User`, `ProjectMembership`, `Role`, `Permission` | `apps/api/prisma/schema.prisma`, `apps/api/src/common/auth/` | Authentication, RBAC, project site assignment verification, and dynamic financial authorization tier checks. | Never create a separate "Vendor Portal User" or "Procurement Officer" model; attach RBAC roles and permissions to standard `User`. |
| `Material` & `MaterialCategory` | `apps/api/prisma/schema.prisma` (L785-830) | Core master item catalog. Defines SKU, UOM, HSN code, tax rate, and standard baseline rates. | **DO NOT** create a new `ProcurementItem` or `VendorItemMaster`. Requisition and PO items must reference `materialId` from `Material`. |
| `Project` | `apps/api/prisma/schema.prisma` (L1111-1171) | Target execution site. Procurement requisitions and POs link directly to `projectId`. Budget commitment checks compare PO totals against `budgetBaselineAmount`. | Never create duplicate site or job order models. |
| `BoqItem` & `Estimate` | `apps/api/prisma/schema.prisma` (L928-1040) | Source of budgeted quantities and baseline material specifications. Purchase requisitions can directly cite `boqItemId` for budget consumption audit. | Enables tracking of estimated vs purchased variance. |
| `DesignPackage` & `DesignVersion` | `apps/api/prisma/schema.prisma` (L1325-1390) | Technical specification linkage. Purchase orders for custom fabrication (e.g. millwork, custom glass, stone) can reference approved drawing versions. | Eliminates drawing mismatch during fabrication PO dispatch. |
| `AuditService` | `apps/api/src/common/audit/audit.service.ts` | Records immutable audit trails for every vendor state change, requisition approval, PO dispatch, and invoice verification. | Reuse `auditService.log()` with standard audit schema. |
| `ProjectDocument` / S3 Storage | `apps/api/src/modules/projects/`, `packages/` | File attachments for vendor GST certificates, quotation PDFs, signed PO copies, delivery challan scans, and tax invoices. | Standardize file upload endpoints using existing multipart handlers. |

---

### 3. ERP Boundary Definition: AIW OS vs. Odoo

AIW India operates a hybrid architecture: AIW OS drives turnkey project operations, design reviews, site execution, and vendor contracting. Odoo ERP manages centralized inventory warehousing, global stock valuation, and corporate GL accounting.

#### 3.1 Responsibility Division

```
+-----------------------------------------------------------------------------------+
|                                  AIW OS DOMAIN                                    |
| - Vendor Registration, Onboarding & GST/Bank Details                              |
| - Vendor Performance Ratings, Category Tagging & Preferred Status                |
| - Project Material Requisitions (PR) from Site Engineers                          |
| - Requisition Multi-tier Approval Workflows (Project Manager -> Commercial Head)  |
| - Request for Quotation (RFQ) & Comparative Statement Analysis                   |
| - Purchase Order (PO) Drafting, Multi-level Approval & Dispatch                   |
| - Site Goods Receipt Note (GRN): Physical Count, Quality Check & Damage Logging  |
| - Vendor Tax Invoice Receipt & 3-Way Matching (PO vs GRN vs Invoice)             |
| - Vendor Payment Milestones, Advance Adjustments & Retention Tracking             |
| - Real-time Project Committed Cost vs. Actual Cost vs. Budget Analysis            |
+-----------------------------------------------------------------------------------+
                                       |
                   [Outbox Events / Integration Outbox Queue]
                                       |
+-----------------------------------------------------------------------------------+
|                                    ODOO DOMAIN                                    |
| - Multi-warehouse Central Inventory Stock Levels (Raw materials, hardware)        |
| - Warehouse Internal Picking, Scrap, and Stock Transfers (Stock Moves)           |
| - Standard Costing / Weighted Average Costing (AVCO) Stock Valuation             |
| - Corporate General Ledger (GL) & Accounts Payable (AP) Ledger Journal Entries    |
| - Bank Reconciliation & Direct Net Banking / NEFT Payment Gateways               |
| - Statutory GST Return Filing (GSTR-1, GSTR-2B, GSTR-3B)                         |
+-----------------------------------------------------------------------------------+
```

#### 3.2 Key Integration Touchpoints & Contracts

1. **Vendor Synchronization (AIW OS -> Odoo):**
   - When a Vendor is marked `VERIFIED` and `ACTIVE` in AIW OS, an outbox event `VENDOR_SYNC_REQUESTED` is generated.
   - Odoo consumes the event to create or update `res.partner` with GSTIN, PAN, and payment terms.
   - Odoo returns `odoo_partner_id`, stored in AIW OS `Vendor.odooPartnerId`.

2. **Purchase Order Synchronization (AIW OS -> Odoo):**
   - When a PO reaches `APPROVED` status, AIW OS generates `PURCHASE_ORDER_CONFIRMED`.
   - Odoo receives the payload and creates a corresponding `purchase.order` in confirmed state so procurement records match.
   - Odoo returns `odoo_purchase_order_id`, stored in `PurchaseOrder.odooPoId`.

3. **Goods Receipt (GRN) & Stock Adjustment:**
   - **Critical Architectural Rule:** Site receipts in AIW OS represent direct site delivery (*Drop-shipping to project site*). For direct-to-site materials (e.g. cement, drywall, bulk plywood), AIW OS GRN confirms physical receipt for milestone billing and quality verification without treating the project site as an Odoo central warehouse.
   - If materials arrive at an AIW central warehouse, AIW OS triggers a `STOCK_RECEIPT_CONFIRMED` event, prompting Odoo to generate `stock.picking` (incoming receipt).

4. **Bill & Payment Synchronization (AIW OS <-> Odoo):**
   - AIW OS performs 3-way matching and creates an approved `VendorInvoice`.
   - AIW OS emits `VENDOR_INVOICE_APPROVED` -> Odoo creates `account.move` (Vendor Bill in Draft/Posted).
   - Once Odoo treasury executes bank disbursement, Odoo pushes `PAYMENT_EXECUTED` via webhook/message -> AIW OS updates `VendorPayment.status = PAID` and updates project cash outflow.

---

### 4. Integration Outbox Pattern

To guarantee fault tolerance and prevent tight synchronous coupling, Phase 5 implements the **Transactional Outbox Pattern**:

```
[ AIW OS DB Transaction ]
1. Update PurchaseOrder / VendorInvoice status
2. Insert Outbox Event record (event_type, payload, status = 'PENDING')
COMMIT TRANSACTION

[ Asynchronous Integration Worker / Cron ]
1. Poll unhandled outbox events (`PENDING`)
2. Post payload to Odoo REST / XML-RPC endpoint
3. On 200 OK: Mark outbox event `COMPLETED`, record `odoo_id`
4. On Failure: Increment `retry_count`, exponential backoff, mark `FAILED` after max attempts with alert.
```

If Odoo is offline, AIW OS site engineers, procurement managers, and approvers continue operations without disruption.
