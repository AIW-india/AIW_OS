# Phase A2.2 — API, Storage Deletion Outbox & Worker Implementation Plan

**Document ID:** AIW-OS-A2-2-PLAN-001 | **Version:** 1.4 | **Date:** 2 December 2026
**References:** `docs/phase-a2/PHASE_A2_STORAGE_ARCHITECTURE.md` v1.4, `packages/storage/`, `apps/api/prisma/schema.prisma`, `apps/worker/`

### Change History

| Version | Date       | Summary                                                                                                                                                                                                                                                                                                                                                              |
| ------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.0     | 2 Dec 2026 | Initial Phase A2.2 discovery and implementation plan.                                                                                                                                                                                                                                                                                                                |
| 1.1     | 2 Dec 2026 | Enforced UUID-only object keys; changed `StorageDeletionOutbox.organisation` FK to `onDelete: Restrict`; added 6-step upload compensation flow; scoped 7 MB JSON parser to `/attendance/selfie`; added bounded-batch `SKIP LOCKED` selfie cleanup, upload-before-audit CSV reports, and concrete CI worker test suite (`@aiw/worker`).                               |
| 1.2     | 2 Dec 2026 | Added `PendingSelfieUpload` model & `OrganisationAttendanceConfig.pendingSelfieTtlMinutes`; defined `PENDING` -> `CONSUMED` / `EXPIRED` lifecycle; specified atomic check-in/check-out selfie association & ownership checks; added bounded `SKIP LOCKED` worker cleanup for expired unconsumed selfies via `StorageDeletionOutbox`.                                 |
| 1.3     | 2 Dec 2026 | Changed `PendingSelfieUpload.user` FK to `onDelete: Restrict` and documented safe user cleanup lifecycle; replaced cross-tenant/cross-user key lookup with strict scoped uniform `400` response (no enumeration); added partial unique index `uq_active_storage_deletion_object_key` (`ON CONFLICT DO NOTHING`) for outbox idempotency.                              |
| 1.4     | 2 Dec 2026 | Defined `CONSUMED`/`EXPIRED` `PendingSelfieUpload` pruning coordinated with `purgeExpiredAttendanceSelfies`; detailed full organisation & user hard-deletion workflows; specified `enqueueStorageDeletion` across all 4 paths; clarified exact `retryCount`, `lockedBy`/`leaseExpiresAt` reset, post-delete crash recovery, and atomic `FAILED` + `AuditLog` writes. |

---

## 1. Exact Prisma Model Proposal (`StorageDeletionOutbox`)

Following the existing repository convention (`ProcurementOutboxEvent` -> `@@map("procurement_outbox_events")` with explicit `@map("snake_case")` column mappings):

1. **Add relations on `Organisation`, `User`, and `AttendanceRecord` (`apps/api/prisma/schema.prisma`):**
   - On `Organisation`: `storageDeletionOutbox StorageDeletionOutbox[]` and `pendingSelfieUploads PendingSelfieUpload[]`
   - On `User`: `pendingSelfieUploads PendingSelfieUpload[]`
   - On `AttendanceRecord`: `pendingSelfieUploads PendingSelfieUpload[]`
   - On `OrganisationAttendanceConfig`: `pendingSelfieTtlMinutes Int @default(60) @map("pending_selfie_ttl_minutes")` (configurable pending TTL per organisation, defaulting to `60` minutes)
2. **Add models `StorageDeletionOutbox` & `PendingSelfieUpload`:**
   ```prisma
   model StorageDeletionOutbox {
     id             String    @id @default(uuid()) @db.Uuid
     organisationId String    @map("organisation_id") @db.Uuid
     objectKey      String    @map("object_key")
     status         String    @default("PENDING") // PENDING, PROCESSING, COMPLETED, FAILED
     lockedBy       String?   @map("locked_by")
     leaseExpiresAt DateTime? @map("lease_expires_at") @db.Timestamptz(6)
     retryCount     Int       @default(0) @map("retry_count")
     maxRetries     Int       @default(10) @map("max_retries")
     nextRetryAt    DateTime  @default(now()) @map("next_retry_at") @db.Timestamptz(6)
     lastError      String?   @map("last_error")
     createdAt      DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)
     completedAt    DateTime? @map("completed_at") @db.Timestamptz(6)

     organisation Organisation @relation(fields: [organisationId], references: [id], onDelete: Restrict)

     @@index([status, nextRetryAt, createdAt])
     @@index([status, leaseExpiresAt])
     @@index([organisationId, status])
     @@map("storage_deletion_outbox")
   }

   model PendingSelfieUpload {
     id                 String    @id @default(uuid()) @db.Uuid
     organisationId     String    @map("organisation_id") @db.Uuid
     userId             String    @map("user_id") @db.Uuid
     fileName           String    @unique @map("file_name")
     objectKey          String    @unique @map("object_key")
     status             String    @default("PENDING") // PENDING, CONSUMED, EXPIRED
     expiresAt          DateTime  @map("expires_at") @db.Timestamptz(6)
     consumedAt         DateTime? @map("consumed_at") @db.Timestamptz(6)
     attendanceRecordId String?   @map("attendance_record_id") @db.Uuid
     createdAt          DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)

     organisation     Organisation      @relation(fields: [organisationId], references: [id], onDelete: Restrict)
     user             User              @relation(fields: [userId], references: [id], onDelete: Restrict)
     attendanceRecord AttendanceRecord? @relation(fields: [attendanceRecordId], references: [id], onDelete: SetNull)

     @@index([status, expiresAt])
     @@index([organisationId, userId, status])
     @@index([attendanceRecordId])
     @@map("pending_selfie_uploads")
   }
   ```
3. **Partial Unique Index for Outbox Idempotency (Applied in Migration SQL):**
   ```sql
   CREATE UNIQUE INDEX "uq_active_storage_deletion_object_key"
   ON "storage_deletion_outbox" ("object_key")
   WHERE "status" IN ('PENDING', 'PROCESSING');
   ```
   Prevents concurrent or retried enqueue paths from creating duplicate active deletion jobs for the same `object_key`, while preserving completed/failed historical records.

### Organisation & User Deletion Lifecycle Policy

- **`onDelete: Restrict` (No Silent Cascade on Org or User):** Both `StorageDeletionOutbox.organisation` and `PendingSelfieUpload.organisation` / `PendingSelfieUpload.user` use `onDelete: Restrict`. Hard-deleting an `Organisation` or `User` in PostgreSQL is blocked while pending/tracking storage rows exist, preventing uncollected S3 blobs in `aiw-os-files`.
- **Standard Soft Deactivation Remains Default:** Normal user deactivation (`User.status = 'INACTIVE' | 'SUSPENDED'`) and organisation deactivation (`Organisation.status = 'INACTIVE' | 'SUSPENDED'`) are soft state changes and leave all historical `AttendanceRecord`, `AuditLog`, financial, `PendingSelfieUpload`, and `StorageDeletionOutbox` records intact.
- **`CONSUMED` `PendingSelfieUpload` Retention:** `CONSUMED` rows are retained alongside their `AttendanceRecord` until `purgeExpiredAttendanceSelfies` runs after `selfieRetentionDays`. Inside that same batch transaction—only after `checkInSelfieKey`/`checkOutSelfieKey` are cleared and their deletion jobs are safely queued via `enqueueStorageDeletion`—the linked `CONSUMED` `PendingSelfieUpload` rows (`attendanceRecordId IN (...)`) are pruned, while `AttendanceRecord` rows, timestamps, work hours, status, and compliance history remain preserved.
- **User Hard-Deletion Sequence:**
  1. Deactivate user (`status = 'INACTIVE'`) and revoke active sessions so no new uploads or punches occur.
  2. Inside a `prisma.$transaction`, transition all `PENDING` `PendingSelfieUpload` rows for `(organisationId, userId)` to `EXPIRED` and enqueue each `objectKey` via `enqueueStorageDeletion(...)`.
  3. For any remaining `CONSUMED` `PendingSelfieUpload` rows owned by `userId`: either wait until `purgeExpiredAttendanceSelfies` reaches retention maturity and prunes them, or (only if an authorised erasure request explicitly approves removing selfie media early) enqueue their `objectKey`s via `enqueueStorageDeletion`, clear `checkInSelfieKey`/`checkOutSelfieKey` on linked `AttendanceRecord`s (**preserving** all `AttendanceRecord` timestamps, work hours, status, and compliance metadata), and then delete those `PendingSelfieUpload` rows _only after_ their outbox jobs are queued. Delete any `EXPIRED` tracking rows once safely queued/drained, and only then remove the `User` row.
- **Organisation Hard-Deletion Sequence (Full Offboarding Lifecycle):**
  1. Soft-deactivate the organisation (`Organisation.status = 'SUSPENDED'`) to block all API logins, uploads, and attendance punches.
  2. Inside a transaction, transition all `PENDING` `PendingSelfieUpload` rows for `organisationId` to `EXPIRED` and call `enqueueStorageDeletion(...)` for every `objectKey`.
  3. Enqueue deletion via `enqueueStorageDeletion(...)` for all remaining tenant-owned storage keys across `CONSUMED` `PendingSelfieUpload`s (`attendance-selfies/<orgId>/*`), `DesignAttachment`s (`designs/<orgId>/*`), and generated `attendance-reports/<orgId>/*.csv` reports (`EXPIRED` uploads are idempotently deduplicated via `ON CONFLICT DO NOTHING`).
  4. Drain `StorageDeletionOutbox` for `organisationId`: run worker processing until `PENDING` and `PROCESSING` counts equal `0`. Inspect any `FAILED` jobs (requeue and fix credentials/transient outages, or record an explicit admin exception after confirming remote object absence), and handle/clear `COMPLETED` outbox rows and pruned `PendingSelfieUpload` tracking rows.
  5. Export/archive retained compliance records (`AuditLog`, Phase 5/6 invoices/payments/payroll/work certificates, and `AttendanceRecord` compliance logs) per statutory retention policy before removing/archiving dependent DB records and finally deleting the `Organisation` row (`onDelete: Restrict` enforces steps 2–4 were completed).

---

## 2. Migration Strategy

- Create an additive, non-destructive forward migration using `npx prisma migrate dev --create-only --name phase_a2_storage_deletion_outbox --schema=apps/api/prisma/schema.prisma`, append `CREATE UNIQUE INDEX "uq_active_storage_deletion_object_key" ON "storage_deletion_outbox" ("object_key") WHERE "status" IN ('PENDING', 'PROCESSING');` to `migration.sql` (following the Phase 7 `uq_active_site_assignment` migration pattern), and apply with `npx prisma migrate dev`.
- **Zero existing tables altered**, zero existing columns dropped or renamed, and zero production/Neon data reset.
- Verify the generated SQL creates `storage_deletion_outbox`, `pending_selfie_uploads`, `pending_selfie_ttl_minutes`, `ON DELETE RESTRICT` foreign keys, and all indexes + partial unique index cleanly.
- Keep `STORAGE_PROVIDER=local` as the default; do **not** run file migration (`A2.3`) or switch `STORAGE_PROVIDER=s3` in `A2.2`.

---

## 3. API Integration Plan (`@aiw/api`)

### A. Shared Storage Factory (`apps/api/src/common/storage/storage.service.ts`)

- Instantiate a singleton `ObjectStorageAdapter` from `createStorageAdapter(...)` using validated `env` (`STORAGE_PROVIDER`, `STORAGE_LOCAL_ROOT`, `STORAGE_BUCKET`, `STORAGE_REGION`, `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`).
- Provide a single shared idempotent enqueue helper (`enqueueStorageDeletion(tx, organisationId, objectKey)`) in `@aiw/api` (and mirrored/shared with `@aiw/worker` via `packages/storage` or shared DB utility) that validates `validateAppObjectKey(objectKey, organisationId)` and executes:
  ```sql
  INSERT INTO storage_deletion_outbox (id, organisation_id, object_key, status, next_retry_at)
  VALUES ($1::uuid, $2::uuid, $3, 'PENDING', NOW())
  ON CONFLICT (object_key) WHERE status IN ('PENDING', 'PROCESSING') DO NOTHING;
  ```
  Every deletion-enqueueing path—**design attachment deletion**, **upload DB-failure compensation (design & pending selfie)**, **pending selfie expiry (`purgeExpiredPendingSelfies`)**, and **historical selfie retention (`purgeExpiredAttendanceSelfies`)**—MUST call this exact helper so partial unique index `uq_active_storage_deletion_object_key` and `ON CONFLICT` handling stay 100% consistent.
- Add `@aiw/storage: "*"` to `apps/api/package.json` and `{ "path": "../../packages/storage" }` to `apps/api/tsconfig.json`.
- Update `.github/workflows/ci.yml` (`api-tests` job) to run `npm run build --workspace=@aiw/storage` alongside `@aiw/shared-types` and `@aiw/validation`.

### B. Unique Object Key Rules (`buildAppObjectKey`)

In `packages/storage/src/keys.ts`, omitting `explicitFileName` generates `${crypto.randomUUID()}${safeExt}`, ensuring repeated uploads of the same filename never overwrite each other:

- **Design Attachment Example:** Calling `buildAppObjectKey('designs', orgId, 'floorplan.pdf')` generates `designs/<orgId>/9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d.pdf`. Original `'floorplan.pdf'` is stored solely in `DesignAttachment.fileName`; `DesignAttachment.fileUrl` stores `/api/v1/designs/files/download/<orgId>/9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d.pdf`.
- **Attendance Selfie Example:** Calling `buildAppObjectKey('attendance-selfies', orgId, \`selfie.\${ext}\`)`generates`attendance-selfies/<orgId>/48c37bcb-7a53-41fa-b8c0-095c359a4d6e.jpg`. Only the bare UUID filename `48c37bcb-7a53-41fa-b8c0-095c359a4d6e.jpg`is returned as`selfieKey`and stored in`AttendanceRecord.checkInSelfieKey`/`checkOutSelfieKey`, preserving 100% compatibility with existing records.

### C. Design Management (`apps/api/src/modules/designs/`)

1. **`storage-adapter.ts`:** Refactor/replace `LocalStorageAdapter` with `@aiw/storage` (`storageService`) while preserving historical URL format `/api/v1/designs/files/download/<orgId>/<storedFileName>`.
2. **`POST /api/v1/designs/files/upload` (`design-files.routes.ts`) — Upload Compensation Flow:**
   1. Validate authentication, RBAC (`designs.upload`), `checkDesignAccess`, file presence/size (50 MB), and `version.internalReviewStatus !== 'APPROVED'`.
   2. Generate unique key `buildAppObjectKey('designs', orgId, req.file.originalname)` and upload via `storage.putObject(...)`.
   3. Execute `prisma.$transaction` to insert `DesignAttachment` + `DesignActivity`.
   4. **Compensating Deletion on DB Failure:** Because the failed `prisma.$transaction` is aborted/rolled back by PostgreSQL, it **cannot** be used to persist a cleanup record. In the `catch` block outside that failed transaction, attempt `await storage.deleteObject(key)`.
   5. **Fallback Outbox Persistence:** If compensating `storage.deleteObject(key)` fails, invoke `enqueueStorageDeletion(prisma, orgId, validateAppObjectKey(key, orgId))` in a **separate database call/transaction** outside the rolled-back upload transaction.
   6. **Operational Alert:** If persisting that fallback outbox job also throws (e.g., database outage), emit a structured error log (`level: 'error'`, `requestId`, `organisationId`, `objectKey`) before rethrowing the original error.
3. **`GET /api/v1/designs/files/download/:orgId/:filename`:**
   - Validate `req.params.orgId === req.auth.organisationId` and `validateAppObjectKey(\`designs/\${userOrgId}/\${path.basename(req.params.filename)}\`, userOrgId)`.
   - Look up `DesignAttachment` by `organisationId` + URL to verify `checkDesignAccess` and retrieve original `fileName` / `mimeType` when available.
   - Stream via `storage.getObjectStream(key)` (`Content-Disposition: attachment`, `Cache-Control: private, no-store`), translating `StorageObjectNotFoundError` to `404` and handling stream `'error'` before `stream.pipe(res)`.
4. **`DELETE /api/v1/designs/files/:id`:**
   - Inside the existing `prisma.$transaction`, delete `DesignAttachment`, create `DesignActivity`, and **atomically call `enqueueStorageDeletion(tx, orgId, validateAppObjectKey(\`designs/\${orgId}/\${path.basename(existing.fileUrl)}\`, orgId))`** when `existing.fileUrl`starts with`/api/v1/designs/files/download/`.

### D. Attendance Selfies (`apps/api/src/modules/workforce/attendance.routes.ts` & `app.ts`)

1. **Route-Specific JSON Body Limit (`apps/api/src/app.ts`):**
   - `app.ts` currently mounts Better Auth parsers first (lines 62–66), followed by global `app.use(express.json({ limit: '1mb' }))` (line 69), then `v1Router`.
   - **Chosen Strategy:** Mount a route-specific `app.use(\`/api/\${env.API_VERSION}/attendance/selfie\`, express.json({ limit: '7mb' }))` **before** line 69 (`express.json({ limit: '1mb' })`), accommodating a 5 MB image after ~33% base64 encoding overhead while keeping the global `1mb`limit unchanged. Express parses each request body **once** because`express.json` skips streams already marked parsed.
2. **`POST /api/v1/attendance/selfie` (Tracked Pending Upload):**
   - Enforce `requireAuth` and `requireOrganisation`.
   - Validate JPEG/PNG data URL & 5 MB binary cap; read configurable `pendingSelfieTtlMinutes` (from `OrganisationAttendanceConfig`, defaulting to `60` minutes).
   - Generate unique key `buildAppObjectKey('attendance-selfies', organisationId, \`selfie.\${ext}\`)` (`fileName = path.basename(key)`).
   - Upload binary via `storage.putObject(...)`, then insert `PendingSelfieUpload` (`organisationId`, `userId`, `fileName`, `objectKey`, `status: 'PENDING'`, `expiresAt: new Date(Date.now() + ttlMinutes * 60_000)`).
   - Apply the same 6-step upload compensation flow if `pendingSelfieUpload.create` fails (`storage.deleteObject(key)` -> fallback separate `enqueueStorageDeletion(prisma, organisationId, key)` call).
   - Return `{ data: { selfieKey: fileName, expiresAt }, meta: { requestId } }` (preserving `selfieKey` API compatibility).
3. **`POST /api/v1/attendance/check-in` & `POST /api/v1/attendance/check-out` (Atomic Selfie Consumption & Non-Enumerating Ownership Guard):**
   - Preserve site-assignment and open-punch validations before writing.
   - Wrap `AttendanceRecord` create/update, `PendingSelfieUpload` consumption, and audit metadata inside a single `prisma.$transaction`:
     - When `selfieKey` is provided, atomically claim the pending upload strictly scoped by both `organisationId` and `userId`:
       `tx.pendingSelfieUpload.updateMany({ where: { fileName: selfieKey, organisationId, userId, status: 'PENDING', expiresAt: { gt: now } }, data: { status: 'CONSUMED', consumedAt: now, attendanceRecordId: record.id } })`.
     - **Consistent Scoped Error (Zero Key Enumeration):** Never run an unrestricted lookup by `fileName` alone across users or organisations. If `claimed.count === 0`, immediately roll back the `prisma.$transaction` and return a uniform **`400 BadRequestError` (`'Selfie key is invalid, expired, or unavailable.'`)** — preventing both unauthorized key reuse and cross-user/cross-tenant existence leaks.
   - **Retry & Duplicate Upload Behaviour:**
     - If `/check-in` or `/check-out` fails validation or DB write, the transaction rolls back, keeping a valid upload `PENDING` until `expiresAt` so an immediate retry with the same `selfieKey` succeeds.
     - Repeated uploads or "Retake Selfie" actions generate distinct `PendingSelfieUpload` rows; check-in consumes only the submitted `selfieKey`, while earlier abandoned uploads expire naturally after `pendingSelfieTtlMinutes` and are queued for deletion by the worker.
4. **`GET /api/v1/attendance/:id/selfie/:type`:**
   - Enforce `requireAuth` and `requireOrganisation`, preserve owner / `attendance.view_team` check, validate `validateAppObjectKey(\`attendance-selfies/\${organisationId}/\${path.basename(key)}\`, organisationId)`, and stream via `storage.getObjectStream(fullKey)`.

---

## 4. Worker Integration Plan (`apps/worker/`)

1. **Package & Runtime Configuration (`apps/worker/`):**
   - Declare `@aiw/shared-types`, `@aiw/storage`, `@aiw/validation`, `@prisma/client` in `dependencies`; add `vitest`, `tsx`, `@types/node`, `dotenv` in `devDependencies`; add `"dev": "tsx watch src/index.ts"` and `"test": "vitest run"`.
   - Update `apps/worker/tsconfig.json` (`references` for `shared-types`, `storage`, `validation`; `exclude: ["src/__tests__"]`) and create `apps/worker/vitest.config.ts`.
   - Create `apps/worker/src/config.ts` loading `.env`, validating `EnvSchema`, and creating shared `PrismaClient` + `ObjectStorageAdapter`.
2. **Monthly Attendance Reports (`attendance-maintenance.ts`):**
   - **Identity & Rerun Policy:** Reports are **intentionally replaced per month** using deterministic key `attendance-reports/<orgId>/attendance-${monthLabel}.csv` (e.g., `attendance-2026-11.csv`), passed via `buildAppObjectKey('attendance-reports', org.id, undefined, \`attendance-\${monthLabel}.csv\`)`.
   - **Upload-Before-Audit Ordering:** Execute `await storage.putObject(...)` **first**; create `AuditLog` (`attendance.monthly_report_generated`) **only after `putObject` succeeds**, so an upload failure never writes an audit claim that the report was stored.
   - Fix recipient role query to `role: { code: { in: ['ORGANISATION_SUPER_ADMIN', 'ADMIN'] } }`.
3. **Bounded-Batch Selfie Retention & Pending-Upload Cleanup (`attendance-maintenance.ts`):**
   - **A. Expired Unconsumed Pending Uploads (`purgeExpiredPendingSelfies`):**
     - Runs periodically in bounded batches of 100 inside `prisma.$transaction`:
       ```sql
       WITH expired AS (
         SELECT id, organisation_id, object_key
         FROM pending_selfie_uploads
         WHERE status = 'PENDING'
           AND expires_at <= NOW()
         ORDER BY expires_at ASC
         LIMIT 100
         FOR UPDATE SKIP LOCKED
       )
       UPDATE pending_selfie_uploads p
       SET status = 'EXPIRED'
       FROM expired e
       WHERE p.id = e.id
       RETURNING p.id, p.organisation_id AS "organisationId", p.object_key AS "objectKey";
       ```
     - Inside that same transaction, call the shared `enqueueStorageDeletion(tx, row.organisationId, row.objectKey)` helper (`ON CONFLICT (object_key) WHERE status IN ('PENDING', 'PROCESSING') DO NOTHING`) for every transitioned `EXPIRED` upload.
     - **Zero Consumed Risk / Crash & Concurrency Safety:** Only `status = 'PENDING' AND expires_at <= NOW()` rows are matched; `CONSUMED` uploads committed by `/check-in` or `/check-out` can **never** match `status = 'PENDING'`, and `FOR UPDATE SKIP LOCKED` skips any row concurrently being claimed for check-in/check-out. On crash before commit, PostgreSQL rolls back both `EXPIRED` update and outbox insert atomically; on crash after commit, `StorageDeletionOutbox` persists the deletion job for recovery without needing any S3 `ListObjects` dependency.
   - **B. Historical Consumed Selfie Retention Cleanup (`purgeExpiredAttendanceSelfies`):**
     - Processes `AttendanceRecord`s older than configurable `selfieRetentionDays` in **bounded batches of 100** per organisation (`prisma.$transaction` per batch):
       - Lock and claim up to 100 rows using `SELECT id, check_in_selfie_key, check_out_selfie_key FROM attendance_records WHERE organisation_id = $1 AND attendance_date < $2 AND (check_in_selfie_key IS NOT NULL OR check_out_selfie_key IS NOT NULL) ORDER BY attendance_date ASC LIMIT 100 FOR UPDATE SKIP LOCKED`.
       - Inside that same transaction: clear `checkInSelfieKey = null` and `checkOutSelfieKey = null` (**preserving** the `AttendanceRecord` row, `checkInTime`, `checkOutTime`, `workHours`, `status`, and compliance history), enqueue deletion for each non-null key via `enqueueStorageDeletion(tx, org.id, ...)`, prune the now-obsolete `CONSUMED` `PendingSelfieUpload` rows linked to those claimed `attendanceRecordId`s (`deleteMany({ where: { organisationId: org.id, attendanceRecordId: { in: claimedIds }, status: 'CONSUMED' } })`), prune `EXPIRED` tracking rows older than `selfieRetentionDays` whose objects have no active (`PENDING`/`PROCESSING`) outbox job, and record `AuditLog`.
       - `SKIP LOCKED` prevents concurrent worker runs from double-enqueuing the same records; any failed batch rolls back cleanly (keeping keys, tracking rows, and outbox consistent) and retries on the next run.
4. **`StorageDeletionOutbox` Processor (`apps/worker/src/storage-outbox.ts`):**
   - Poll every 30s with overlap guard and unique `workerInstanceId`.
   - **Atomic CTE Claim (`prisma.$transaction` + `tx.$queryRaw`):**
     ```sql
     WITH claimed AS (
       SELECT id
       FROM storage_deletion_outbox
       WHERE (status = 'PENDING' AND next_retry_at <= NOW())
          OR (status = 'PROCESSING' AND lease_expires_at <= NOW())
       ORDER BY created_at ASC
       LIMIT 20
       FOR UPDATE SKIP LOCKED
     )
     UPDATE storage_deletion_outbox o
     SET
       status = 'PROCESSING',
       locked_by = $1,
       lease_expires_at = NOW() + INTERVAL '5 minutes'
     FROM claimed
     WHERE o.id = claimed.id
     RETURNING
       o.id,
       o.organisation_id AS "organisationId",
       o.object_key AS "objectKey",
       o.retry_count AS "retryCount",
       o.max_retries AS "maxRetries";
     ```
   - **Lease Renewal Heartbeat, Strict Fencing & Lock Cleanup:**
     - Renew lease with `WHERE id = $1 AND status = 'PROCESSING' AND locked_by = $2 AND lease_expires_at > NOW()`. If `rowCount === 0`, the worker lost ownership and must stop immediately.
     - On `COMPLETED` (`WHERE id = $1 AND status = 'PROCESSING' AND locked_by = $2 AND lease_expires_at > NOW()`): set `status = 'COMPLETED'`, `completed_at = NOW()`, `last_error = NULL`, `locked_by = NULL`, `lease_expires_at = NULL`.
     - **Post-Delete Crash Recovery & Idempotent `404`:** If a worker deletes the S3 object and crashes _before_ committing `COMPLETED`, the row stays `PROCESSING` until `lease_expires_at <= NOW()`, another worker reclaims it via the CTE, `storage.deleteObject` receives `NoSuchKey`/`404` (treated idempotently as success), and commits `COMPLETED`.
   - **Retry Semantics, Exponential Backoff & Atomic Permanent Failure:**
     - `retryCount` starts at `0` (`maxRetries = 10`, allowing 10 retry attempts after the initial attempt fails).
     - On transient S3 error, compute `nextRetry = retryCount + 1`:
       - If `nextRetry < maxRetries`: fenced `UPDATE` (`WHERE id = $1 AND status = 'PROCESSING' AND locked_by = $2 AND lease_expires_at > NOW()`) sets `status = 'PENDING'`, `retry_count = nextRetry`, `last_error = sanitizedError`, `next_retry_at = NOW() + min(30 * 2^nextRetry, 86400)s`, `locked_by = NULL`, `lease_expires_at = NULL`.
       - If `nextRetry >= maxRetries` (or on tenant-guard mismatch `validateAppObjectKey(row.objectKey, row.organisationId)`): execute inside **one single `prisma.$transaction`** — run the fenced `UPDATE` setting `status = 'FAILED'`, `retry_count = nextRetry`, `last_error = sanitizedError`, `locked_by = NULL`, `lease_expires_at = NULL` (`RETURNING id`); **only if `updated.length === 1`** (meaning this worker still held a valid non-expired lease), create `AuditLog` (`storage.deletion_permanently_failed`) in that **same transaction** so `FAILED` status and its `AuditLog` are committed or rolled back atomically!

---

## 5. Transaction Boundaries

1. **Design / Pending-Selfie Upload:** Validate -> `storage.putObject(uniqueKey)` -> `prisma.$transaction` (DB rows / `PendingSelfieUpload`). On DB failure: compensating `storage.deleteObject` -> fallback separate `prisma.storageDeletionOutbox.create` -> structured error log on double failure.
2. **Attendance Check-In / Check-Out:** Single `prisma.$transaction` creates/updates `AttendanceRecord` + atomically claims `PendingSelfieUpload` (`PENDING` -> `CONSUMED`, enforcing `organisationId`, `userId`, and `expiresAt > NOW()`). Any validation/DB failure rolls back cleanly so retries remain safe.
3. **Design Delete / Pending-Selfie Expiry / Historical Selfie Purge:** Single `prisma.$transaction` updates/deletes metadata + inserts `StorageDeletionOutbox` (`PENDING`, `nextRetryAt = NOW()`).
4. **Worker Outbox:** Short DB transaction runs CTE claim (`LIMIT 20 FOR UPDATE SKIP LOCKED`) -> S3 `deleteObject` runs **outside** any DB transaction -> fenced DB `UPDATE` marks `COMPLETED`, `PENDING`, or `FAILED`.

---

## 6. RBAC & Tenant-Isolation Requirements

- Preserve all existing permissions (`designs.view`, `designs.upload`, `checkDesignAccess`, `attendance.view_team`, owner checks).
- Enforce `requireOrganisation` alongside `requireAuth` on `/attendance/selfie` and `/attendance/:id/selfie/:type`.
- Pass `expectedOrganisationId` to `validateAppObjectKey` in every download/delete/compensation/outbox path so cross-tenant and `_ci-smoke/` access is impossible.

---

## 7. Concrete Testing & CI Strategy

- **CI Pipeline Integration (`.github/workflows/ci.yml`):**
  - Build `@aiw/shared-types`, `@aiw/storage`, and `@aiw/validation` in both `quality-and-build` and `api-tests`.
  - Run `npm run test --workspace=@aiw/worker` inside the `api-tests` job (directly against the isolated PostgreSQL 16 service container after `prisma migrate deploy`) alongside `npm run test --workspace=@aiw/api`.
- **API Integration Tests (`LocalObjectStorageAdapter`):**
  - Existing `designs.test.ts` and `workforce.e2e.test.ts` pass cleanly.
  - Repeated uploads of identical filenames generate distinct UUID keys without overwriting.
  - Upload DB-failure compensation (immediate delete on DB error, plus `StorageDeletionOutbox` fallback when compensating delete fails).
  - Attendance `/attendance/selfie` > 1 MB (up to 5 MB binary / ~6.7 MB base64) accepted by route-scoped `7mb` parser while unrelated JSON routes still enforce `1mb`; creates `PendingSelfieUpload` (`PENDING`).
  - Pending selfie ownership & lifecycle tests: cross-org selfie reuse rejected with uniform `400`, cross-user selfie reuse rejected with uniform `400` (no existence leak vs unknown key), expired/already-consumed `selfieKey` rejected (`400`), failed check-in preserving `PENDING` status for retry, retake/duplicate upload consuming only the submitted key (updating `workforce.e2e.test.ts` to upload via `POST /selfie`), and `onDelete: Restrict` blocking user/org hard delete while pending uploads exist.
  - Outbox idempotency test: duplicate `enqueueStorageDeletion` calls for an active (`PENDING`/`PROCESSING`) `objectKey` produce only one active `StorageDeletionOutbox` row (`uq_active_storage_deletion_object_key`).
  - Design delete enqueues `StorageDeletionOutbox`; cross-tenant download returns `403`.
- **Worker Integration Tests (`apps/worker/src/__tests__/storage-outbox.test.ts`, real Postgres + mocked `ObjectStorageAdapter`):**
  - Atomic CTE claiming (`LIMIT 20 FOR UPDATE SKIP LOCKED`) and `COMPLETED` transition (including idempotent `404`).
  - Concurrent worker isolation (two parallel claim calls receive disjoint rows).
  - Expired lease recovery (`leaseExpiresAt <= NOW()` reclaimed by second worker).
  - Lost-lease fencing (`rowCount === 0` blocks expired worker from renewing, completing, retrying, or failing).
  - Retry/exponential backoff & permanent `FAILED` after `maxRetries` + `AuditLog`.
  - Tenant isolation (cross-org `objectKey` immediately marked `FAILED` without calling `deleteObject`).
  - Pending selfie expiration cleanup (`purgeExpiredPendingSelfies`): transitions `PENDING` (`expiresAt <= NOW()`) -> `EXPIRED`, enqueues `StorageDeletionOutbox` via `enqueueStorageDeletion`, **never deletes `CONSUMED` selfies**, **never alters `AttendanceRecord`**, and isolates concurrent workers via `SKIP LOCKED`.
  - Historical bounded-batch selfie retention cleanup (`purgeExpiredAttendanceSelfies`): clears selfie keys, enqueues deletions via `enqueueStorageDeletion`, prunes linked `CONSUMED` `PendingSelfieUpload` rows _only_ after enqueueing deletion, **preserves `AttendanceRecord` rows/timestamps/hours/status**, and prevents duplicate outbox rows across concurrent workers.
  - Hard-deletion lifecycle test: user & organisation hard-delete blocked by `onDelete: Restrict` while pending/tracking rows exist; safe after draining outbox and pruning/preserving records per lifecycle rules without leaving orphaned objects.
  - Crash-recovery & atomic-failure tests: simulated worker crash _after_ S3 delete before `COMPLETED` recovers cleanly via expired-lease reclaim + idempotent `404`; `retryCount` increment + `lockedBy`/`leaseExpiresAt` reset on `PENDING` retry, `COMPLETED`, and `FAILED`; atomic `FAILED` + `AuditLog` transaction (and zero `AuditLog` if lease lost).
  - Monthly CSV upload-before-audit ordering test (upload failure produces no `AuditLog`).

---

## 8. Rollback Strategy

- **Local Storage Remains Default:** Because `STORAGE_PROVIDER=local` remains active throughout A2.2 and no local files are deleted, rolling back code changes leaves every pre-existing local file intact.
- **Database Rollback Safety:** `storage_deletion_outbox`, `pending_selfie_uploads`, and `pending_selfie_ttl_minutes` are strictly additive and do not alter or drop existing Phase 0–7 records.

---

## 9. Ordered Implementation Steps

1. Add `StorageDeletionOutbox` (`onDelete: Restrict` on `Organisation`), `PendingSelfieUpload` (`onDelete: Restrict` on both `Organisation` and `User`), and `OrganisationAttendanceConfig.pendingSelfieTtlMinutes` in `apps/api/prisma/schema.prisma`, plus the forward migration including `uq_active_storage_deletion_object_key`.
2. Wire `@aiw/storage`, `@aiw/validation`, `@prisma/client`, and Vitest in `apps/api` and `apps/worker`; update `package-lock.json` via `npm install`; update `.github/workflows/ci.yml` (`api-tests` builds `@aiw/storage` and runs `@aiw/worker` tests).
3. Create `apps/api/src/common/storage/storage.service.ts`, add route-scoped `7mb` JSON parser on `/api/v1/attendance/selfie` in `app.ts`, and integrate `@aiw/storage` + upload compensation + `PendingSelfieUpload` + idempotent `StorageDeletionOutbox` enqueueing into `designs` and `attendance`.
4. Implement `apps/worker/src/config.ts`, `apps/worker/src/storage-outbox.ts`, and update `attendance-maintenance.ts` (`purgeExpiredPendingSelfies`, `purgeExpiredAttendanceSelfies`, `generateMonthlyAttendanceReports`) + `index.ts`.
5. Implement all API and Worker integration tests (and update `workforce.e2e.test.ts` to upload selfies via `POST /selfie`), format with Prettier, and run full typechecks, tests, and monorepo build.

---

## 10. Risks & Unresolved Decisions

| Risk / Decision                                                   | Impact                                                                                                                                             | Mitigation / Action                                                                                                               |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Orphaned Upload on Simultaneous S3 Delete Failure + DB Outage** | If DB transaction fails AND compensating S3 delete fails AND fallback outbox insert fails, blob stays orphaned in S3                               | Emit structured error log with `organisationId` & `objectKey` for operator sweep; normal DB/S3 outages are handled by outbox      |
| **Hard-Deleting Test Users / Organisations in Vitest**            | With `onDelete: Restrict`, test cleanup removing a `User` or `Organisation` must delete `storageDeletionOutbox` & `pendingSelfieUpload` rows first | Clean `storageDeletionOutbox` and `pendingSelfieUpload` in test teardown (`afterAll`/`beforeAll`) before deleting test users/orgs |
| **Role Code `ORGANISATION_SUPER_ADMIN` vs `ORG_SUPER_ADMIN`**     | `attendance-maintenance.ts` queried `'ORG_SUPER_ADMIN'`, whereas `permissions-catalog.ts` uses `'ORGANISATION_SUPER_ADMIN'`                        | Update query in A2.2 to include both `'ORGANISATION_SUPER_ADMIN'` and `'ADMIN'`                                                   |
