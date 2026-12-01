# AIW OS — Phase 7: Workforce, Site Attendance & Leave Management
## Document 07: UI/UX Guidelines

1. **Mobile-First Check-In:** `/attendance` must be responsive for site engineers and workers on mobile browsers (large Check-In/Check-Out CTA, clear GPS status indicator, selfie preview).
2. **Permission-Driven Navigation:** `WORKER_CONTRACTOR` only sees `My Attendance` and `Leave Requests` in `AppShell.tsx`.
3. **Standard States:** Every page implements loading spinners, empty states, inline validation, error banners, and confirmation dialogs for attendance corrections and leave approvals.
