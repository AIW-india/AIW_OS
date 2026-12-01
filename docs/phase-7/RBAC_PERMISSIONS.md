# AIW OS — Phase 7: Workforce, Site Attendance & Leave Management
## Document 05: RBAC Permissions

### 1. Existing Permissions Reused (Already in `permissions-catalog.ts`)
- `attendance.check_in`, `attendance.check_out`, `attendance.view_own`, `attendance.view_team`, `attendance.manage`
- `workforce.view`, `workforce.create`, `workforce.update`

### 2. New Phase 7 Permissions
- `attendance.leave.apply` (`superAdminDefault: true`, assigned to all employee roles)
- `attendance.leave.approve` (`superAdminDefault: false`, assigned to `PROJECT_MANAGER`, `HR_OFFICE_ADMIN`)
- `attendance.config.manage` (`superAdminDefault: true`)

### 3. Role Restrictions
- `WORKER_CONTRACTOR`: Strictly limited to `attendance.check_in`, `attendance.check_out`, `attendance.view_own`, `attendance.leave.apply`. Zero access to `workforce.view`, `attendance.view_team`, `finance.*`, or `projects.costs.view`.
- Self-approval of `LeaveRequest` is blocked (`403 Forbidden`).
