import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import {
  buildAppObjectKey,
  enqueueStorageDeletion,
  validateAppObjectKey,
  type ObjectStorageAdapter,
} from '@aiw/storage';
import { workerPrisma, workerStorage } from './config.js';

function csvEscape(val: string | number | null | undefined): string {
  const s = String(val ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function generateMonthlyAttendanceReports(
  referenceDate = new Date(),
  prisma: PrismaClient = workerPrisma,
  storage: ObjectStorageAdapter = workerStorage,
): Promise<number> {
  const year =
    referenceDate.getUTCMonth() === 0
      ? referenceDate.getUTCFullYear() - 1
      : referenceDate.getUTCFullYear();
  const monthIndex = referenceDate.getUTCMonth() === 0 ? 11 : referenceDate.getUTCMonth() - 1;
  const startDate = new Date(Date.UTC(year, monthIndex, 1));
  const endDate = new Date(Date.UTC(year, monthIndex + 1, 0));
  const monthLabel = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

  const orgs = await prisma.organisation.findMany({ where: { status: 'ACTIVE' } });
  let generatedCount = 0;

  for (const org of orgs) {
    const records = await prisma.attendanceRecord.findMany({
      where: {
        organisationId: org.id,
        attendanceDate: { gte: startDate, lte: endDate },
      },
      orderBy: [{ attendanceDate: 'asc' }, { checkInTime: 'asc' }],
      include: {
        user: { select: { name: true, email: true } },
        project: { select: { name: true, projectNumber: true } },
      },
    });

    if (records.length === 0) continue;

    const header = 'Date,Employee,Email,Project,Shift,Check-In,Check-Out,Hours,Status';
    const rows = records.map((r) =>
      [
        r.attendanceDate.toISOString().slice(0, 10),
        csvEscape(r.user.name),
        csvEscape(r.user.email),
        csvEscape(`${r.project.name} (${r.project.projectNumber})`),
        r.shiftCode,
        r.checkInTime.toISOString(),
        r.checkOutTime ? r.checkOutTime.toISOString() : 'Pending',
        Number(r.workHours).toFixed(2),
        r.status,
      ].join(','),
    );

    const csvBody = Buffer.from([header, ...rows].join('\n'), 'utf8');
    const objectKey = buildAppObjectKey(
      'attendance-reports',
      org.id,
      undefined,
      `attendance-${monthLabel}.csv`,
    );

    // Upload-before-audit ordering: abort if upload fails so AuditLog never misreports success
    await storage.putObject({
      key: objectKey,
      body: csvBody,
      contentType: 'text/csv; charset=utf-8',
      contentLength: csvBody.length,
    });

    const recipients = await prisma.userRole.findMany({
      where: {
        organisationId: org.id,
        role: { code: { in: ['ORGANISATION_SUPER_ADMIN', 'ORG_SUPER_ADMIN', 'ADMIN'] } },
      },
      include: { user: { select: { id: true, email: true } } },
    });

    const recipientEmails = Array.from(new Set(recipients.map((r) => r.user.email)));

    await prisma.auditLog.create({
      data: {
        organisationId: org.id,
        action: 'attendance.monthly_report_generated',
        resourceType: 'AttendanceReport',
        resourceId: monthLabel,
        metadataJson: {
          month: monthLabel,
          recordCount: records.length,
          objectKey,
          recipientEmails,
        },
      },
    });

    console.log(
      `[Worker] Generated monthly attendance report for ${org.name} (${monthLabel}): ${records.length} records -> ${objectKey}`,
    );
    generatedCount += 1;
  }

  return generatedCount;
}

export async function purgeExpiredPendingSelfies(
  prisma: PrismaClient = workerPrisma,
  batchSize = 100,
): Promise<number> {
  let totalExpired = 0;

  while (true) {
    const expiredCount = await prisma.$transaction(async (tx) => {
      const expired = await tx.$queryRawUnsafe<
        Array<{ id: string; organisationId: string; objectKey: string }>
      >(
        `
        WITH expired AS (
          SELECT "id"
          FROM "pending_selfie_uploads"
          WHERE "status" = 'PENDING'
            AND "expires_at" <= NOW()
          ORDER BY "expires_at" ASC
          LIMIT $1
          FOR UPDATE SKIP LOCKED
        )
        UPDATE "pending_selfie_uploads" p
        SET "status" = 'EXPIRED'
        FROM expired e
        WHERE p."id" = e."id"
        RETURNING
          p."id",
          p."organisation_id" AS "organisationId",
          p."object_key" AS "objectKey";
        `.trim(),
        batchSize,
      );

      for (const row of expired) {
        await enqueueStorageDeletion(tx, row.organisationId, row.objectKey);
      }
      return expired.length;
    });

    totalExpired += expiredCount;
    if (expiredCount < batchSize) break;
  }

  return totalExpired;
}

export async function purgeExpiredAttendanceSelfies(
  now = new Date(),
  prisma: PrismaClient = workerPrisma,
  batchSize = 100,
): Promise<number> {
  const orgs = await prisma.organisation.findMany({ where: { status: 'ACTIVE' } });
  let totalPurged = 0;

  for (const org of orgs) {
    const config = await prisma.organisationAttendanceConfig.findUnique({
      where: { organisationId: org.id },
    });
    const retentionDays = config?.selfieRetentionDays ?? 45;
    const cutoff = new Date(now.getTime() - retentionDays * 86400000);

    while (true) {
      const batchPurged = await prisma.$transaction(async (tx) => {
        const claimed = await tx.$queryRawUnsafe<
          Array<{ id: string; checkInSelfieKey: string | null; checkOutSelfieKey: string | null }>
        >(
          `
          SELECT
            "id",
            "check_in_selfie_key" AS "checkInSelfieKey",
            "check_out_selfie_key" AS "checkOutSelfieKey"
          FROM "attendance_records"
          WHERE "organisation_id" = $1::uuid
            AND "attendance_date" < $2
            AND ("check_in_selfie_key" IS NOT NULL OR "check_out_selfie_key" IS NOT NULL)
          ORDER BY "attendance_date" ASC
          LIMIT $3
          FOR UPDATE SKIP LOCKED;
          `.trim(),
          org.id,
          cutoff,
          batchSize,
        );

        if (claimed.length === 0) return 0;

        const claimedIds = claimed.map((r) => r.id);

        for (const rec of claimed) {
          for (const rawKey of [rec.checkInSelfieKey, rec.checkOutSelfieKey]) {
            if (!rawKey) continue;
            const safeName = path.basename(rawKey);
            const fullKey = validateAppObjectKey(
              `attendance-selfies/${org.id}/${safeName}`,
              org.id,
            );
            await enqueueStorageDeletion(tx, org.id, fullKey);
          }
        }

        // Preserve AttendanceRecord rows, timestamps, work hours & status; clear only selfie keys
        await tx.attendanceRecord.updateMany({
          where: { id: { in: claimedIds } },
          data: { checkInSelfieKey: null, checkOutSelfieKey: null },
        });

        // Prune linked CONSUMED tracking rows only after deletion jobs are safely queued
        await tx.pendingSelfieUpload.deleteMany({
          where: {
            organisationId: org.id,
            attendanceRecordId: { in: claimedIds },
            status: 'CONSUMED',
          },
        });

        await tx.auditLog.create({
          data: {
            organisationId: org.id,
            action: 'attendance.selfies_purged',
            resourceType: 'AttendanceRecord',
            metadataJson: {
              purgedRecords: claimed.length,
              retentionDays,
              cutoffDate: cutoff.toISOString(),
            },
          },
        });

        return claimed.length;
      });

      totalPurged += batchPurged;
      if (batchPurged < batchSize) break;
    }

    // Prune EXPIRED tracking rows past retention window that no longer have active outbox jobs
    await prisma.$executeRawUnsafe(
      `
      DELETE FROM "pending_selfie_uploads" p
      WHERE p."organisation_id" = $1::uuid
        AND p."status" = 'EXPIRED'
        AND p."expires_at" < $2
        AND NOT EXISTS (
          SELECT 1
          FROM "storage_deletion_outbox" o
          WHERE o."object_key" = p."object_key"
            AND o."status" IN ('PENDING', 'PROCESSING')
        );
      `.trim(),
      org.id,
      cutoff,
    );
  }

  return totalPurged;
}
