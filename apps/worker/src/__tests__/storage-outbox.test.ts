import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaClient } from '@prisma/client';
import {
  buildAppObjectKey,
  enqueueStorageDeletion,
  LocalObjectStorageAdapter,
  StorageObjectNotFoundError,
} from '@aiw/storage';
import {
  claimStorageDeletionBatch,
  computeBackoffSeconds,
  markStorageDeletionCompleted,
  markStorageDeletionRetryOrFailed,
  processStorageOutboxBatch,
  renewStorageDeletionLease,
} from '../storage-outbox.js';
import {
  generateMonthlyAttendanceReports,
  purgeExpiredAttendanceSelfies,
  purgeExpiredPendingSelfies,
} from '../attendance-maintenance.js';
import { workerPrisma } from '../config.js';

describe('Phase A2.2 — Worker Storage Deletion Outbox & Attendance Maintenance', () => {
  const prisma: PrismaClient = workerPrisma;
  const runId = Date.now().toString(36);
  let tempRoot: string;
  let storage: LocalObjectStorageAdapter;

  let orgId: string;
  let otherOrgId: string;
  let userId: string;
  let projectId: string;

  beforeAll(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'aiw-worker-outbox-'));
    storage = new LocalObjectStorageAdapter({ rootDir: tempRoot });

    const org = await prisma.organisation.create({
      data: { name: `Worker Outbox Org ${runId}`, slug: `wk-outbox-${runId}`, status: 'ACTIVE' },
    });
    orgId = org.id;

    const otherOrg = await prisma.organisation.create({
      data: { name: `Worker Other Org ${runId}`, slug: `wk-other-${runId}`, status: 'ACTIVE' },
    });
    otherOrgId = otherOrg.id;

    const role = await prisma.role.create({
      data: {
        organisationId: orgId,
        code: 'ORGANISATION_SUPER_ADMIN',
        name: 'Super Admin',
        description: 'Test super admin role',
      },
    });

    const user = await prisma.user.create({
      data: {
        email: `worker-test-${runId}@aiw-test.local`,
        name: 'Worker Test User',
        organisationId: orgId,
        status: 'ACTIVE',
      },
    });
    userId = user.id;

    await prisma.userRole.create({
      data: {
        organisationId: orgId,
        userId,
        roleId: role.id,
      },
    });

    const project = await prisma.project.create({
      data: {
        organisationId: orgId,
        projectNumber: `PRJ-WK-${runId}`,
        name: 'Worker Maintenance Project',
        projectCategory: 'RESIDENTIAL_CONSTRUCTION',
        status: 'IN_PROGRESS',
        createdByUserId: userId,
      },
    });
    projectId = project.id;

    await prisma.organisationAttendanceConfig.create({
      data: {
        organisationId: orgId,
        selfieRetentionDays: 30,
        pendingSelfieTtlMinutes: 60,
      },
    });
  }, 60000);

  beforeEach(async () => {
    // Isolate test org rows cleanly between tests without touching non-test database rows
    await prisma.storageDeletionOutbox.deleteMany({
      where: { organisationId: { in: [orgId, otherOrgId] } },
    });
    await prisma.pendingSelfieUpload.deleteMany({
      where: { organisationId: { in: [orgId, otherOrgId] } },
    });
    await prisma.attendanceRecord.deleteMany({
      where: { organisationId: { in: [orgId, otherOrgId] } },
    });
    await prisma.auditLog.deleteMany({
      where: { organisationId: { in: [orgId, otherOrgId] } },
    });
  });

  afterAll(async () => {
    const orgIds = [orgId, otherOrgId].filter(Boolean);
    if (orgIds.length > 0) {
      await prisma.storageDeletionOutbox.deleteMany({
        where: { organisationId: { in: orgIds } },
      });
      await prisma.pendingSelfieUpload.deleteMany({
        where: { organisationId: { in: orgIds } },
      });
      await prisma.attendanceRecord.deleteMany({
        where: { organisationId: { in: orgIds } },
      });
      await prisma.auditLog.deleteMany({
        where: { organisationId: { in: orgIds } },
      });
      await prisma.organisationAttendanceConfig.deleteMany({
        where: { organisationId: { in: orgIds } },
      });
      await prisma.project.deleteMany({
        where: { organisationId: { in: orgIds } },
      });
      await prisma.userRole.deleteMany({
        where: { organisationId: { in: orgIds } },
      });
      if (userId) {
        await prisma.user.deleteMany({ where: { id: userId } });
      }
      await prisma.role.deleteMany({ where: { organisationId: { in: orgIds } } });
      await prisma.organisation.deleteMany({ where: { id: { in: orgIds } } });
    }

    if (tempRoot) {
      await fs.rm(tempRoot, { recursive: true, force: true });
    }
  });

  it('1. Claims pending outbox jobs via CTE, deletes object, and marks COMPLETED with cleared lease', async () => {
    const objectKey = buildAppObjectKey('designs', orgId, 'drawing.pdf');
    await storage.putObject({
      key: objectKey,
      body: Buffer.from('design-bytes'),
      contentType: 'application/pdf',
      contentLength: 12,
    });

    await enqueueStorageDeletion(prisma, orgId, objectKey);
    const job = await prisma.storageDeletionOutbox.findFirstOrThrow({
      where: { organisationId: orgId, objectKey },
    });

    const summary = await processStorageOutboxBatch(prisma, storage, 'worker-1');
    expect(summary.completed).toBeGreaterThanOrEqual(1);

    await expect(storage.getObjectStream(objectKey)).rejects.toThrow(StorageObjectNotFoundError);

    const updated = await prisma.storageDeletionOutbox.findUniqueOrThrow({ where: { id: job.id } });
    expect(updated.status).toBe('COMPLETED');
    expect(updated.completedAt).toBeTruthy();
    expect(updated.lockedBy).toBeNull();
    expect(updated.leaseExpiresAt).toBeNull();
    expect(updated.lastError).toBeNull();
  });

  it('2. Concurrent workers respect FOR UPDATE SKIP LOCKED without blocking or double-claiming', async () => {
    const key1 = buildAppObjectKey('designs', orgId, 'concurrent-1.pdf');
    const key2 = buildAppObjectKey('designs', orgId, 'concurrent-2.pdf');

    await prisma.storageDeletionOutbox.create({
      data: {
        organisationId: orgId,
        objectKey: key1,
        status: 'PENDING',
        createdAt: new Date(Date.now() - 10_000),
      },
    });
    await prisma.storageDeletionOutbox.create({
      data: {
        organisationId: orgId,
        objectKey: key2,
        status: 'PENDING',
        createdAt: new Date(Date.now() - 5_000),
      },
    });

    let signalClaimed!: () => void;
    let releaseTxA!: () => void;
    const txAClaimed = new Promise<void>((res) => {
      signalClaimed = res;
    });
    const txAGate = new Promise<void>((res) => {
      releaseTxA = res;
    });

    const txAPromise = prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRawUnsafe<Array<{ id: string; objectKey: string }>>(
        `
        WITH claimed AS (
          SELECT "id"
          FROM "storage_deletion_outbox"
          WHERE "organisation_id" = $2::uuid AND "status" = 'PENDING'
          ORDER BY "created_at" ASC
          LIMIT 1
          FOR UPDATE SKIP LOCKED
        )
        UPDATE "storage_deletion_outbox" o
        SET "status" = 'PROCESSING', "locked_by" = $1, "lease_expires_at" = NOW() + INTERVAL '5 minutes'
        FROM claimed
        WHERE o."id" = claimed."id"
        RETURNING o."id", o."object_key" AS "objectKey";
        `.trim(),
        'worker-a',
        orgId,
      );
      signalClaimed();
      await txAGate;
      return rows;
    });

    await txAClaimed;

    // Concurrent Worker B claims next unlocked row while Worker A still holds its row lock
    const claimedByB = await prisma.$transaction(async (tx) => {
      return tx.$queryRawUnsafe<Array<{ id: string; objectKey: string }>>(
        `
        WITH claimed AS (
          SELECT "id"
          FROM "storage_deletion_outbox"
          WHERE "organisation_id" = $2::uuid AND "status" = 'PENDING'
          ORDER BY "created_at" ASC
          LIMIT 1
          FOR UPDATE SKIP LOCKED
        )
        UPDATE "storage_deletion_outbox" o
        SET "status" = 'PROCESSING', "locked_by" = $1, "lease_expires_at" = NOW() + INTERVAL '5 minutes'
        FROM claimed
        WHERE o."id" = claimed."id"
        RETURNING o."id", o."object_key" AS "objectKey";
        `.trim(),
        'worker-b',
        orgId,
      );
    });

    releaseTxA();
    const claimedByA = await txAPromise;

    expect(claimedByA).toHaveLength(1);
    expect(claimedByB).toHaveLength(1);
    expect(claimedByA[0].objectKey).toBe(key1);
    expect(claimedByB[0].objectKey).toBe(key2);
    expect(claimedByA[0].id).not.toBe(claimedByB[0].id);
  });

  it('3. Reclaims expired leases and fences stale workers with rowCount === 0 on renew, complete, retry & fail', async () => {
    const objectKey = buildAppObjectKey('designs', orgId, 'lease-fencing.pdf');
    await enqueueStorageDeletion(prisma, orgId, objectKey);

    const job = await prisma.storageDeletionOutbox.findFirstOrThrow({
      where: { organisationId: orgId, objectKey },
    });

    // Simulate expired lease still showing lockedBy = 'worker-stale'
    await prisma.storageDeletionOutbox.update({
      where: { id: job.id },
      data: {
        status: 'PROCESSING',
        lockedBy: 'worker-stale',
        leaseExpiresAt: new Date(Date.now() - 30_000),
      },
    });

    // Stale worker cannot renew, complete, retry, or fail once lease_expires_at <= NOW()
    expect(await renewStorageDeletionLease(prisma, job.id, 'worker-stale', 5)).toBe(false);
    expect(await markStorageDeletionCompleted(prisma, job.id, 'worker-stale')).toBe(false);
    expect(
      await markStorageDeletionRetryOrFailed(
        prisma,
        { id: job.id, organisationId: orgId, objectKey, retryCount: 0, maxRetries: 5 },
        'worker-stale',
        'stale retry',
        false,
      ),
    ).toBe('LOST_LEASE');
    expect(
      await markStorageDeletionRetryOrFailed(
        prisma,
        { id: job.id, organisationId: orgId, objectKey, retryCount: 4, maxRetries: 5 },
        'worker-stale',
        'stale fail',
        true,
      ),
    ).toBe('LOST_LEASE');

    // No bogus AuditLog from the fenced permanent failure attempt
    const auditBefore = await prisma.auditLog.count({
      where: {
        organisationId: orgId,
        resourceId: job.id,
        action: 'storage.deletion_permanently_failed',
      },
    });
    expect(auditBefore).toBe(0);

    // Healthy Worker B reclaims the expired job atomically via CTE
    const reclaimed = await claimStorageDeletionBatch(prisma, 'worker-fresh', 20, 5);
    const mine = reclaimed.find((j) => j.id === job.id);
    expect(mine).toBeDefined();

    // Even before lease expiry, Worker A (old lockedBy) cannot touch Worker B's reclaimed job
    expect(await renewStorageDeletionLease(prisma, job.id, 'worker-stale', 5)).toBe(false);
    expect(await markStorageDeletionCompleted(prisma, job.id, 'worker-stale')).toBe(false);

    // Healthy Worker B can renew and complete cleanly
    expect(await renewStorageDeletionLease(prisma, job.id, 'worker-fresh', 5)).toBe(true);
    expect(await markStorageDeletionCompleted(prisma, job.id, 'worker-fresh')).toBe(true);

    const completed = await prisma.storageDeletionOutbox.findUniqueOrThrow({
      where: { id: job.id },
    });
    expect(completed.status).toBe('COMPLETED');
    expect(completed.lockedBy).toBeNull();
  });

  it('4. Post-delete crash recovery completes cleanly via idempotent storage deleteObject', async () => {
    const objectKey = buildAppObjectKey('attendance-selfies', orgId, 'selfie.jpg');
    await storage.putObject({
      key: objectKey,
      body: Buffer.from('selfie-bytes'),
      contentType: 'image/jpeg',
      contentLength: 12,
    });
    await enqueueStorageDeletion(prisma, orgId, objectKey);

    const claimed = await claimStorageDeletionBatch(prisma, 'crashing-worker', 20, 5);
    const job = claimed.find((j) => j.objectKey === objectKey)!;
    expect(job).toBeDefined();

    // Worker deletes object then crashes BEFORE marking DB COMPLETED, leaving expired lease
    await storage.deleteObject(objectKey);
    await prisma.storageDeletionOutbox.update({
      where: { id: job.id },
      data: { leaseExpiresAt: new Date(Date.now() - 5_000) },
    });

    // Recovery worker reclaims expired job and runs idempotent deleteObject -> COMPLETED
    const summary = await processStorageOutboxBatch(prisma, storage, 'recovery-worker');
    expect(summary.completed).toBeGreaterThanOrEqual(1);

    const finalJob = await prisma.storageDeletionOutbox.findUniqueOrThrow({
      where: { id: job.id },
    });
    expect(finalJob.status).toBe('COMPLETED');
  });

  it('5. Applies exponential backoff on transient failures and emits AuditLog atomically on permanent failure', async () => {
    const objectKey = buildAppObjectKey('designs', orgId, 'retry-flow.pdf');
    await enqueueStorageDeletion(prisma, orgId, objectKey);
    const row = await prisma.storageDeletionOutbox.findFirstOrThrow({
      where: { organisationId: orgId, objectKey },
    });

    const failingStorage = {
      ...storage,
      deleteObject: vi.fn().mockRejectedValue(new Error('Transient S3 503 outage')),
    };

    expect(computeBackoffSeconds(1)).toBe(60);
    expect(computeBackoffSeconds(2)).toBe(120);

    // Attempt 1 fails -> PENDING with retryCount=1 and future nextRetryAt
    const s1 = await processStorageOutboxBatch(prisma, failingStorage as never, 'retry-worker');
    expect(s1.retried).toBeGreaterThanOrEqual(1);

    const afterFirstFail = await prisma.storageDeletionOutbox.findUniqueOrThrow({
      where: { id: row.id },
    });
    expect(afterFirstFail.status).toBe('PENDING');
    expect(afterFirstFail.retryCount).toBe(1);
    expect(afterFirstFail.lastError).toContain('Transient S3 503 outage');
    expect(afterFirstFail.nextRetryAt.getTime()).toBeGreaterThan(Date.now() + 20_000);
    expect(afterFirstFail.lockedBy).toBeNull();

    // Simulate retry #9 failing (retryCount = maxRetries - 1 = 9) -> must schedule retry #10 (retryCount = 10)
    await prisma.storageDeletionOutbox.update({
      where: { id: row.id },
      data: { retryCount: row.maxRetries - 1, nextRetryAt: new Date(Date.now() - 10_000) },
    });

    const s2 = await processStorageOutboxBatch(prisma, failingStorage as never, 'retry-worker');
    expect(s2.retried).toBeGreaterThanOrEqual(1);

    const beforeFinalRetry = await prisma.storageDeletionOutbox.findUniqueOrThrow({
      where: { id: row.id },
    });
    expect(beforeFinalRetry.status).toBe('PENDING');
    expect(beforeFinalRetry.retryCount).toBe(row.maxRetries);
    expect(beforeFinalRetry.lockedBy).toBeNull();

    // Now simulate the 10th retry executing (retryCount = maxRetries = 10) and failing -> permanent FAILED
    await prisma.storageDeletionOutbox.update({
      where: { id: row.id },
      data: { nextRetryAt: new Date(Date.now() - 10_000) },
    });

    const s3 = await processStorageOutboxBatch(prisma, failingStorage as never, 'retry-worker');
    expect(s3.failed).toBeGreaterThanOrEqual(1);

    const permFailed = await prisma.storageDeletionOutbox.findUniqueOrThrow({
      where: { id: row.id },
    });
    expect(permFailed.status).toBe('FAILED');
    expect(permFailed.retryCount).toBe(row.maxRetries);
    expect(permFailed.lockedBy).toBeNull();

    const audit = await prisma.auditLog.findFirstOrThrow({
      where: {
        organisationId: orgId,
        action: 'storage.deletion_permanently_failed',
        resourceType: 'StorageDeletionOutbox',
        resourceId: row.id,
      },
    });
    expect((audit.metadataJson as Record<string, unknown>).objectKey).toBe(objectKey);
    expect((audit.metadataJson as Record<string, unknown>).retryCount).toBe(row.maxRetries);
  });

  it('6. Rejects cross-organisation or malformed object keys before calling storage.deleteObject', async () => {
    const crossTenantKey = `designs/${otherOrgId}/${crypto.randomUUID()}.pdf`;
    await prisma.storageDeletionOutbox.create({
      data: {
        organisationId: orgId,
        objectKey: crossTenantKey,
        status: 'PENDING',
        nextRetryAt: new Date(Date.now() - 10_000),
      },
    });

    const deleteSpy = vi.spyOn(storage, 'deleteObject');
    const summary = await processStorageOutboxBatch(prisma, storage, 'isolation-worker');
    expect(summary.failed).toBeGreaterThanOrEqual(1);
    expect(deleteSpy).not.toHaveBeenCalledWith(crossTenantKey);
    deleteSpy.mockRestore();

    const row = await prisma.storageDeletionOutbox.findFirstOrThrow({
      where: { organisationId: orgId, objectKey: crossTenantKey },
    });
    expect(row.status).toBe('FAILED');
    expect(row.lastError).toMatch(/Tenant isolation violation/);

    const audit = await prisma.auditLog.findFirstOrThrow({
      where: {
        organisationId: orgId,
        action: 'storage.deletion_permanently_failed',
        resourceId: row.id,
      },
    });
    expect(audit).toBeDefined();
  });

  it('7. purgeExpiredPendingSelfies marks expired PENDING uploads EXPIRED, queues deletion, and preserves CONSUMED', async () => {
    const expiredKey = buildAppObjectKey('attendance-selfies', orgId, 'expired.jpg');
    const activeKey = buildAppObjectKey('attendance-selfies', orgId, 'active.jpg');
    const consumedKey = buildAppObjectKey('attendance-selfies', orgId, 'consumed.jpg');

    await storage.putObject({
      key: expiredKey,
      body: Buffer.from('exp'),
      contentType: 'image/jpeg',
      contentLength: 3,
    });
    await storage.putObject({
      key: activeKey,
      body: Buffer.from('act'),
      contentType: 'image/jpeg',
      contentLength: 3,
    });
    await storage.putObject({
      key: consumedKey,
      body: Buffer.from('con'),
      contentType: 'image/jpeg',
      contentLength: 3,
    });

    const expiredPending = await prisma.pendingSelfieUpload.create({
      data: {
        organisationId: orgId,
        userId,
        fileName: path.basename(expiredKey),
        objectKey: expiredKey,
        status: 'PENDING',
        expiresAt: new Date(Date.now() - 120_000),
      },
    });
    const activePending = await prisma.pendingSelfieUpload.create({
      data: {
        organisationId: orgId,
        userId,
        fileName: path.basename(activeKey),
        objectKey: activeKey,
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 300_000),
      },
    });
    const consumedUpload = await prisma.pendingSelfieUpload.create({
      data: {
        organisationId: orgId,
        userId,
        fileName: path.basename(consumedKey),
        objectKey: consumedKey,
        status: 'CONSUMED',
        consumedAt: new Date(),
        expiresAt: new Date(Date.now() - 120_000),
      },
    });

    const count = await purgeExpiredPendingSelfies(prisma, 50);
    expect(count).toBeGreaterThanOrEqual(1);

    expect(
      (await prisma.pendingSelfieUpload.findUniqueOrThrow({ where: { id: expiredPending.id } }))
        .status,
    ).toBe('EXPIRED');
    expect(
      (await prisma.pendingSelfieUpload.findUniqueOrThrow({ where: { id: activePending.id } }))
        .status,
    ).toBe('PENDING');
    expect(
      (await prisma.pendingSelfieUpload.findUniqueOrThrow({ where: { id: consumedUpload.id } }))
        .status,
    ).toBe('CONSUMED');

    const outboxExpired = await prisma.storageDeletionOutbox.findFirst({
      where: { organisationId: orgId, objectKey: expiredKey, status: 'PENDING' },
    });
    expect(outboxExpired).toBeTruthy();
    expect(
      await prisma.storageDeletionOutbox.findFirst({ where: { objectKey: activeKey } }),
    ).toBeNull();
    expect(
      await prisma.storageDeletionOutbox.findFirst({ where: { objectKey: consumedKey } }),
    ).toBeNull();

    // Processing the outbox deletes the orphaned pending file cleanly
    await processStorageOutboxBatch(prisma, storage, 'pending-sweep-worker');
    await expect(storage.getObjectStream(expiredKey)).rejects.toThrow(StorageObjectNotFoundError);
    await expect(storage.headObject(activeKey)).resolves.not.toBeNull();
  });

  it('8. purgeExpiredAttendanceSelfies purges in bounded batches, preserves AttendanceRecord, and prunes linked CONSUMED & stale EXPIRED rows safely', async () => {
    const now = new Date();
    const oldDate = new Date(now.getTime() - 45 * 86400000); // > 30-day retention
    const recentDate = new Date(now.getTime() - 5 * 86400000); // within retention

    const oldRecords: Array<{ id: string; inKey: string; outKey: string }> = [];
    for (let i = 0; i < 3; i += 1) {
      const inKey = buildAppObjectKey('attendance-selfies', orgId, `in-${i}.jpg`);
      const outKey = buildAppObjectKey('attendance-selfies', orgId, `out-${i}.jpg`);
      await storage.putObject({
        key: inKey,
        body: Buffer.from(`in-${i}`),
        contentType: 'image/jpeg',
        contentLength: 4,
      });
      await storage.putObject({
        key: outKey,
        body: Buffer.from(`out-${i}`),
        contentType: 'image/jpeg',
        contentLength: 5,
      });

      const rec = await prisma.attendanceRecord.create({
        data: {
          organisationId: orgId,
          userId,
          projectId,
          attendanceDate: oldDate,
          shiftCode: 'GENERAL',
          shiftSequence: i + 1,
          checkInTime: oldDate,
          checkOutTime: new Date(oldDate.getTime() + 8 * 3600_000),
          workHours: 8,
          checkInSelfieKey: path.basename(inKey),
          checkOutSelfieKey: path.basename(outKey),
          status: 'PRESENT',
        },
      });
      await prisma.pendingSelfieUpload.createMany({
        data: [
          {
            organisationId: orgId,
            userId,
            fileName: path.basename(inKey),
            objectKey: inKey,
            status: 'CONSUMED',
            consumedAt: oldDate,
            expiresAt: oldDate,
            attendanceRecordId: rec.id,
          },
          {
            organisationId: orgId,
            userId,
            fileName: path.basename(outKey),
            objectKey: outKey,
            status: 'CONSUMED',
            consumedAt: oldDate,
            expiresAt: oldDate,
            attendanceRecordId: rec.id,
          },
        ],
      });
      oldRecords.push({ id: rec.id, inKey, outKey });
    }

    const recentInKey = buildAppObjectKey('attendance-selfies', orgId, 'recent-in.jpg');
    await prisma.attendanceRecord.create({
      data: {
        organisationId: orgId,
        userId,
        projectId,
        attendanceDate: recentDate,
        shiftCode: 'GENERAL',
        shiftSequence: 1,
        checkInTime: recentDate,
        checkInSelfieKey: path.basename(recentInKey),
        status: 'PRESENT',
      },
    });

    // Old EXPIRED row WITHOUT active outbox job -> should be pruned
    const staleExpiredNoJob = await prisma.pendingSelfieUpload.create({
      data: {
        organisationId: orgId,
        userId,
        fileName: 'stale-done.jpg',
        objectKey: buildAppObjectKey('attendance-selfies', orgId, 'stale-done.jpg'),
        status: 'EXPIRED',
        expiresAt: oldDate,
      },
    });

    // Old EXPIRED row WITH active PENDING outbox job -> must NOT be pruned yet
    const guardedExpiredKey = buildAppObjectKey(
      'attendance-selfies',
      orgId,
      'still-pending-job.jpg',
    );
    const guardedExpiredRow = await prisma.pendingSelfieUpload.create({
      data: {
        organisationId: orgId,
        userId,
        fileName: path.basename(guardedExpiredKey),
        objectKey: guardedExpiredKey,
        status: 'EXPIRED',
        expiresAt: oldDate,
      },
    });
    await enqueueStorageDeletion(prisma, orgId, guardedExpiredKey);

    // Bounded batchSize=2 exercises multi-batch while loop across the 3 expired attendance records
    const purgedCount = await purgeExpiredAttendanceSelfies(now, prisma, 2);
    expect(purgedCount).toBeGreaterThanOrEqual(3);

    for (const item of oldRecords) {
      const rec = await prisma.attendanceRecord.findUniqueOrThrow({ where: { id: item.id } });
      // Historical AttendanceRecord preserved intact; only selfie keys nulled
      expect(rec.status).toBe('PRESENT');
      expect(Number(rec.workHours)).toBe(8);
      expect(rec.checkInSelfieKey).toBeNull();
      expect(rec.checkOutSelfieKey).toBeNull();

      // CONSUMED tracking rows pruned after outbox enqueue
      const remainingConsumed = await prisma.pendingSelfieUpload.count({
        where: { attendanceRecordId: item.id },
      });
      expect(remainingConsumed).toBe(0);

      // Outbox deletion jobs exist for both in & out selfies
      expect(
        await prisma.storageDeletionOutbox.findFirst({ where: { objectKey: item.inKey } }),
      ).toBeTruthy();
      expect(
        await prisma.storageDeletionOutbox.findFirst({ where: { objectKey: item.outKey } }),
      ).toBeTruthy();
    }

    // Recent attendance record untouched
    const recentRec = await prisma.attendanceRecord.findFirstOrThrow({
      where: { organisationId: orgId, attendanceDate: recentDate },
    });
    expect(recentRec.checkInSelfieKey).toBe(path.basename(recentInKey));

    // Stale EXPIRED row pruned while guarded EXPIRED row kept until its outbox job finishes
    expect(
      await prisma.pendingSelfieUpload.findUnique({ where: { id: staleExpiredNoJob.id } }),
    ).toBeNull();
    expect(
      await prisma.pendingSelfieUpload.findUnique({ where: { id: guardedExpiredRow.id } }),
    ).not.toBeNull();

    // Running outbox worker deletes the actual files
    await processStorageOutboxBatch(prisma, storage, 'retention-worker');
    for (const item of oldRecords) {
      await expect(storage.getObjectStream(item.inKey)).rejects.toThrow(StorageObjectNotFoundError);
      await expect(storage.getObjectStream(item.outKey)).rejects.toThrow(
        StorageObjectNotFoundError,
      );
    }
  });

  it('9. generateMonthlyAttendanceReports uploads CSV before writing AuditLog and aborts audit on upload error', async () => {
    // Seed an attendance record in the previous UTC month relative to referenceDate
    const referenceDate = new Date('2026-06-10T02:00:00.000Z');
    const prevMonthDate = new Date('2026-05-15T00:00:00.000Z');

    await prisma.attendanceRecord.create({
      data: {
        organisationId: orgId,
        userId,
        projectId,
        attendanceDate: prevMonthDate,
        shiftCode: 'GENERAL',
        shiftSequence: 1,
        checkInTime: new Date('2026-05-15T08:00:00.000Z'),
        checkOutTime: new Date('2026-05-15T17:00:00.000Z'),
        workHours: 9,
        status: 'PRESENT',
      },
    });

    // 1. Failing storage upload must abort BEFORE AuditLog creation
    const failingPutStorage = {
      ...storage,
      putObject: vi.fn().mockRejectedValue(new Error('Simulated report upload outage')),
    };
    await expect(
      generateMonthlyAttendanceReports(referenceDate, prisma, failingPutStorage as never),
    ).rejects.toThrow('Simulated report upload outage');
    const auditsAfterFailure = await prisma.auditLog.count({
      where: { organisationId: orgId, action: 'attendance.monthly_report_generated' },
    });
    expect(auditsAfterFailure).toBe(0);

    // 2. Successful upload writes CSV object and then logs AuditLog
    const reportCount = await generateMonthlyAttendanceReports(referenceDate, prisma, storage);
    expect(reportCount).toBeGreaterThanOrEqual(1);

    const expectedObjectKey = `attendance-reports/${orgId}/attendance-2026-05.csv`;
    const downloaded = await storage.getObjectStream(expectedObjectKey);
    const chunks: Buffer[] = [];
    for await (const chunk of downloaded.stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const csvText = Buffer.concat(chunks).toString('utf8');
    expect(csvText).toContain('Date,Employee,Email,Project,Shift,Check-In,Check-Out,Hours,Status');
    expect(csvText).toContain('2026-05-15');
    expect(csvText).toContain('9.00');

    const reportAudit = await prisma.auditLog.findFirstOrThrow({
      where: {
        organisationId: orgId,
        action: 'attendance.monthly_report_generated',
        resourceId: '2026-05',
      },
    });
    expect((reportAudit.metadataJson as Record<string, unknown>).objectKey).toBe(expectedObjectKey);
  });
});
