# AIW OS — Phase 7: Workforce, Site Attendance & Leave Management
## Document 02: Business Workflows (Revised)

### 1. Worker Onboarding, Deactivation & Reassignment
- **Onboarding:** Create/select `User`, attach `WorkforceProfile` (`EMPLOYEE` or `CONTRACTOR_WORKER` + `vendorId`), and assign to a `Project` via `SiteWorkforceAssignment`.
- **Reassignment:** End active `SiteWorkforceAssignment` (`isActive = false`, `assignedTo = now()`) and create a new active assignment on the target `Project`. Historical assignments are preserved.
- **Deactivation:** Setting `WorkforceProfile.status = 'INACTIVE'` ends active site assignments and blocks new check-ins while preserving all historical attendance and leave records.

### 2. Shift-Aware Selfie & GPS Check-In / Check-Out
- **Project Assignment Gate:** Workers can only check in to a `Project` where they have an active `SiteWorkforceAssignment` (unless an authorised supervisor with `attendance.manage` records an exception).
- **Multiple Shifts & Overnight Shifts:** Supports multiple shifts per day (`shiftCode`, `shiftSequence`) and overnight shifts where `checkOutTime` crosses midnight onto the next calendar day.
- **Duplicate Punch Prevention:** Rejects check-in if an open `AttendanceRecord` (`checkOutTime IS NULL`) already exists for that user.
- **Work Hours:** Computed server-side using `Prisma.Decimal`: `(checkOutTime - checkInTime)` in hours.

### 3. Attendance Correction History
- Direct silent overwrites of `AttendanceRecord` are prohibited.
- Any correction creates an immutable `AttendanceCorrection` record preserving `originalCheckInTime`, `originalCheckOutTime`, `correctedCheckInTime`, `correctedCheckOutTime`, `reason`, `correctedByUserId`, and `approvalStatus`.

### 4. Leave Management
- Tracks `LeaveBalance` per user, `LeaveType`, and year (`allocatedDays`, `usedDays`, `carriedForwardDays`, `remainingDays`).
- Supports `isHalfDay` (`FIRST_HALF | SECOND_HALF`), `HolidayCalendar` exclusions, overlapping request rejection, and approved-leave cancellation (which restores `LeaveBalance` inside a transaction).
