# AIW OS — Phase 7: Workforce, Site Attendance & Leave Management
## Document 09: Implementation Plan (4 Sprints)

- **Sprint 7.1 — Schema, RBAC & Workforce Profiles:** Add 6 Prisma models, run `prisma migrate dev`, sync new `attendance.leave.*` permissions, implement `/api/v1/workforce/*` and `WorkforceDirectoryPage.tsx`.
- **Sprint 7.2 — Selfie & GPS Site Attendance:** Implement `/api/v1/attendance/check-in`, `check-out`, `my`, `team`, `correct`, `MyAttendancePage.tsx`, and `TeamAttendancePage.tsx`.
- **Sprint 7.3 — Monthly Summaries & Leave Management:** Implement `/api/v1/attendance/summary/monthly`, `/leaves/*`, `MonthlyAttendanceSummaryPage.tsx`, and `LeavesPage.tsx`.
- **Sprint 7.4 — E2E Security Testing, Browser QA & Final Verification:** Run Vitest E2E + RBAC tests, full monorepo build, Browser QA, and produce `PHASE7_COMPLETION_REPORT.md`.
