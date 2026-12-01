# AIW OS — Phase 7: Workforce, Site Attendance & Leave Management
## Document 08: Testing Strategy

1. **Unit Tests (Vitest):** `workHours` calculation with `Prisma.Decimal`, half-day vs. full-day status thresholds, duplicate punch prevention.
2. **API Integration & Security Tests (Supertest + Vitest):**
   - Check-in -> Check-out flow with selfie & GPS metadata.
   - Duplicate same-day check-in rejection (`400`).
   - Attendance correction (`attendance.manage`) + `AuditLog` verification.
   - `WORKER_CONTRACTOR` blocked (`403`) from `attendance.view_team`, `workforce.view`, and `finance.*`.
   - Leave application -> self-approval block (`403`) -> supervisor approval (`200`).
   - Cross-tenant organisation isolation (`404`).
3. **Browser-Based Manual QA:** Live walkthrough of `/attendance`, `/attendance/team`, `/attendance/leaves`, `/workforce` with 0 console/network errors.
4. **Regression:** Re-run Phase 0–6 suites and full `npm run build`.
