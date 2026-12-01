# AIW OS — Phase 5: Procurement & Vendor Management
## Document 07: Testing Strategy & Quality Assurance Plan

### 1. Test Levels & Objectives
The testing suite for Phase 5 is structured into four distinct layers:

```
+--------------------------------------------------------------+
| 4. Browser-Based E2E QA (Playwright / Webview)               |
|    - End-to-end user journeys (PR -> RFQ -> PO -> GRN -> AP)|
+--------------------------------------------------------------+
| 3. RBAC & Multi-Tenant Isolation Tests                       |
|    - Cross-tenant data leakage checks & permission gates     |
+--------------------------------------------------------------+
| 2. API Integration Tests (Supertest & Fastify/Express)       |
|    - 3-Way match tolerance logic, PO approval tier routing   |
+--------------------------------------------------------------+
| 1. Unit & Domain Logic Tests (Vitest)                        |
|    - Landed cost calculation, Decimal arithmetic, GST splits |
+--------------------------------------------------------------+
```

---

### 2. Core Test Scenarios

#### 2.1 Domain & Calculation Unit Tests
- **Decimal Calculation Precision:**
  - Verify that multi-item PO line subtotals, GST calculations, and fractional quantities (e.g. `24.5500` SQFT) do not exhibit floating-point drift.
  - Verify Landed Cost formula in Comparative Statements: `Rate + Freight + Unloading + (Rate * GST%)`.
- **Three-Way Matching Tolerance Engine:**
  - `Exact Match`: 100% quantity and unit rate match -> Status `PERFECT_MATCH`.
  - `Under-Billing`: Invoiced quantity < Received quantity -> Accepted.
  - `Over-Billing`: Invoiced quantity > Received quantity -> Rejected / Flagged as `VARIANCE_DETECTED`.
  - `Rate Variance`: Invoiced unit rate != PO unit rate -> Flagged as `VARIANCE_DETECTED`.

#### 2.2 Approval Matrix Integration Tests
- **Tier Routing Enforcement:**
  - PO of ₹40,000 only requires Tier 1 approval (`purchase_orders.approve_tier1`).
  - PO of ₹2,50,000 requires Tier 1 followed by Tier 2 approval (`purchase_orders.approve_tier2`).
  - PO of ₹12,00,000 requires Tier 1, Tier 2, and Tier 3 approval (`purchase_orders.approve_tier3`).
  - Verify that a Tier 1 approver attempting to approve a ₹6,00,000 order alone cannot advance the PO to `APPROVED`.
  - Verify that a user cannot approve their own self-created PO if separation-of-duties rule is active.

#### 2.3 RBAC & Tenant Isolation Tests
- **Multi-Tenant Boundary:**
  - User from Organisation A cannot view, query, or edit vendors, PRs, POs, or invoices belonging to Organisation B.
- **Sensitive Bank Detail Masking:**
  - User with standard `vendors.view` receives masked bank account (`••••4821`).
  - User with `vendors.manage_sensitive` can access full unmasked account information, and this retrieval is logged in `AuditLog`.

#### 2.4 Browser-Based Manual QA Matrix
- **Workflow Journey 1: Standard Material Procurement**
  - Site Engineer creates PR for 100 bags of cement against Project PRJ-001.
  - PM approves PR.
  - Procurement Manager creates RFQ, enters quotes from 2 vendors, generates Comparative Statement, and selects L1.
  - PO is drafted, approved, and dispatched.
  - Site Engineer logs GRN upon truck arrival, accepts 95 bags, flags 5 damaged bags with a photo.
  - Accounts logs invoice for 95 bags, 3-way match passes automatically, payment voucher recorded.
- **Workflow Journey 2: Custom Millwork Fabrication (Phase 4 Cross-Link)**
  - Procurement drafts PO for bespoke reception counter.
  - PO links directly to Phase 4 `DesignVersion` drawing.
  - Verify that the vendor PO PDF correctly embeds technical drawing references.
