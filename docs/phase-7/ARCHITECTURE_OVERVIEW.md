# AIW OS — Phase 7: Workforce, Site Attendance & Leave Management
## Document 01: Architecture Overview (Revised)

### 1. Executive Summary & Scope
Phase 7 implements **Workforce, Site Attendance & Leave Management** within the AIW OS modular monolith (`React + Vite + TypeScript`, `Node.js + Express + TypeScript`, `PostgreSQL + Prisma`, `Better Auth`).

### 2. Identity Model: Employees, Contractor Companies & Contractor Workers
- **Contractor Company:** Existing Phase 5 `Vendor` (`category = 'SUBCONTRACTOR'` or `'SERVICES'`).
- **Individual Worker / Employee:** Existing Phase 0 `User` (unique login identity).
- **Workforce Extension:** `WorkforceProfile` (1:1 with `User`) stores `workerType` (`EMPLOYEE | CONTRACTOR_WORKER`) and `vendorId?` (many `WorkforceProfile` records can link to one `Vendor`, without duplicating `User` or `Vendor`).

### 3. Critical Architectural Boundaries
1. **Attendance vs. Contractor Payments:** Attendance never automatically triggers or calculates contractor payments — contractor payments remain strictly governed by Phase 6 `ContractorWorkCertificate`.
2. **Selfie & GPS Security:**
   - Selfies are stored in private storage, validated by MIME (`image/jpeg`, `image/png`, `image/webp`) and max size (5 MB), and served only through authenticated, permission-checked endpoints.
   - **No facial recognition or biometric matching** in Phase 7.
   - GPS readings (`latitude`, `longitude`, `accuracyMeters`) flag `OUTSIDE_GEOFENCE` for supervisor review rather than auto-rejecting attendance.
   - Selfie retention (`selfieRetentionDays`) is configurable and marked **TBD**.
3. **Restricted Worker Access:** `WORKER_CONTRACTOR` can only access their own attendance and leave functionality; `payroll.*` and `finance.*` remain strictly inaccessible.
