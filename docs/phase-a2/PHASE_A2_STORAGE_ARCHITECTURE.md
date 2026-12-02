# Phase A2 — Unified Storage Architecture & Migration Specification

**Document ID:** AIW-OS-A2-STORAGE-001 | **Version:** 1.4 | **Date:** 2 December 2026
**Baseline:** `main` (`2823726`, Phases 0–7 + Phase A1 CI merged)
**Target Storage:** Supabase Storage (`aiw-os-storage`, private bucket `aiw-os-files`, region `ap-south-1`, S3 protocol enabled)

### Change History

| Version | Date       | Summary                                                                                                                                                                                                                                                                                   |
| ------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.0     | 2 Dec 2026 | Initial Phase A2 storage architecture, touchpoint inventory, Supabase S3 config, and migration plan.                                                                                                                                                                                      |
| 1.1     | 2 Dec 2026 | Replaced `x-amz-meta-sha256` / ETag assumptions with streamed SHA-256 verification; documented AWS SDK v3 `requestChecksumCalculation: 'WHEN_REQUIRED'` and multipart thresholds; added transactional `StorageDeletionOutbox` design; added detailed rollback strategy.                   |
| 1.2     | 2 Dec 2026 | Added mandatory S3-to-local rollback synchronisation & SHA-256 verification before local cutover; defined isolated `_ci-smoke/` integration-test namespace rules; expanded `StorageDeletionOutbox` with atomic `SKIP LOCKED` claiming, lease expiry, crash recovery, and manual recovery. |
| 1.3     | 2 Dec 2026 | Replaced claim query with transactional PostgreSQL CTE (`WITH claimed AS ... FOR UPDATE SKIP LOCKED`); verified explicit Prisma `@@map`/`@map` snake_case naming; added `nextRetryAt` default, DB indexes, `lockedBy`-fenced lease renewal/completion, and transaction boundary rules.    |
| 1.4     | 2 Dec 2026 | Added `AND lease_expires_at > NOW()` lease-expiry fencing to renewal, completion, and retry/failure SQL updates; aligned CTE clause ordering (`LIMIT 20 FOR UPDATE SKIP LOCKED`) and `<= NOW()` reclaim boundary; documented expired-owner fencing and idempotent S3 re-delete.           |

---

## 1. Current Storage Architecture

Currently, AIW OS persists binary files only on local disk inside `apps/api/uploads/` (using `process.cwd()` relative paths) and stores metadata-only URL strings for all other document models:

- **No cloud persistence:** Files written to container local disk are lost on redeploy or scaling.
- **No cross-service sharing:** `apps/api` and `apps/worker` assume a shared `process.cwd()/uploads/` directory, which breaks when deployed as separate Render services.
- **Incomplete lifecycle:** `DELETE /api/v1/designs/files/:id` deletes database rows (`DesignAttachment`) without removing the physical file from disk, leaving orphaned blobs.

---

## 2. Existing File Touchpoints

| Module                                | Implementation File(s)                                                      | Storage Mechanism                                                                                                                             | Max Size / Validation                                | Access Control                                                                                                                                         |
| ------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Design Management**                 | `apps/api/src/modules/designs/storage-adapter.ts`, `design-files.routes.ts` | **Local disk** (`uploads/designs/<orgId>/<hex><ext>`) via `multer.memoryStorage()`                                                            | 50 MB limit; no MIME allowlist on `POST /upload`     | Authenticated stream (`GET /api/v1/designs/files/download/:orgId/:filename`) enforcing `designs.view` & `req.params.orgId === req.auth.organisationId` |
| **Attendance Selfies**                | `apps/api/src/modules/workforce/attendance.routes.ts`                       | **Local disk** (`uploads/attendance-selfies/<orgId>/<uuid>.<ext>`) via base64 JSON (`POST /selfie`)                                           | 5 MB limit; strict `image/jpeg` or `image/png` regex | Authenticated stream (`GET /api/v1/attendance/:id/selfie/:type`) restricted to record owner or `attendance.view_team` within `organisationId`          |
| **Attendance Worker Reports & Purge** | `apps/worker/src/attendance-maintenance.ts`                                 | **Local disk** writes `uploads/attendance-reports/<orgId>/attendance-YYYY-MM.csv`; deletes expired `uploads/attendance-selfies/<orgId>/<key>` | System worker                                        | Internal worker process                                                                                                                                |
| **Estimation Material Import**        | `apps/api/src/modules/estimation/materials.routes.ts`                       | **In-memory only** (`multer.memoryStorage()`)                                                                                                 | Parses `.xlsx`; zero persistent storage              | N/A                                                                                                                                                    |
| **Project Documents**                 | `apps/api/src/modules/projects/documents.routes.ts`                         | **Metadata-only** (`fileUrl` string validated by Zod)                                                                                         | No binary upload route yet                           | `projects.documents.view` + `checkProjectAccess`                                                                                                       |
| **Task Comments**                     | `apps/api/src/modules/projects/tasks.routes.ts`                             | **Metadata-only** (`attachments` JSON array)                                                                                                  | No binary upload route yet                           | Project access scoped                                                                                                                                  |
| **CRM Site Visits**                   | `apps/api/src/modules/crm/site-visits.routes.ts`                            | **Metadata-only** (`SiteVisitAttachment.fileKey`)                                                                                             | No binary upload route yet                           | CRM RBAC + `organisationId`                                                                                                                            |
| **Finance Expenses**                  | `apps/api/src/modules/finance/expenses.routes.ts`                           | **Metadata-only** (`receiptFileUrl`)                                                                                                          | No binary upload route yet                           | Finance RBAC + `organisationId`                                                                                                                        |
| **Procurement GRN & Invoices**        | `grn.routes.ts`, `invoices-and-payments.routes.ts`                          | **Metadata-only** (`GoodsReceiptAttachment.fileUrl/fileKey`, `VendorInvoice.invoiceFileUrl`, `VendorDocument`)                                | No binary upload route yet                           | Procurement RBAC + `organisationId`                                                                                                                    |

### Actual Local Filesystem Snapshot (`apps/api/uploads/`)

Observed on disk during audit (4 files total across 1 organisation `6ec9aabc-1f42-4bbc-94fb-bf620bee2e2d`):

- `attendance-selfies/6ec9aabc-1f42-4bbc-94fb-bf620bee2e2d/48c37bcb-7a53-41fa-b8c0-095c359a4d6e.jpg` (`37,728` bytes)
- `attendance-selfies/6ec9aabc-1f42-4bbc-94fb-bf620bee2e2d/bf4a7a22-9de3-4f77-897b-07979df38b97.jpg` (`36,584` bytes)
- `designs/6ec9aabc-1f42-4bbc-94fb-bf620bee2e2d/1d6c33732dc44bdbf97417395d13d13e.blend` (`1,859,488` bytes)
- `designs/6ec9aabc-1f42-4bbc-94fb-bf620bee2e2d/e92855ec9061d8922307d6042322b10a.pdf` (`35` bytes)
- `attendance-reports/`: Does not exist yet on local disk.

---

## 3. Database Reference Inventory (`apps/api/prisma/schema.prisma`)

| Model                    | File Fields                                                                | Org Isolation Field                   | Parent Entity                       | Key Compatibility Notes                                                                                                                                                                   |
| ------------------------ | -------------------------------------------------------------------------- | ------------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DesignAttachment`       | `fileName`, `fileSize`, `mimeType`, `fileUrl`, `createdAt`                 | `organisationId`                      | `designVersionId` (`DesignVersion`) | `fileUrl` stores `/api/v1/designs/files/download/<orgId>/<storedFileName>`. Preserving S3 key `designs/<orgId>/<storedFileName>` avoids rewriting historical `fileUrl` rows.              |
| `AttendanceRecord`       | `checkInSelfieKey`, `checkOutSelfieKey`, `createdAt`                       | `organisationId`                      | `userId`, `projectId`               | Stores bare filename `<uuid>.<ext>`. Legacy test records may hold unuploaded keys (e.g., `selfie-<ts>.jpg`). Preserving S3 key `attendance-selfies/<orgId>/<key>` requires zero DB edits. |
| `ProjectDocument`        | `fileName`, `fileSize`, `mimeType`, `fileUrl`, `createdAt`                 | `organisationId`                      | `projectId`                         | Metadata-only `fileUrl` currently; new uploads can use `/api/v1/projects/documents/download/...` or unified attachment route.                                                             |
| `SiteVisitAttachment`    | `fileName`, `fileKey`, `fileSize`, `mimeType`, `createdAt`                 | Via `SiteVisit.organisationId`        | `siteVisitId`                       | Has `fileKey`; ready for key-based storage.                                                                                                                                               |
| `VendorDocument`         | `fileName`, `fileKey`, `fileUrl`, `mimeType`, `fileSizeBytes`, `createdAt` | Via `Vendor.organisationId`           | `vendorId`                          | Has both `fileKey` and `fileUrl`.                                                                                                                                                         |
| `GoodsReceiptAttachment` | `fileName`, `fileKey`, `fileUrl`, `createdAt`                              | Via `GoodsReceiptNote.organisationId` | `grnId`                             | Has both `fileKey` and `fileUrl`.                                                                                                                                                         |
| `VendorInvoice`          | `invoiceFileUrl`, `createdAt`                                              | `organisationId`                      | `poId`, `vendorId`                  | Optional `invoiceFileUrl` string.                                                                                                                                                         |
| `ExpenseClaim`           | `receiptFileUrl`, `createdAt`                                              | `organisationId`                      | `projectId`                         | Optional `receiptFileUrl` string.                                                                                                                                                         |

---

## 4. Recommended Adapter Design

Create a shared workspace package `packages/storage` (or shared service consumed by both `@aiw/api` and `@aiw/worker`) exposing a provider-independent `ObjectStorageAdapter` interface:

```typescript
export interface PutObjectInput {
  key: string; // Validated org-prefixed key: "<category>/<organisationId>/<uuid>.<ext>"
  body: Buffer | Readable;
  contentType: string;
  contentLength?: number;
  metadata?: Record<string, string>;
}

export interface ObjectMetadata {
  key: string;
  contentLength: number;
  contentType?: string;
  etag?: string;
  lastModified?: Date;
}

export interface ObjectStorageAdapter {
  putObject(input: PutObjectInput): Promise<ObjectMetadata>;
  getObjectStream(
    key: string,
  ): Promise<{ stream: Readable; contentType?: string; contentLength?: number }>;
  deleteObject(key: string): Promise<void>;
  headObject(key: string): Promise<ObjectMetadata | null>;
  exists(key: string): Promise<boolean>;
  copyObject?(sourceKey: string, destinationKey: string): Promise<void>;
}
```

### Key Generation & Validation Helper

- **Application Keys (Mandatory Organisation Prefix):** All production/application object keys MUST pass `validateAppObjectKey(key)` matching:
  `^(designs|attendance-selfies|attendance-reports|projects|site-visits|procurement|expenses)/[0-9a-f-]{36}/[A-Za-z0-9._-]+$`
- **Restricted Integration-Test Namespace (`_ci-smoke/`):**
  - Application API and worker runtime paths MUST strictly reject `_ci-smoke/` keys (`validateAppObjectKey` does not permit `_ci-smoke/`).
  - Controlled Supabase smoke tests (`RUN_SUPABASE_STORAGE_TEST=true`) use a separate, dedicated validator `validateSmokeTestKey(key)` matching `^_ci-smoke/[0-9a-f-]{36}/[A-Za-z0-9._-]+$`.
  - Smoke-test upload, download, and cleanup helpers assert `validateSmokeTestKey(key)` on every call so smoke tests and cleanup can **never** read, overwrite, or delete production user objects.
- Reject `..`, leading `/`, `\\`, null bytes, and unprefixed keys before calling filesystem or S3 SDKs.
- Providers:
  1. **`LocalObjectStorageAdapter`**: Stores under `STORAGE_LOCAL_ROOT` (default `./uploads`). Used in local development and unit/integration tests when `STORAGE_PROVIDER=local`.
  2. **`SupabaseS3StorageAdapter`**: Uses `@aws-sdk/client-s3` (`PutObjectCommand`, `GetObjectCommand`, `DeleteObjectCommand`, `HeadObjectCommand`, `CopyObjectCommand`, plus `@aws-sdk/lib-storage` `Upload` for streaming/multipart >= 5 MB) when `STORAGE_PROVIDER=supabase-s3` (or `s3`).

---

## 5. Supabase S3 Configuration

Verified against official Supabase Storage S3 protocol documentation:

- **Endpoint Requirement:** Must include the `/storage/v1/s3` path suffix. Supabase recommends the dedicated storage domain for large uploads:
  `https://<project_ref>.storage.supabase.co/storage/v1/s3`
  _(Notice: if the dashboard displays only the host without `/storage/v1/s3`, the configured `STORAGE_ENDPOINT` MUST include `/storage/v1/s3`.)_
- **`S3Client` Options (`@aws-sdk/client-s3`):**
  - `forcePathStyle: true` (**mandatory** — Supabase routes buckets via path style, not virtual-hosted subdomains)
  - `region: 'ap-south-1'` (from `STORAGE_REGION`)
  - `endpoint: env.STORAGE_ENDPOINT` (must include `/storage/v1/s3`)
  - `credentials`: `{ accessKeyId, secretAccessKey }` (AWS Signature Version 4 is default in AWS SDK v3)
  - `requestChecksumCalculation: 'WHEN_REQUIRED'` and `responseChecksumValidation: 'WHEN_REQUIRED'` (**mandatory for `@aws-sdk/client-s3` >= 3.729.0** — newer SDK versions inject automatic `x-amz-checksum-crc32` / `x-amz-sdk-checksum-algorithm` headers that Supabase Storage S3 may reject with signature/header errors, especially during multipart chunk uploads)
- **Streaming & Multipart Uploads (`@aws-sdk/lib-storage`):**
  - **Streaming Downloads:** `GetObjectCommand` returns `response.Body as Readable`, streaming files through Express without buffering 50 MB drawings in RAM.
  - **Upload Thresholds:** Objects `< 5 MB` (e.g., attendance selfies, CSV reports, small PDFs) use standard single-request `PutObjectCommand`. Objects `>= 5 MB` (e.g., large CAD/3D drawings up to 50 MB) use `@aws-sdk/lib-storage` `Upload` (`partSize: 5 * 1024 * 1024` — S3 minimum non-final part size, `queueSize: 2`), which executes `CreateMultipartUpload`, `UploadPart`, `CompleteMultipartUpload`, and `AbortMultipartUpload` on failure.
  - **Validation Gate:** Do not assume multipart compatibility without live verification — an opt-in integration test uploading and stream-verifying both `< 5 MB` and `>= 5 MB` objects against `aiw-os-files` is **required** before production cutover.

### Environment Variables (Names Only)

Existing `EnvSchema` (`packages/validation/src/index.ts`) should be extended so local development works out of the box with zero Supabase credentials:

- `STORAGE_PROVIDER` (`local` | `s3`, defaults to `local` in dev/test; no Supabase keys required when `local`)
- `STORAGE_LOCAL_ROOT` (optional, defaults to `./uploads`)
- `STORAGE_BUCKET` (required only when `STORAGE_PROVIDER=s3`; value: `aiw-os-files`)
- `STORAGE_REGION` (required only when `STORAGE_PROVIDER=s3`; value: `ap-south-1`)
- `STORAGE_ENDPOINT` (required only when `STORAGE_PROVIDER=s3`; must end with `/storage/v1/s3`)
- `STORAGE_ACCESS_KEY_ID` (required only when `STORAGE_PROVIDER=s3`, backend/worker only)
- `STORAGE_SECRET_ACCESS_KEY` (required only when `STORAGE_PROVIDER=s3`, backend/worker only)

---

## 6. Security Design

1. **Private Bucket & Credential Isolation:** `aiw-os-files` stays **private**. Supabase S3 keys bypass PostgreSQL RLS and therefore **must never** exist in `apps/web` or any `VITE_*` variable; they live strictly in backend API and worker secrets.
2. **Authenticated Streaming Boundary (Recommended):** Keep existing authenticated Express endpoints (`/api/v1/designs/files/download/:orgId/:filename`, `/api/v1/attendance/:id/selfie/:type`, etc.) as the file-access boundary rather than handing out direct URLs. Every download continues to validate:
   - Better Auth session (`requireAuth`)
   - Active tenant (`req.auth.organisationId === targetOrgId`)
   - Module RBAC (`designs.view`, `attendance.view_team` or owner check, etc.) + resource-level scope (`checkDesignAccess`).
3. **Optional Presigned URLs:** If needed later for very large CAD/3D files (> 25 MB), generate short-lived (60s) `getSignedUrl` tokens strictly _after_ RBAC + tenant checks and log the access in `AuditLog`.
4. **MIME & Size Enforcement:** Enforce explicit MIME allowlists (`application/pdf`, `image/*`, `.dwg`/`.blend`/`.rvt`/`.zip` for designs; `image/jpeg`, `image/png` for selfies) and reject > 5 MB selfies / > 50 MB design files.
5. **Retryable Object Deletion (`StorageDeletionOutbox`):**
   - Never rely on fire-and-forget post-request deletion, which silently creates permanent orphaned blobs on transient S3 failures or process crashes.
   - **Prisma Model & Naming Verification:** Following the existing repository outbox pattern (`ProcurementOutboxEvent` -> `@@map("procurement_outbox_events")` with explicit `@map("snake_case")` columns in `apps/api/prisma/schema.prisma`), `StorageDeletionOutbox` uses `@@map("storage_deletion_outbox")` and `@map(...)` for every multi-word field:
     - `id` (`@db.Uuid`), `organisationId` (`@map("organisation_id")`), `objectKey` (`@map("object_key")`), `status` (`PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`, `@default("PENDING")`), `lockedBy` (`@map("locked_by")`), `leaseExpiresAt` (`@map("lease_expires_at")`), `retryCount` (`@map("retry_count")`, `@default(0)`), `maxRetries` (`@map("max_retries")`, `@default(10)`), `lastError` (`@map("last_error")`), `nextRetryAt` (`@map("next_retry_at") @default(now())` so newly created `PENDING` jobs are immediately eligible), `createdAt` (`@map("created_at") @default(now())`), and `completedAt` (`@map("completed_at")`).
   - **Recommended Indexes:**
     - `@@index([status, nextRetryAt, createdAt])` — accelerates pending-job claim scans.
     - `@@index([status, leaseExpiresAt])` — accelerates expired-lease crash recovery scans.
     - `@@index([organisationId, status])` — supports tenant-scoped operational monitoring and manual requeue.
   - **Transactional CTE Claiming & Concurrency Safety:** `@aiw/worker` claims up to 20 eligible rows inside a single `prisma.$transaction` using a PostgreSQL CTE (`tx.$queryRaw`):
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
     - **Concurrent Workers:** `FOR UPDATE SKIP LOCKED` ensures multiple worker replicas claim disjoint rows with zero lock contention or duplicate execution. Because claim uses `lease_expires_at <= NOW()` and renewal/completion/retry require `lease_expires_at > NOW()`, ownership boundaries are strictly disjoint.
     - **Transaction Boundaries:** (1) API deletes the attachment DB row and inserts `StorageDeletionOutbox` (`status = 'PENDING'`, `nextRetryAt = NOW()`) in one `prisma.$transaction`; (2) Worker runs the CTE claim in one short DB transaction; (3) S3 `deleteObject` runs **outside** any DB transaction so network latency never holds DB row locks; (4) Worker performs a fenced completion/retry `UPDATE` afterwards.
   - **Lease Renewal / Heartbeat & Strict Expiry Fencing:**
     - **Lost-Ownership Semantics:** An expired worker (`lease_expires_at <= NOW()`) has **lost ownership**, even if its `locked_by` worker ID still remains in the row before another worker reclaims it.
     - **Lease Renewal SQL:**
       ```sql
       UPDATE storage_deletion_outbox
       SET lease_expires_at = NOW() + INTERVAL '5 minutes'
       WHERE id = $1
         AND status = 'PROCESSING'
         AND locked_by = $2
         AND lease_expires_at > NOW();
       ```
     - **Fenced Completion SQL:**
       ```sql
       UPDATE storage_deletion_outbox
       SET
         status = 'COMPLETED',
         completed_at = NOW(),
         locked_by = NULL,
         lease_expires_at = NULL
       WHERE id = $1
         AND status = 'PROCESSING'
         AND locked_by = $2
         AND lease_expires_at > NOW();
       ```
     - **Fenced Retry / Failure SQL:**
       ```sql
       UPDATE storage_deletion_outbox
       SET
         status = $3,          -- 'PENDING' or 'FAILED'
         retry_count = $4,
         last_error = $5,
         next_retry_at = $6,
         locked_by = NULL,
         lease_expires_at = NULL
       WHERE id = $1
         AND status = 'PROCESSING'
         AND locked_by = $2
         AND lease_expires_at > NOW();
       ```
     - **Abort on `rowCount === 0`:** If renewal, completion, or retry returns `rowCount === 0`, the worker has lost its lease and **must stop processing that job immediately** without completing or overwriting state. Expired jobs (`lease_expires_at <= NOW()`) remain recoverable by a new worker via the atomic CTE claim query.
   - **Strict Tenant Guard & Idempotent S3 Deletion:** Before calling `storage.deleteObject(objectKey)`, verify `objectKey` passes `validateAppObjectKey` and its `<organisationId>` segment equals `entry.organisationId`; reject and mark `FAILED` (using the same `status = 'PROCESSING' AND locked_by = $2 AND lease_expires_at > NOW()` fencing) if mismatched. The S3 delete operation **must be idempotent** (treat `NoSuchKey` / HTTP `404` as successful deletion), because a worker may crash _after_ deleting the S3 object and _before_ committing `COMPLETED`, causing a reclaiming worker to call `deleteObject` again on the already-deleted key.
   - **Exponential Backoff & Permanent Failure Alerting:** On transient S3/network error (executed via the fenced retry/failure SQL above), increment `retryCount`; if `retryCount < maxRetries`, reset `status = 'PENDING'` and set `nextRetryAt = NOW() + min(30s * 2^retryCount, 24h)`. When `retryCount >= maxRetries`, mark `FAILED`, emit an `AuditLog` (`storage.deletion_permanently_failed`) + structured error log for alerting, and provide a manual operator requeue action (`status = 'PENDING'`, `retryCount = 0`, `nextRetryAt = NOW()`).
6. **No Secret Logging:** Redact `STORAGE_ACCESS_KEY_ID` and `STORAGE_SECRET_ACCESS_KEY` from logs and error handlers.

---

## 7. Migration & Rollback Architecture

### A. Idempotent Migration (`apps/api/src/scripts/migrate-local-storage.ts`)

Supports `--dry-run` (default/safe) and `--execute`:

1. **Inventory Local Files:** Scan `uploads/designs/`, `uploads/attendance-selfies/`, and `uploads/attendance-reports/` computing byte `size` and `SHA-256` digest per file.
2. **Cross-Reference Database:**
   - Query `DesignAttachment` rows where `fileUrl LIKE '/api/v1/designs/files/download/%'` -> map to `designs/<orgId>/<storedFileName>`.
   - Query `AttendanceRecord` rows with non-null `checkInSelfieKey` / `checkOutSelfieKey` -> map to `attendance-selfies/<orgId>/<key>`.
3. **Classify Edge Cases:**
   - **`READY`:** Local file exists and matches DB reference.
   - **`MISSING_SOURCE`:** DB record exists (e.g., legacy `selfie-<ts>.jpg` timestamp keys) with no local binary on disk -> record in report, do not abort.
   - **`ORPHANED_LOCAL`:** Local file has no matching DB row -> report separately; skip unless `--include-orphans` is passed.
4. **Upload & Streamed SHA-256 Verification (`--execute`):**
   - Preserve exact prefix (`designs/<orgId>/<file>`, `attendance-selfies/<orgId>/<file>`), so existing DB `fileUrl` and `selfieKey` values continue working **unchanged**.
   - **No metadata/ETag assumptions:** Do **not** rely on `x-amz-meta-sha256` custom headers (Supabase S3 may strip or ignore arbitrary user metadata) and do **not** assume S3 `ETag` equals SHA-256 (ETags are MD5 or multipart chunk hashes).
   - **Strict Verification Flow:**
     1. Compute `sourceSha256` and `sourceSize` from the local source file.
     2. If destination already exists (`headObject(key)` returns non-null with matching `contentLength`), stream-download and hash to check if already verified (`SKIPPED_ALREADY_MIGRATED`), or upload if missing/mismatched.
     3. Upload object via `putObject(...)` (or multipart for `>= 5 MB`).
     4. Immediately retrieve the remote object as a stream (`getObjectStream(key)`), compute `destinationSha256` and `destinationSize` on the downloaded bytes, and assert `sourceSha256 === destinationSha256 && sourceSize === destinationSize`.
     5. Record `{ objectKey, sourceSize, destinationSize, sourceSha256, destinationSha256, status }` in the migration report.
5. **Preserve Local Files & Report:** Write a JSON/Markdown migration report summarizing `READY`, `MIGRATED`, `SKIPPED_ALREADY_MIGRATED`, `VERIFICATION_FAILED`, `MISSING_SOURCE`, and `ORPHANED_LOCAL` counts. **Do not delete local files** during initial migration.

### B. Rollback Strategy (Pre-Cutover & Post-Cutover Synchronisation)

Rollback is **safe and lossless**, but **not instant** once new files have been written while `STORAGE_PROVIDER=s3` is active: switching back to `STORAGE_PROVIDER=local` before syncing newly uploaded S3 objects would make those post-cutover files inaccessible (`404`).

1. **Preconditions Preserved During Migration:**
   - Original local files in `apps/api/uploads/` are preserved intact during initial migration.
   - All PostgreSQL `DesignAttachment.fileUrl` and `AttendanceRecord` selfie keys remain unchanged.
2. **Pre-Cutover Verification Gate:** Forward cutover (`STORAGE_PROVIDER=s3`) is complete only after 100% of `READY` items pass streamed SHA-256 verification and authenticated API download smoke tests succeed.
3. **Mandatory S3-to-Local Reverse Synchronisation Before Rollback:**
   - Before setting `STORAGE_PROVIDER=local`, execute reverse sync (`sync-s3-to-local.ts --since <cutoverTimestamp>`):
     1. **Identify S3-Period Objects:** Query PostgreSQL records (`DesignAttachment`, `AttendanceRecord`, etc. created/updated >= `T_cutover`) and list bucket prefixes in `aiw-os-files` (excluding `_ci-smoke/`) modified >= `T_cutover`.
     2. **Download Missing Objects to Local Root:** Stream every object missing from `STORAGE_LOCAL_ROOT` (`./uploads`) into its exact `<category>/<organisationId>/<filename>` local path.
     3. **Verify Integrity:** Assert matching byte length and `sourceSha256 === destinationSha256` on every synchronised local file and emit a reverse-sync report.
4. **Handling Incomplete Synchronisation:**
   - If reverse sync fails partway or leaves any `VERIFICATION_FAILED` / missing objects (`SYNC_INCOMPLETE`), **do not complete the switch to strict `local`-only serving**.
   - Re-run `sync-s3-to-local.ts` idempotently until 100% of S3-period objects verify locally; if an emergency rollback cannot wait for full sync, deploy a temporary read-through fallback (`local` primary with read-only S3 fallback on `ENOENT`) until reverse sync reaches 100%.
5. **Switch Provider & Confirm Local Downloads:**
   - Once 100% sync verification passes, switch `STORAGE_PROVIDER=local` and `STORAGE_LOCAL_ROOT=./uploads` on `@aiw/api` and `@aiw/worker` and restart.
   - Verify authenticated API downloads (`/api/v1/designs/files/download/...` and `/api/v1/attendance/:id/selfie/...`) return `200 OK` from local storage for both pre-cutover and S3-period records.
6. **Preserve Supabase Objects:** **Never delete Supabase objects** in `aiw-os-files` during rollback so forward migration (`migrate-local-storage.ts`) can resume cleanly once resolved.

---

## 8. Worker Changes Required

1. Replace local `fs` calls in `apps/worker/src/attendance-maintenance.ts` with the shared `ObjectStorageAdapter`:
   - `generateMonthlyAttendanceReports`: Upload CSV buffer to `attendance-reports/<orgId>/attendance-YYYY-MM.csv` (`text/csv`) via `storage.putObject(...)` and record `objectKey` in `AuditLog` metadata.
   - `purgeExpiredAttendanceSelfies`: Query `OrganisationAttendanceConfig.selfieRetentionDays`, delete `attendance-selfies/<orgId>/<key>` via `storage.deleteObject(...)`, and clear `checkInSelfieKey`/`checkOutSelfieKey` while preserving all `AttendanceRecord` rows and timestamps.
2. Update `apps/worker/package.json` to explicitly declare `@prisma/client`, `@aiw/storage` (or workspace dependency), and `@aws-sdk/client-s3` (plus `"dev"` script) and sync `package-lock.json` so Render deploys for API and Worker build independently.
3. Add a `StorageDeletionOutbox` worker loop in `@aiw/worker` using transactional PostgreSQL CTE claiming (`LIMIT 20 FOR UPDATE SKIP LOCKED`), `lockedBy` + `lease_expires_at > NOW()` fenced lease renewal/completion/retry, 5-minute `leaseExpiresAt` crash recovery, exponential retry (`maxRetries = 10`), and permanent-failure alerting/manual requeue.

---

## 9. Testing Strategy

1. **Unit Tests (Mocked S3 Client via `aws-sdk-client-mock` or interface stubs):**
   - `putObject`, `getObjectStream`, `deleteObject`, `headObject`, `exists`
   - `requestChecksumCalculation: 'WHEN_REQUIRED'` and multipart threshold (`< 5 MB` vs `>= 5 MB`) behaviour
   - Path-traversal rejection (`../`, absolute paths, wrong org prefix)
   - Missing object (`NoSuchKey` -> returns `null` / throws `NotFoundError`)
   - `StorageDeletionOutbox` transactional CTE claiming (`LIMIT 20 FOR UPDATE SKIP LOCKED`), `locked_by` + `lease_expires_at > NOW()` fenced renewal/completion/retry (expired-worker rejection even before reclaim), 5-minute lease expiry recovery after worker crash, concurrent worker isolation, immediate `nextRetryAt` eligibility, exponential backoff, `FAILED` alert emission, manual requeue, cross-org deletion rejection, and idempotent 404 re-delete after crash
2. **Route & Security Tests (`LocalObjectStorageAdapter` in Vitest):**
   - Design upload (> 50 MB rejection, blocked MIME rejection, DB + outbox deletion atomicity, `_ci-smoke/` rejection on app routes)
   - Selfie upload (> 5 MB rejection, non-JPEG/PNG rejection, owner vs `attendance.view_team` vs cross-tenant `403`)
   - Worker report upload & expired selfie purge (preserving `AttendanceRecord`)
   - Migration & rollback-sync script unit tests: dry-run, streamed SHA-256 verification (source vs downloaded bytes), missing source handling, orphan handling, interruption and idempotent resume, and incomplete S3-to-local sync guard.
3. **Controlled Supabase Integration Test (Opt-in `RUN_SUPABASE_STORAGE_TEST=true`, Required Before Production):**
   - Standard (`< 5 MB`) and multipart (`>= 5 MB`) upload, head, stream-download, SHA-256 compare, and cleanup of synthetic test objects strictly validated by `validateSmokeTestKey` (`_ci-smoke/<uuid>/<file>`)—enforcing that smoke-test helpers cannot access or delete any production user prefix.

---

## 10. Implementation Sequence

1. **Step A2.1 (Package & Env):** Add `@aws-sdk/client-s3` & `@aws-sdk/lib-storage`, extend `EnvSchema` and `.env.example` (placeholders only), implement `packages/storage` (Local + Supabase S3 adapters with `requestChecksumCalculation: 'WHEN_REQUIRED'`) and unit tests.
2. **Step A2.2 (API, Deletion Outbox & Worker Cutover):** Add `StorageDeletionOutbox` Prisma model + migration, wire `designs`, `attendance` selfies, and `@aiw/worker` maintenance + deletion outbox processor, and sync `apps/worker/package.json` & lockfile.
3. **Step A2.3 (Live Supabase Smoke Test & Migration):** Run opt-in `< 5 MB` + `>= 5 MB` Supabase integration tests against `_ci-smoke/`, run `migrate-local-storage.ts --dry-run` then `--execute`, verify 100% streamed SHA-256 matches, and confirm rollback readiness.
4. **Step A2.4 (Additional Upload Endpoints — Optional Follow-On):** Wire binary upload endpoints for Project Documents, Expense Receipts, and GRN/Vendor Invoice attachments using the same adapter.

---

## 11. Risks & Unresolved Decisions

| Risk / Decision                              | Impact                                                                                                                                    | Recommendation                                                                                                                                   |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Supabase Endpoint & Checksum Headers**     | Omitting `/storage/v1/s3`, `forcePathStyle: true`, or `requestChecksumCalculation: 'WHEN_REQUIRED'` causes 404 or `x-amz-checksum` errors | Enforce endpoint validation + `WHEN_REQUIRED` checksum config + run opt-in multipart test against `aiw-os-files` before cutover                  |
| **Design Upload MIME Allowlist**             | `design-files.routes.ts` currently allows any file type up to 50 MB                                                                       | Confirm exact allowed MIME/extension list (`.pdf`, `.dwg`, `.dxf`, `.blend`, `.skp`, `.rvt`, `.png`, `.jpg`, `.zip`) before adding strict filter |
| **Orphaned Blobs on Failed Deletes**         | Synchronous post-commit delete drops cleanup if network/container fails                                                                   | Enqueue `StorageDeletionOutbox` inside DB transaction and process via retryable `@aiw/worker` job with strict `organisationId` prefix validation |
| **API + Worker Credential Parity on Render** | Worker fails to delete/upload if `STORAGE_*` env vars are omitted on Worker service                                                       | Share identical `STORAGE_*` environment group across API and Worker Render services                                                              |
