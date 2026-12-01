# AIW OS — Phase 7: Workforce, Site Attendance & Leave Management
## Document 03: Proposed Database Schema (Revised)

### 1. Reused Existing Models
- `Organisation`, `User`, `Department`, `Designation`, `Project`, `Vendor`, `AuditLog`.

### 2. Proposed Phase 7 Models (9 Models)
1. **`OrganisationAttendanceConfig`**: `organisationId` (unique), `workHoursPerDay` (`Decimal(4,2)`), `halfDayThresholdHours` (`Decimal(4,2)`), `requireSelfie` (Boolean), `requireGps` (Boolean), `geofenceRadiusMeters` (Int?), `selfieRetentionDays` (Int?, TBD).
2. **`WorkforceProfile`**: `organisationId`, `userId` (unique), `workerType` (`EMPLOYEE | CONTRACTOR_WORKER`), `vendorId?` (FK -> `Vendor`, many workers per vendor), `tradeSkill?`, `employeeCode?`, `emergencyContact?`, `status` (`ACTIVE | INACTIVE | SUSPENDED`).
3. **`SiteWorkforceAssignment`**: `organisationId`, `projectId`, `userId`, `assignedFrom`, `assignedTo?`, `shiftCode` (`DAY | NIGHT | GENERAL`), `isActive` (Boolean).
   - **Constraint Design:** Standard Prisma index `@@index([organisationId, projectId, userId, isActive])` + PostgreSQL **Partial Unique Index** in migration SQL:
     ```sql
     CREATE UNIQUE INDEX "uq_active_site_assignment"
     ON "site_workforce_assignments" ("organisation_id", "project_id", "user_id")
     WHERE "is_active" = true;
     ```
     Allows unlimited historical inactive assignments while preventing duplicate active assignments.
4. **`AttendanceRecord`**: `organisationId`, `userId`, `projectId`, `attendanceDate` (`@db.Date`), `shiftCode` (`DAY | NIGHT | GENERAL | OVERTIME`), `shiftSequence` (Int, default `1`), `checkInTime`, `checkOutTime?`, `checkInSelfieKey?`, `checkOutSelfieKey?`, `checkInLat?` (`Decimal(10,7)`), `checkInLng?` (`Decimal(10,7)`), `checkInAccuracyMeters?` (`Decimal(8,2)`), `geofenceStatus` (`VERIFIED | OUTSIDE_GEOFENCE | NO_GPS`), `workHours` (`Decimal(5,2)`), `status` (`PRESENT | HALF_DAY | ABSENT | ON_LEAVE`).
   - **Unique:** `@@unique([organisationId, userId, attendanceDate, shiftCode, shiftSequence])`.
5. **`AttendanceCorrection`**: `organisationId`, `attendanceRecordId`, `originalCheckInTime`, `originalCheckOutTime?`, `correctedCheckInTime`, `correctedCheckOutTime?`, `reason`, `correctedByUserId`, `approvalStatus` (`PENDING | APPROVED | REJECTED`), `approvedByUserId?`, `createdAt`.
6. **`LeaveType`**: `organisationId`, `name`, `code`, `annualQuotaDays` (`Decimal(5,2)`), `maxCarryForwardDays` (`Decimal(5,2)`), `isPaid` (Boolean), `isActive` (Boolean). Unique: `[organisationId, code]`.
7. **`LeaveBalance`**: `organisationId`, `userId`, `leaveTypeId`, `year` (Int), `allocatedDays` (`Decimal(5,2)`), `carriedForwardDays` (`Decimal(5,2)`), `usedDays` (`Decimal(5,2)`), `remainingDays` (`Decimal(5,2)`). Unique: `[organisationId, userId, leaveTypeId, year]`.
8. **`LeaveRequest`**: `organisationId`, `userId`, `leaveTypeId`, `startDate` (`@db.Date`), `endDate` (`@db.Date`), `totalDays` (`Decimal(5,2)`), `isHalfDay` (Boolean), `halfDaySession?` (`FIRST_HALF | SECOND_HALF`), `reason`, `status` (`SUBMITTED | APPROVED | REJECTED | CANCELLED`), `approvedByUserId?`, `cancelledAt?`.
9. **`HolidayCalendar`**: `organisationId`, `holidayDate` (`@db.Date`), `name`, `isOptional` (Boolean). Unique: `[organisationId, holidayDate]`.
