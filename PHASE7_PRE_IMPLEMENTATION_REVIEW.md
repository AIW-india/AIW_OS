# AIW OS — Phase 7: Pre-Implementation Review (Final)

**Date:** 2026-12-01  
**Branch:** `main` (Planning Only — No code, schema, or migrations modified)  
**Status:** All 7 Architectural & Database Design Issues Resolved — Ready for Implementation Authorisation

## Resolved Issues
1. **Contractor & Worker Identity:** Clarified `Vendor` (Contractor Company) -> many `WorkforceProfile` (`CONTRACTOR_WORKER`) -> 1:1 `User` (individual login), zero duplication.
2. **Site Assignment Constraints:** Replaced `[organisationId, projectId, userId, isActive]` unique constraint with a PostgreSQL **Partial Unique Index** (`WHERE "is_active" = true`), enabling unlimited historical assignments.
3. **Shift-Aware Attendance:** Replaced `[organisationId, userId, attendanceDate]` with `[organisationId, userId, attendanceDate, shiftCode, shiftSequence]`, supporting multiple shifts/day, overnight shifts, project-assignment gating, and GPS accuracy/geofence flagging.
4. **Attendance Correction History:** Added immutable `AttendanceCorrection` model preserving original vs. corrected values, reason, actor, and approval status.
5. **Selfie & GPS Security:** Private storage, MIME/size validation, authenticated proxy endpoint, no biometric/facial recognition, GPS flagging only, configurable `selfieRetentionDays` (TBD).
6. **Leave Management:** Added `LeaveBalance`, `HolidayCalendar`, `isHalfDay`/`halfDaySession`, overlap detection, and approved-leave cancellation balance restoration.
7. **RBAC Review:** Verified `WORKER_CONTRACTOR` isolation, `SITE_ENGINEER` site-scoped team view, and `attendance.manage` correction gating.
