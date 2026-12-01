# AIW OS — Phase 7: Workforce, Site Attendance & Leave Management
## Document 06: Frontend Structure (`apps/web/src/modules/workforce/`)

### 1. Pages & Routes
- `/attendance` — **My Attendance & Check-In** (`MyAttendancePage.tsx`): Live camera selfie capture / upload, GPS capture, Check-In / Check-Out button, personal log.
- `/attendance/team` — **Site & Team Attendance** (`TeamAttendancePage.tsx`): Daily site headcount, filter by Project & Date, manual correction modal (`attendance.manage`).
- `/attendance/summary` — **Monthly Attendance Summary** (`MonthlyAttendanceSummaryPage.tsx`): Monthly rollup per employee/project.
- `/attendance/leaves` — **Leave Management** (`LeavesPage.tsx`): Apply for leave, view balances, approve/reject team leaves.
- `/workforce` — **Workforce & Site Assignments** (`WorkforceDirectoryPage.tsx`): Employee & contractor worker profiles, site assignment management.
