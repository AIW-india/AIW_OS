# AIW OS — Phase 5: Procurement & Vendor Management
## Document 08: Implementation Sequence, Risks, Dependencies & Open Decisions

### 1. Phased Implementation Sequence

To ensure stable incremental delivery without regression, Phase 5 should be executed in 6 ordered sprints:

```
[Sprint 5.1: Foundation & Vendors]
- Prisma Schema Migration for Phase 5 models
- RBAC Permission catalog additions and seeders
- Vendor Directory backend CRUD + Sensitive Bank Data masking
- Frontend Vendor Directory & Profile screens
         |
         v
[Sprint 5.2: Material Requisitions & Approvals]
- Material Requisition API & BOQ budget checks
- PR multi-tier approval workflow
- Frontend Requisition Builder & Site Engineer submission flow
         |
         v
[Sprint 5.3: RFQ & Comparative Analysis]
- RFQ generation from approved PR lines
- Multi-vendor quotation logging
- Automated Comparative Statement (CS) engine with L1 highlights
- Frontend Comparative Evaluation matrix & vendor selection screen
         |
         v
[Sprint 5.4: Purchase Orders & Drawing Integration]
- PO builder with standard material & custom fabrication types
- Phase 4 DesignVersion linkage for bespoke items
- Multi-tier PO approval engine (Tier 1 / 2 / 3)
- PO PDF generation and vendor dispatch
         |
         v
[Sprint 5.5: Goods Receipt (GRN) & Site QC]
- Site delivery logging & physical Gate Pass creation
- QC inspection: accepted vs damaged/rejected quantities with photos
- Delivery challan upload & PO balance quantity updating
         |
         v
[Sprint 5.6: 3-Way Matching, Invoicing & Odoo Outbox]
- Vendor tax invoice entry & 3-way matching engine (PO vs GRN vs Invoice)
- Variance detection & exception approval workflow
- Vendor payment vouchers (advance, progress, retention)
- Odoo Outbox queue handler (`ProcurementOutboxEvent`)
- Procurement Analytics Dashboard
```

---

### 2. Architectural Risks & Mitigation Strategies

| Risk | Impact | Architectural Mitigation Strategy |
| :--- | :--- | :--- |
| **Financial / Rounding Drift** | High (Accounting discrepancies) | Store all monetary values as `Decimal(18, 2)` and quantities as `Decimal(18, 4)`. Use Prisma Decimal wrapper / `decimal.js` for all server-side computations. Never use native JavaScript floats. |
| **Tight Coupling to Odoo** | High (Site operations blocked if Odoo is down) | Implement Transactional Outbox Pattern (`ProcurementOutboxEvent`). AIW OS operates independently. Odoo receives updates asynchronously via background queue workers. |
| **Double Counting Project Costs** | High (Distorted project P&L) | Clearly partition: **Committed Cost** (Approved POs), **Received Cost** (Accepted GRNs), and **Invoiced Cost** (Verified Invoices). Financial dashboards display these as distinct progression bars rather than summing them together. |
| **Sensitive Bank Details Leakage** | Critical (Compliance & Fraud risk) | Bank account numbers and IFSC codes are isolated in `VendorBankDetail`, masked by default in the API layer, and accessible only with explicit `vendors.manage_sensitive` RBAC permission. Access is audit-logged. |
| **Drawing Misalignment on Fabrication POs** | Medium (Rework at site) | PO schema includes optional `designVersionId`. Custom fabrication POs can only link to `APPROVED` drawing versions from Phase 4, preventing fabrication from stale drafts. |

---

### 3. Unresolved Business Decisions (Marked as TBD with Options)

The following business rules require confirmation from AIW India management before final implementation. They are architected with flexible configuration defaults:

#### Decision 1: Purchase Order Approval Thresholds
- **Current Architecture Default:**
  - Tier 1: Up to ₹50,000 (Project Manager / Procurement Manager)
  - Tier 2: ₹50,001 to ₹5,00,000 (Commercial Head / Operations Director)
  - Tier 3: Above ₹5,00,000 (Managing Director)
- **TBD Config Option:** Should these threshold tiers be hardcoded per organization type, or stored in an `OrganisationProcurementConfig` table to allow per-tenant customization?
- **Recommendation:** Implement `OrganisationProcurementConfig` with sensible system defaults.

#### Decision 2: 3-Way Matching Tolerance Thresholds
- **Current Architecture Default:** Strict 0% price tolerance (any rate deviation flags a variance) and 0% positive quantity tolerance (cannot invoice more than accepted GRN quantity). Rounding difference allowed: ₹5.00 max.
- **TBD Config Option:** Does AIW India allow minor price variation (e.g. ±2% for volatile commodities like steel or bulk cement) without halting automated invoice approval?
- **Recommendation:** Default to strict 0% price tolerance, with an "Approve with Variance" workflow reserved for users with `invoices.verify` permission.

#### Decision 3: Retention Money Holding Standard
- **Current Architecture Default:** Configurable per PO (default 5.00% retention on subtotal, released upon completion of defect liability period).
- **TBD Config Option:** Is retention applicable across all material categories, or strictly for subcontractors and custom fabrication orders?
- **Recommendation:** Keep retention as an optional, editable percentage at the PO header level, pre-defaulting to 0% for off-the-shelf standard materials and 5% for custom fabrication and services.

#### Decision 4: Odoo Integration Transport
- **Current Architecture Default:** REST / JSON webhook worker consuming the `ProcurementOutboxEvent` table.
- **TBD Config Option:** Will Odoo be connected via direct Odoo XML-RPC / JSON-RPC protocol, or via an enterprise integration middleware (e.g. n8n or Apache Kafka)?
- **Recommendation:** Implement a pluggable adapter interface `IOdooProcurementSyncAdapter` with an initial REST/JSON implementation, allowing simple swap to XML-RPC or webhook if needed.
