# Phase 7 Independent Code Review Report

**Branch:** `feature/workforce-phase-7`  
**Scope:** Workforce, Site Attendance & Leave Management (Sprints 7.1–7.4)  
**Verdict:** **READY FOR PULL REQUEST** (all critical/high-severity findings fixed and re-verified).

---

## 1. Findings & Fixes

| # | Severity | Area | Finding | Resolution |
|---|----------|------|---------|------------|
| 1 | **High** | Leave Management (`leaves.routes.ts`) | `POST /api/v1/attendance/leaves/:id/reject` endpoint was missing, leaving only `approve` and `cancel`. | **Fixed:** Implemented `POST /leaves/:id/reject` with `requirePermission('attendance.leave.approve')`, `SUBMITTED` status check, self-rejection block, `rejectionReason`, and `recordAuditEvent`. |
| 2 | **High** | Leave Concurrency & Balance (`leaves.routes.ts`) | `approve` read `leave.status` outside `$transaction` and did not check for negative `remainingDays` on paid leave types, allowing potential double-deduction under concurrent approvals or balance overdraw. | **Fixed:** Moved status claim inside `prisma.$transaction` using atomic `tx.leaveRequest.updateMany({ where: { id, organisationId, status: 'SUBMITTED' } })` and added `if (leave.leaveType.isPaid && newRemaining.lt(0))` guard. |
| 3 | **Info** | E2E Test Permission Setup (`workforce.e2e.test.ts`) | Earlier E2E test failures on `POST /leaves/:id/approve` were caused by `attendance.leave.approve` having `superAdminDefault: false` in `permissions-catalog.ts`. The test now grants `attendance.leave.approve` to non-worker roles in the isolated test org (`orgId`) only; production role templates were not altered. | **Verified:** Production `permissions-catalog.ts` remains intact. |

---

## 2. Security, Correctness & Integration Audit

1. **RBAC & Tenant Isolation**:
   - All routes in `workforce.routes.ts`, `attendance.routes.ts`, and `leaves.routes.ts` enforce `requireAuth`, `requirePermission(...)`, and `organisationId` scoping.
   - `WORKER_CONTRACTOR` is restricted to `attendance.check_in`, `attendance.check_out`, `attendance.view_own`, and `attendance.leave.apply`, with no access to payroll, finance, or project cost data.
   - Self-approval and self-rejection of leave requests are blocked (`ForbiddenError`).
   - Attendance corrections require `attendance.manage`.
2. **Attendance & Selfie Security**:
   - Check-in enforces active `SiteWorkforceAssignment` (unless `attendance.manage`), blocks duplicate open punches, supports multiple shifts per day (`shiftSequence`), overnight shifts, and server-generated UTC timestamps.
   - Corrections preserve `originalCheckInTime` / `originalCheckOutTime` in `AttendanceCorrection` with `correctedByUserId`, `reason`, and `AuditLog` (`attendance.corrected`).
3. **Database & Integration**:
   - All 9 Phase 7 models and `uq_active_site_assignment` partial unique index (`WHERE "is_active" = true`) are in place.
   - Attendance does not create contractor payment obligations; Phase 6 `ContractorWorkCertificate` remains the source for contractor payments.

---

## 3. Verification Results (Post-Fix)

- **Prisma Schema Validation** (`npx prisma validate --schema=apps/api/prisma/schema.prisma`): **Passed**.
- **API Typecheck** (`npm --workspace=@aiw/api run typecheck`): **Passed** (0 errors).
- **Web Typecheck** (`npm --workspace=@aiw/web run typecheck`): **Passed** (0 errors).
- **Full Monorepo Production Build** (`npm run build`): **Passed** (exit code 0 across all workspaces).
- **Phase 7 E2E Tests** (`npx --prefix apps/api vitest run src/tests/workforce.e2e.test.ts --testTimeout=20000`): **4/4 passed** (exit code 0).
- **Browser QA** (`http://localhost:5173`): Verified `/attendance`, `/attendance/team`, `/attendance/leaves`, and `/workforce` with `200 OK` API responses and 0 console/network errors.

---

## 4. Conclusion

Phase 7 on `feature/workforce-phase-7` is **ready for a pull request**.
