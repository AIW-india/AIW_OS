import { PrismaClient } from '@prisma/client';
import {
  StorageValidationError,
  validateAppObjectKey,
  type ObjectStorageAdapter,
} from '@aiw/storage';

export interface ClaimedDeletionJob {
  id: string;
  organisationId: string;
  objectKey: string;
  retryCount: number;
  maxRetries: number;
}

const CLAIM_OUTBOX_CTE_SQL = `
WITH claimed AS (
  SELECT "id"
  FROM "storage_deletion_outbox"
  WHERE ("status" = 'PENDING' AND "next_retry_at" <= NOW())
     OR ("status" = 'PROCESSING' AND "lease_expires_at" <= NOW())
  ORDER BY "created_at" ASC
  LIMIT $2
  FOR UPDATE SKIP LOCKED
)
UPDATE "storage_deletion_outbox" o
SET
  "status" = 'PROCESSING',
  "locked_by" = $1,
  "lease_expires_at" = NOW() + ($3 * INTERVAL '1 minute')
FROM claimed
WHERE o."id" = claimed."id"
RETURNING
  o."id",
  o."organisation_id" AS "organisationId",
  o."object_key" AS "objectKey",
  o."retry_count" AS "retryCount",
  o."max_retries" AS "maxRetries";
`.trim();

const RENEW_LEASE_SQL = `
UPDATE "storage_deletion_outbox"
SET "lease_expires_at" = NOW() + ($3 * INTERVAL '1 minute')
WHERE "id" = $1::uuid
  AND "status" = 'PROCESSING'
  AND "locked_by" = $2
  AND "lease_expires_at" > NOW();
`.trim();

const COMPLETE_JOB_SQL = `
UPDATE "storage_deletion_outbox"
SET
  "status" = 'COMPLETED',
  "completed_at" = NOW(),
  "last_error" = NULL,
  "locked_by" = NULL,
  "lease_expires_at" = NULL
WHERE "id" = $1::uuid
  AND "status" = 'PROCESSING'
  AND "locked_by" = $2
  AND "lease_expires_at" > NOW();
`.trim();

const RETRY_JOB_SQL = `
UPDATE "storage_deletion_outbox"
SET
  "status" = 'PENDING',
  "retry_count" = $3,
  "last_error" = $4,
  "next_retry_at" = NOW() + ($5 * INTERVAL '1 second'),
  "locked_by" = NULL,
  "lease_expires_at" = NULL
WHERE "id" = $1::uuid
  AND "status" = 'PROCESSING'
  AND "locked_by" = $2
  AND "lease_expires_at" > NOW();
`.trim();

const FAIL_JOB_SQL = `
UPDATE "storage_deletion_outbox"
SET
  "status" = 'FAILED',
  "retry_count" = $3,
  "last_error" = $4,
  "locked_by" = NULL,
  "lease_expires_at" = NULL
WHERE "id" = $1::uuid
  AND "status" = 'PROCESSING'
  AND "locked_by" = $2
  AND "lease_expires_at" > NOW()
RETURNING "id";
`.trim();

export function computeBackoffSeconds(retryNumber: number): number {
  return Math.min(30 * 2 ** retryNumber, 86400);
}

export async function claimStorageDeletionBatch(
  prisma: PrismaClient,
  workerId: string,
  batchSize = 20,
  leaseMinutes = 5,
): Promise<ClaimedDeletionJob[]> {
  return prisma.$transaction(async (tx) => {
    return tx.$queryRawUnsafe<ClaimedDeletionJob[]>(
      CLAIM_OUTBOX_CTE_SQL,
      workerId,
      batchSize,
      leaseMinutes,
    );
  });
}

export async function renewStorageDeletionLease(
  prisma: PrismaClient,
  jobId: string,
  workerId: string,
  leaseMinutes = 5,
): Promise<boolean> {
  const count = await prisma.$executeRawUnsafe(RENEW_LEASE_SQL, jobId, workerId, leaseMinutes);
  return count === 1;
}

export async function markStorageDeletionCompleted(
  prisma: PrismaClient,
  jobId: string,
  workerId: string,
): Promise<boolean> {
  const count = await prisma.$executeRawUnsafe(COMPLETE_JOB_SQL, jobId, workerId);
  return count === 1;
}

export async function markStorageDeletionRetryOrFailed(
  prisma: PrismaClient,
  job: ClaimedDeletionJob,
  workerId: string,
  errorMessage: string,
  forcePermanentFailure = false,
): Promise<'RETRIED' | 'FAILED' | 'LOST_LEASE'> {
  const truncatedError = errorMessage.slice(0, 1000);

  // maxRetries counts retries AFTER the initial attempt (retryCount 0 -> 1..maxRetries -> FAILED)
  if (!forcePermanentFailure && job.retryCount < job.maxRetries) {
    const nextRetry = job.retryCount + 1;
    const backoffSeconds = computeBackoffSeconds(nextRetry);
    const updated = await prisma.$executeRawUnsafe(
      RETRY_JOB_SQL,
      job.id,
      workerId,
      nextRetry,
      truncatedError,
      backoffSeconds,
    );
    return updated === 1 ? 'RETRIED' : 'LOST_LEASE';
  }

  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      FAIL_JOB_SQL,
      job.id,
      workerId,
      job.retryCount,
      truncatedError,
    );
    if (rows.length !== 1) {
      return 'LOST_LEASE';
    }
    await tx.auditLog.create({
      data: {
        organisationId: job.organisationId,
        action: 'storage.deletion_permanently_failed',
        resourceType: 'StorageDeletionOutbox',
        resourceId: job.id,
        metadataJson: {
          objectKey: job.objectKey,
          retryCount: job.retryCount,
          lastError: truncatedError,
        },
      },
    });
    return 'FAILED';
  });
}

export async function processStorageOutboxBatch(
  prisma: PrismaClient,
  storage: ObjectStorageAdapter,
  workerId: string,
  options?: { batchSize?: number; leaseMinutes?: number },
): Promise<{
  claimed: number;
  completed: number;
  retried: number;
  failed: number;
  lostLease: number;
}> {
  const batchSize = options?.batchSize ?? 20;
  const leaseMinutes = options?.leaseMinutes ?? 5;
  const jobs = await claimStorageDeletionBatch(prisma, workerId, batchSize, leaseMinutes);

  let completed = 0;
  let retried = 0;
  let failed = 0;
  let lostLease = 0;

  for (const job of jobs) {
    // 1. Validate tenant isolation before touching storage
    try {
      validateAppObjectKey(job.objectKey, job.organisationId);
    } catch (validationErr) {
      const msg =
        validationErr instanceof StorageValidationError
          ? validationErr.message
          : 'Invalid storage object key or tenant mismatch';
      const outcome = await markStorageDeletionRetryOrFailed(prisma, job, workerId, msg, true);
      if (outcome === 'FAILED') failed += 1;
      else lostLease += 1;
      continue;
    }

    // 2. Renew lease before external S3 I/O
    const renewed = await renewStorageDeletionLease(prisma, job.id, workerId, leaseMinutes);
    if (!renewed) {
      lostLease += 1;
      continue;
    }

    // 3. Execute idempotent delete outside DB transaction
    try {
      await storage.deleteObject(job.objectKey);
      const finished = await markStorageDeletionCompleted(prisma, job.id, workerId);
      if (finished) completed += 1;
      else lostLease += 1;
    } catch (deleteErr) {
      const msg = deleteErr instanceof Error ? deleteErr.message : String(deleteErr);
      const outcome = await markStorageDeletionRetryOrFailed(prisma, job, workerId, msg, false);
      if (outcome === 'RETRIED') retried += 1;
      else if (outcome === 'FAILED') failed += 1;
      else lostLease += 1;
    }
  }

  return { claimed: jobs.length, completed, retried, failed, lostLease };
}
