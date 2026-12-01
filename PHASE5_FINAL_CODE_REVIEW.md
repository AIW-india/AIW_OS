# AIW OS — Phase 5: Final Comprehensive Code Review

**Branch:** `feature/procurement-phase-5`  
**Date:** 2026-12-01  
**Reviewer:** Principal Software Architect / Senior Full-Stack Reviewer  
**Status:** All Critical and High findings resolved and verified.

---

## 1. Executive Summary
A comprehensive code review was conducted across all Phase 5 backend modules (`apps/api/src/modules/procurement/`), Prisma schema/migration (`20261130154925_phase5_procurement_vendor_management`), RBAC catalog (`permissions-catalog.ts`), and frontend modules (`apps/web/src/modules/procurement/`).

- **Critical Findings:** 1 found -> **1 Fixed**
- **High Findings:** 2 found -> **2 Fixed**
- **Medium Findings:** 2 found -> Documented
- **Low Findings:** 2 found -> Documented

---

## 2. Findings & Resolutions

### Critical
1. **[FIXED] Unhandled Promise Rejections in Express 4 Async Route Handlers**
   - **Location:** `vendors.routes.ts`, `requisitions.routes.ts`, `rfq.routes.ts`, `purchase-orders.routes.ts`, `grn.routes.ts`, `invoices-and-payments.routes.ts`
   - **Risk:** Express 4 does not catch rejected promises from `async (req, res)` handlers without `next(err)`. Any thrown `NotFoundError`, `BadRequestError`, `ForbiddenError`, or Prisma error caused an unhandled rejection and hung HTTP requests.
   - **Resolution:** Added `asyncHandler` wrapper in `procurement.service.ts` and wrapped all 40 procurement route handlers. Verified via E2E cross-tenant `404` and separation-of-duties `403` tests.

### High
2. **[FIXED] Missing Separation of Duties on Purchase Order Self-Approval**
   - **Location:** `apps/api/src/modules/procurement/purchase-orders.routes.ts` (`POST /:id/approve`)
   - **Risk:** A user who created a Purchase Order could also approve it if they held `purchase_orders.approve_tier1/2/3`.
   - **Resolution:** Added explicit check `if (po.createdByUserId === userId) throw new ForbiddenError(...)`. Verified in `procurement.e2e.test.ts` (creator receives `403`, separate approver succeeds with `200`).
3. **[FIXED] Missing Explicit Duplicate Invoice Check & Tenant/Vendor Scope on Invoice-Linked Payments**
   - **Location:** `apps/api/src/modules/procurement/invoices-and-payments.routes.ts` (`POST /invoices` and `POST /payments`)
   - **Risk:** `POST /payments` used `tx.vendorInvoice.findUnique({ where: { id: invoiceId } })` without checking `organisationId` and `vendorId`. `POST /invoices` relied solely on DB unique constraint `P2002`.
   - **Resolution:** Added explicit duplicate invoice check returning `400 BadRequestError` and scoped `POST /payments` invoice lookup to `{ id: invoiceId, organisationId, vendorId }`.

### Medium
4. **RFQ `totalAmount` Summation Basis**
   - **Location:** `apps/api/src/modules/procurement/rfq.routes.ts` (`POST /:id/vendors/:vendorId/quotes`)
   - **Observation:** `RfqVendor.totalAmount` currently sums unit-level `lineTotal` (`unitRate + tax + freight`) rather than multiplying by `rfqItem.quantity`. Landed-cost L1 comparison per unit is unaffected and accurate.
5. **Sequential Numbering Under High Concurrency**
   - **Location:** `apps/api/src/modules/procurement/procurement.service.ts` (`generateProcurementNumber`)
   - **Observation:** Uses `count() + 1` which is safe for normal ERP usage and protected by `@@unique` constraints, though high-concurrency bursts could collide without a dedicated sequence table.

### Low
6. **Frontend Bundle Chunk Size Warning**
   - **Location:** `apps/web` Vite build
   - **Observation:** Main JS bundle is `729.99 kB` (gzip `146.82 kB`). Route-based `React.lazy()` code-splitting can be added in a future optimization pass.
7. **Simulated Odoo Transport**
   - **Location:** `apps/api/src/modules/procurement/odoo-outbox.service.ts`
   - **Observation:** Outbox processor simulates Odoo ID assignment until live `ODOO_URL` credentials are configured; offline error handling (`retryCount` + `lastError`) is verified.

---

## 3. Architecture & Security Checklist
- **Organisation-level data isolation:** Verified across all queries and mutations (`organisationId = req.auth!.organisationId!`).
- **RBAC enforcement:** Every procurement endpoint enforces `requireAuth` + `requirePermission(...)`.
- **Vendor banking security:** Masked (`••••••••9012`) on `GET /vendors/:id`; unmasked only on `GET /vendors/:id/bank-details` with `vendors.manage_sensitive` + audit logging.
- **Decimal precision:** All monetary/quantity columns use `Decimal(18, 2)` / `Decimal(18, 4)`.
- **Project cost calculations:** Partitioned cleanly into `committedCost`, `receivedCost`, `invoicedCost`, and `paidCost` without double-counting.
- **No duplicate inventory ledger:** Verified; GRN updates PO receipt quantities and queues `GRN_STOCK_MOVE` outbox events for Odoo.

---

## 4. Verification Results (Post-Fix)
- **Full Monorepo Production Build (`npm run build`):** **Passed** (0 errors across `@aiw/api`, `@aiw/web`, `@aiw/worker`, `@aiw/api-client`, `@aiw/shared-types`, `@aiw/validation`).
- **Phase 5 Unit & Outbox Tests (`src/tests/procurement.test.ts`):** **7/7 passed**.
- **Phase 5 E2E Workflow & Security Tests (`src/tests/procurement.e2e.test.ts`):** **7/7 passed**.
