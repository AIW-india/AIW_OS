# AIW OS — Phase 7: Workforce, Site Attendance & Leave Management
## Document 04: API Specification (`/api/v1/workforce/*` & `/api/v1/attendance/*`)

### 1. Workforce & Site Assignments
- `GET /api/v1/workforce/profiles` (`workforce.view`) — List workforce & contractor profiles.
- `PUT /api/v1/workforce/profiles/:userId` (`workforce.update`) — Create/update workforce profile.
- `GET /api/v1/workforce/assignments` (`workforce.view`) — List site assignments (filter by `projectId`, `userId`).
- `POST /api/v1/workforce/assignments` (`workforce.update`) — Assign worker to project site.
- `PATCH /api/v1/workforce/assignments/:id/end` (`workforce.update`) — End site assignment.

### 2. Site Attendance
- `POST /api/v1/attendance/check-in` (`attendance.check_in`) — Selfie + GPS check-in.
- `POST /api/v1/attendance/check-out` (`attendance.check_out`) — Selfie + GPS check-out.
- `GET /api/v1/attendance/my` (`attendance.view_own`) — Personal attendance history.
- `GET /api/v1/attendance/team` (`attendance.view_team`) — Site/team attendance logs (filter by `projectId`, `date`).
- `PATCH /api/v1/attendance/:id/correct` (`attendance.manage`) — Manual attendance correction with mandatory reason + audit log.
- `GET /api/v1/attendance/summary/monthly` (`attendance.view_team`) — Monthly attendance summary per employee/project.

### 3. Leave Management
- `GET /api/v1/attendance/leave-types` (`attendance.view_own`) — List organisation leave types.
- `GET /api/v1/attendance/leaves` (`attendance.view_own` / `attendance.view_team`) — List own or team leave requests.
- `POST /api/v1/attendance/leaves` (`attendance.leave.apply`) — Submit leave request.
- `POST /api/v1/attendance/leaves/:id/approve` (`attendance.leave.approve`) — Approve leave (blocks self-approval).
- `POST /api/v1/attendance/leaves/:id/reject` (`attendance.leave.approve`) — Reject leave with reason.
