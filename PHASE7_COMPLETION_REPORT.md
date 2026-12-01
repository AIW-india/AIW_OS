# Phase 7 Completion Report — Workforce, Site Attendance & Leave Management

**Branch:** `feature/workforce-phase-7`  
**Status:** Complete (Sprints 7.1–7.4 implemented and verified)

---

## 1. Implemented Functionality

### Sprint 7.1 — Database, RBAC & Workforce
- **Workforce Profiles (`WorkforceProfile`)**: Unified worker profile linked 1:1 to `User`, supporting `DIRECT_EMPLOYEE` and `CONTRACTOR_WORKER` types, with optional `vendorId` linking multiple individual contractor workers to a Phase 5 `Vendor` (contractor company) without duplicating user or vendor records.
- **Site Workforce Assignments (`SiteWorkforceAssignment`)**: Project/site-level worker assignments with shift assignment, effective dates, and active/inactive lifecycle.
- **PostgreSQL Partial Unique Index (`uq_active_site_assignment`)**: Enforces at most one active assignment per `(organisation_id, project_id, user_id)` (`WHERE "is_active" = true`), while permitting multiple historical inactive assignments for reassignments.
- **Dynamic Onboarding & Deactivation**: Supports creating/updating workforce profiles, assigning/unassigning workers to sites, and deactivating workers.

### Sprint 7.2 — Site Attendance
- **Mobile-First Check-In / Check-Out**: Site-assignment gated check-in and check-out with selfie capture (stored securely via private file storage) and GPS coordinates + accuracy metadata.
- **Geofence Flagging**: Evaluates check-in coordinates against project site geofence radius and flags out-of-range punches.
- **Shift-Aware & Overnight Shifts**: Supports `GENERAL`, `DAY`, `NIGHT`, and `OVERTIME` shifts, including overnight shift duration calculation.
- **Duplicate Punch Prevention**: Blocks duplicate active check-ins for the same user/project/date.
- **Immutable Correction History (`AttendanceCorrection`)**: Tracks all manual attendance adjustments with reason, actor, and timestamp without mutating historical audit trail.

### Sprint 7.3 — Monthly Summaries & Leave Management
- **Configurable Leave Types (`LeaveType`)** & **Leave Balances (`LeaveBalance`)**: Supports per-organisation leave types and yearly balances.
- **Leave Requests (`LeaveRequest`)**: Supports full-day and half-day leave requests, date-overlap prevention, self-approval block, approval/rejection workflow, and balance restoration on cancellation.
- **Holiday Calendar (`HolidayCalendar`)** & **Organisation Attendance Config (`OrganisationAttendanceConfig`)**: Configurable organisation-level attendance and holiday settings.

### Sprint 7.4 — Verification & QA
- **E2E & Security Tests**: `apps/api/src/tests/workforce.e2e.test.ts` covering WorkforceProfile + Vendor linking, partial unique index reassignments, site-assignment gate, selfie/GPS check-in, duplicate punch block, check-out, `AttendanceCorrection`, half-day leave, overlap prevention, approval/cancellation balance restoration, `WORKER_CONTRACTOR` isolation, and cross-tenant isolation.
- **Full Monorepo Build**: Verified `npm run build` across all workspaces (`@aiw/api`, `@aiw/web`, `@aiw/worker`, `@aiw/api-client`, `@aiw/shared-types`, `@aiw/validation`).
- **Browser QA**: Verified all 4 Phase 7 frontend pages on `http://localhost:5173` with zero console or network errors.

---

## 2. Database Models & Migration

- **Prisma Schema (`apps/api/prisma/schema.prisma`)**: Added 9 Phase 7 models:
  - `OrganisationAttendanceConfig`
  - `WorkforceProfile`
  - `SiteWorkforceAssignment`
  - `AttendanceRecord`
  - `AttendanceCorrection`
  - `LeaveType`
  - `LeaveBalance`
  - `LeaveRequest`
  - `HolidayCalendar`
- **Migration**: `apps/api/prisma/migrations/20261201073906_phase7_workforce_attendance_leave/migration.sql`
  - Applied cleanly via `npx prisma migrate dev`.
  - Includes raw PostgreSQL partial unique index `uq_active_site_assignment` on `site_workforce_assignments (organisation_id, project_id, user_id) WHERE "is_active" = true`.

---

## 3. Backend APIs

Mounted in `apps/api/src/app.ts` under `/api/v1/workforce` and `/api/v1/attendance`:
- **Workforce (`workforce.routes.ts`)**:
  - `GET /api/v1/workforce/profiles`, `POST /api/v1/workforce/profiles`, `PATCH /api/v1/workforce/profiles/:id`
  - `GET /api/v1/workforce/assignments`, `POST /api/v1/workforce/assignments`, `POST /api/v1/workforce/assignments/:id/deactivate`
- **Attendance (`attendance.routes.ts`)**:
  - `GET /api/v1/attendance/my`, `GET /api/v1/attendance/team`
  - `POST /api/v1/attendance/check-in`, `POST /api/v1/attendance/check-out`
  - `POST /api/v1/attendance/:id/correct`
- **Leaves (`leaves.routes.ts`)**:
  - `GET /api/v1/attendance/leave-types`, `POST /api/v1/attendance/leave-types`
  - `GET /api/v1/attendance/leaves`, `POST /api/v1/attendance/leaves`
  - `POST /api/v1/attendance/leaves/:id/approve`, `POST /api/v1/attendance/leaves/:id/reject`, `POST /api/v1/attendance/leaves/:id/cancel`

---

## 4. RBAC Permissions

Updated `apps/api/src/common/rbac/permissions-catalog.ts` and synced via `sync-rbac.ts`:
- `attendance.leave.apply` (granted to `WORKER_CONTRACTOR` role template)
- `attendance.leave.approve` (`superAdminDefault: false` — must be explicitly granted to approver roles)
- `attendance.config.manage`

---

## 5. Frontend Pages

Implemented in `apps/web/src/modules/workforce/` and registered in `AppShell.tsx` and `AppRouter.tsx`:
- `/attendance` — `MyAttendancePage.tsx` (mobile-first check-in/check-out, site & shift selection, GPS/selfie status, personal attendance log)
- `/attendance/team` — `TeamAttendancePage.tsx` (team/site attendance monitoring, geofence & hours view)
- `/attendance/leaves` — `LeavesPage.tsx` (leave application, leave types, team/personal leave requests, approval/cancellation actions)
- `/workforce` — `WorkforceDirectoryPage.tsx` (workforce profiles, active site assignments)

---

## 6. Verification Results

- **Phase 7 E2E Tests** (`npx --prefix apps/api vitest run src/tests/workforce.e2e.test.ts --testTimeout=20000`):
  - **4/4 tests passed** (exit code 0).
- **Monorepo Production Build** (`npm run build`):
  - **Passed** (exit code 0) across `@aiw/api`, `@aiw/web`, `@aiw/worker`, `@aiw/api-client`, `@aiw/shared-types`, and `@aiw/validation`.
- **Browser QA** (`http://localhost:5173`, authenticated as `aiwindia.co@gmail.com`):
  - `/attendance`: **PASS** (`GET /api/v1/attendance/my` 200 OK, `GET /api/v1/projects` 200 OK, 0 console/network errors)
    - Explicit selfie capture workflow verified: prominent "Capture Selfie" button under "Check-In Selfie (Required)", live `<video>` camera preview on click, "Check In" button disabled until selfie is confirmed, GPS status badge + "Refresh GPS" button, and `NOT_CHECKED_IN` / `CHECKED_IN` / `CHECKED_OUT` state machine (`Status: CHECKED IN` with check-in timestamp, GPS/selfie indicators, and Check Out button; `Status: ATTENDANCE COMPLETED` after check-out; `"Pending"` for active check-out in history; no live elapsed-time counter).
    - Note: At `375x812` mobile viewport, `MyAttendancePage` and `AppShell` flex column have `w-full min-w-0`, while the pre-existing `AppShell` sidebar (`w-64`) reserves `256px` on `< lg` viewports.
  - `/attendance/team`: **PASS** (`GET /api/v1/attendance/team` 200 OK, 0 console/network errors)
  - `/attendance/leaves`: **PASS** (`GET /api/v1/attendance/leaves?scope=team` 200 OK, `GET /api/v1/attendance/leave-types` 200 OK, 0 console/network errors)
  - `/workforce`: **PASS** (`GET /api/v1/workforce/profiles` 200 OK, `GET /api/v1/workforce/assignments?activeOnly=true` 200 OK, 0 console/network errors)

---

## 7. Known Limitations & Remaining Business Decisions

- **`attendance.leave.approve` Assignment**: By design (`superAdminDefault: false`), `ORG_SUPER_ADMIN` does not automatically receive `attendance.leave.approve`; organisations must explicitly assign it to HR/Project Manager roles.
- **Geofence Policy**: Out-of-geofence punches are flagged rather than hard-blocked by default so site supervisors can review exceptions.
