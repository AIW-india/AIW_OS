import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const SELFIE_ROOT = path.resolve(process.cwd(), 'uploads', 'attendance-selfies');
const REPORT_ROOT = path.resolve(process.cwd(), 'uploads', 'attendance-reports');

function csvEscape(val: string | number | null | undefined): string {
  const s = String(val ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function generateMonthlyAttendanceReports(referenceDate = new Date()): Promise<number> {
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

    const orgReportDir = path.join(REPORT_ROOT, org.id);
    await fs.mkdir(orgReportDir, { recursive: true });
    const reportPath = path.join(orgReportDir, `attendance-${monthLabel}.csv`);
    await fs.writeFile(reportPath, [header, ...rows].join('\n'), 'utf8');

    const recipients = await prisma.userRole.findMany({
      where: {
        organisationId: org.id,
        role: { code: { in: ['ORG_SUPER_ADMIN', 'ADMIN'] } },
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
          reportPath,
          recipientEmails,
        },
      },
    });

    console.log(
      `[Worker] Generated monthly attendance report for ${org.name} (${monthLabel}): ${records.length} records -> ${recipientEmails.join(', ')}`,
    );
    generatedCount += 1;
  }

  return generatedCount;
}

export async function purgeExpiredAttendanceSelfies(now = new Date()): Promise<number> {
  const orgs = await prisma.organisation.findMany({ where: { status: 'ACTIVE' } });
  let totalPurged = 0;

  for (const org of orgs) {
    const config = await prisma.organisationAttendanceConfig.findUnique({
      where: { organisationId: org.id },
    });
    const retentionDays = config?.selfieRetentionDays ?? 45;
    const cutoff = new Date(now.getTime() - retentionDays * 86400000);

    const expired = await prisma.attendanceRecord.findMany({
      where: {
        organisationId: org.id,
        attendanceDate: { lt: cutoff },
        OR: [{ checkInSelfieKey: { not: null } }, { checkOutSelfieKey: { not: null } }],
      },
      select: { id: true, checkInSelfieKey: true, checkOutSelfieKey: true },
    });

    if (expired.length === 0) continue;

    for (const rec of expired) {
      for (const key of [rec.checkInSelfieKey, rec.checkOutSelfieKey]) {
        if (!key) continue;
        const filePath = path.join(SELFIE_ROOT, org.id, path.basename(key));
        await fs.unlink(filePath).catch(() => {});
      }
    }

    await prisma.attendanceRecord.updateMany({
      where: { id: { in: expired.map((e) => e.id) } },
      data: { checkInSelfieKey: null, checkOutSelfieKey: null },
    });

    await prisma.auditLog.create({
      data: {
        organisationId: org.id,
        action: 'attendance.selfies_purged',
        resourceType: 'AttendanceRecord',
        metadataJson: {
          purgedRecords: expired.length,
          retentionDays,
          cutoffDate: cutoff.toISOString(),
        },
      },
    });

    totalPurged += expired.length;
    console.log(
      `[Worker] Purged ${expired.length} expired attendance selfie record(s) for ${org.name} (retention: ${retentionDays}d)`,
    );
  }

  return totalPurged;
}
