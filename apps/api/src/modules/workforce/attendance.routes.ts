import { Router, type Request, type Response } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { prisma } from '../../database/prisma.js';
import { requireAuth, requirePermission } from '../../common/middleware/auth.middleware.js';
import { validateRequest } from '../../common/middleware/validate.js';
import { NotFoundError, BadRequestError, ForbiddenError } from '../../common/errors/app-error.js';
import { recordAuditEvent } from '../../common/audit/audit.service.js';
import { Prisma } from '@prisma/client';
import {
  CheckInSchema,
  CheckOutSchema,
  CorrectAttendanceSchema,
} from './workforce.schemas.js';
import {
  asyncHandler,
  calculateWorkHours,
  getOrganisationAttendanceConfig,
} from './workforce.service.js';

export const attendanceRoutes = Router();

const SELFIE_ROOT = path.resolve(process.cwd(), 'uploads', 'attendance-selfies');
const MAX_SELFIE_BYTES = 5 * 1024 * 1024; // 5 MB

attendanceRoutes.post(
  '/selfie',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { imageDataUrl } = req.body as { imageDataUrl?: string };
    if (!imageDataUrl || typeof imageDataUrl !== 'string') {
      throw new BadRequestError('imageDataUrl is required');
    }
    const match = imageDataUrl.match(/^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      throw new BadRequestError('Invalid selfie format. Only JPEG and PNG are supported.');
    }
    const mime = match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > MAX_SELFIE_BYTES) {
      throw new BadRequestError('Selfie exceeds 5 MB limit');
    }

    const ext = mime === 'image/png' ? 'png' : 'jpg';
    const fileName = `${crypto.randomUUID()}.${ext}`;
    const orgDir = path.join(SELFIE_ROOT, organisationId);
    await fs.mkdir(orgDir, { recursive: true });
    await fs.writeFile(path.join(orgDir, fileName), buffer);

    res.status(201).json({ data: { selfieKey: fileName }, meta: { requestId: req.id } });
  }),
);

attendanceRoutes.get(
  '/:id/selfie/:type',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const { id, type } = req.params;

    const record = await prisma.attendanceRecord.findFirst({ where: { id, organisationId } });
    if (!record) throw new NotFoundError('Attendance record not found');

    const canViewTeam = (req.auth!.permissions || []).includes('attendance.view_team');
    if (record.userId !== userId && !canViewTeam) {
      throw new ForbiddenError('Not authorised to view this attendance selfie');
    }

    const key = type === 'out' ? record.checkOutSelfieKey : record.checkInSelfieKey;
    if (!key) throw new NotFoundError('Selfie not found for this record');

    const safeName = path.basename(key);
    const filePath = path.join(SELFIE_ROOT, organisationId, safeName);
    try {
      const data = await fs.readFile(filePath);
      res.setHeader('Content-Type', safeName.endsWith('.png') ? 'image/png' : 'image/jpeg');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.status(200).send(data);
    } catch {
      throw new NotFoundError('Selfie image file not found');
    }
  }),
);

attendanceRoutes.post(
  '/check-in',
  requireAuth,
  requirePermission('attendance.check_in'),
  validateRequest({ body: CheckInSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const { projectId, shiftCode, selfieKey, latitude, longitude, accuracyMeters } = req.body;

    // 1. Check active site assignment unless user has attendance.manage override
    const hasManage = (req.auth!.permissions || []).includes('attendance.manage');
    if (!hasManage) {
      const assignment = await prisma.siteWorkforceAssignment.findFirst({
        where: { organisationId, projectId, userId, isActive: true },
      });
      if (!assignment) {
        throw new ForbiddenError('You do not have an active site assignment for this project');
      }
    }

    // 2. Prevent duplicate open punch
    const openPunch = await prisma.attendanceRecord.findFirst({
      where: { organisationId, userId, checkOutTime: null },
    });
    if (openPunch) {
      throw new BadRequestError('You already have an active open check-in. Please check out first.');
    }

    const now = new Date();
    const attendanceDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    // Compute shiftSequence for multiple shifts on same day
    const sameDayCount = await prisma.attendanceRecord.count({
      where: { organisationId, userId, attendanceDate, shiftCode },
    });

    const geofenceStatus =
      latitude !== null && latitude !== undefined && longitude !== null && longitude !== undefined
        ? 'VERIFIED'
        : 'NO_GPS';

    const record = await prisma.attendanceRecord.create({
      data: {
        organisationId,
        userId,
        projectId,
        attendanceDate,
        shiftCode,
        shiftSequence: sameDayCount + 1,
        checkInTime: now,
        checkInSelfieKey: selfieKey || null,
        checkInLat: latitude !== null && latitude !== undefined ? new Prisma.Decimal(latitude) : null,
        checkInLng: longitude !== null && longitude !== undefined ? new Prisma.Decimal(longitude) : null,
        checkInAccuracyMeters:
          accuracyMeters !== null && accuracyMeters !== undefined
            ? new Prisma.Decimal(accuracyMeters)
            : null,
        geofenceStatus,
        status: 'PRESENT',
      },
      include: {
        project: { select: { id: true, name: true, projectNumber: true } },
      },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'attendance.checked_in',
      resourceType: 'AttendanceRecord',
      resourceId: record.id,
      metadataJson: { description: `Checked in to ${record.project.name} (${shiftCode})` },
    });

    res.status(201).json({ data: record, meta: { requestId: req.id } });
  }),
);

attendanceRoutes.post(
  '/check-out',
  requireAuth,
  requirePermission('attendance.check_out'),
  validateRequest({ body: CheckOutSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const { selfieKey, latitude, longitude } = req.body;

    const openPunch = await prisma.attendanceRecord.findFirst({
      where: { organisationId, userId, checkOutTime: null },
      orderBy: { checkInTime: 'desc' },
    });
    if (!openPunch) {
      throw new BadRequestError('No open check-in found to check out from');
    }

    const now = new Date();
    const workHours = calculateWorkHours(openPunch.checkInTime, now);
    const config = await getOrganisationAttendanceConfig(organisationId);
    const status =
      Number(workHours) < Number(config.halfDayThresholdHours) ? 'HALF_DAY' : 'PRESENT';

    const updated = await prisma.attendanceRecord.update({
      where: { id: openPunch.id },
      data: {
        checkOutTime: now,
        checkOutSelfieKey: selfieKey || null,
        checkOutLat: latitude !== null && latitude !== undefined ? new Prisma.Decimal(latitude) : null,
        checkOutLng: longitude !== null && longitude !== undefined ? new Prisma.Decimal(longitude) : null,
        workHours,
        status,
      },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'attendance.checked_out',
      resourceType: 'AttendanceRecord',
      resourceId: updated.id,
      metadataJson: { description: `Checked out (${workHours} hrs, ${status})` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);

attendanceRoutes.get(
  '/my',
  requireAuth,
  requirePermission('attendance.view_own'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;

    const records = await prisma.attendanceRecord.findMany({
      where: { organisationId, userId },
      orderBy: { checkInTime: 'desc' },
      take: 60,
      include: {
        project: { select: { id: true, name: true, projectNumber: true } },
      },
    });

    res.status(200).json({ data: records, meta: { count: records.length, requestId: req.id } });
  }),
);

attendanceRoutes.get(
  '/team',
  requireAuth,
  requirePermission('attendance.view_team'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { projectId, date } = req.query;

    const where: Prisma.AttendanceRecordWhereInput = { organisationId };
    if (projectId) where.projectId = String(projectId);
    if (date) where.attendanceDate = new Date(String(date));

    const records = await prisma.attendanceRecord.findMany({
      where,
      orderBy: { checkInTime: 'desc' },
      take: 100,
      include: {
        user: { select: { id: true, name: true, email: true } },
        project: { select: { id: true, name: true, projectNumber: true } },
        corrections: { orderBy: { createdAt: 'desc' } },
      },
    });

    res.status(200).json({ data: records, meta: { count: records.length, requestId: req.id } });
  }),
);

attendanceRoutes.patch(
  '/:id/correct',
  requireAuth,
  requirePermission('attendance.manage'),
  validateRequest({ body: CorrectAttendanceSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const { id } = req.params;
    const { correctedCheckInTime, correctedCheckOutTime, reason } = req.body;

    const record = await prisma.attendanceRecord.findFirst({ where: { id, organisationId } });
    if (!record) throw new NotFoundError('Attendance record not found');

    const newIn = new Date(correctedCheckInTime);
    const newOut = correctedCheckOutTime ? new Date(correctedCheckOutTime) : record.checkOutTime;
    const workHours = newOut ? calculateWorkHours(newIn, newOut) : record.workHours;

    const updated = await prisma.$transaction(async (tx) => {
      await tx.attendanceCorrection.create({
        data: {
          organisationId,
          attendanceRecordId: id,
          originalCheckInTime: record.checkInTime,
          originalCheckOutTime: record.checkOutTime,
          correctedCheckInTime: newIn,
          correctedCheckOutTime: newOut,
          reason,
          correctedByUserId: userId,
          approvalStatus: 'APPROVED',
          approvedByUserId: userId,
        },
      });

      return tx.attendanceRecord.update({
        where: { id },
        data: { checkInTime: newIn, checkOutTime: newOut, workHours },
      });
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'attendance.corrected',
      resourceType: 'AttendanceRecord',
      resourceId: id,
      metadataJson: { description: `Corrected attendance record ${id}: ${reason}` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);

attendanceRoutes.get(
  '/summary/monthly',
  requireAuth,
  requirePermission('attendance.view_team'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const month = Number(req.query.month) || new Date().getUTCMonth() + 1;
    const year = Number(req.query.year) || new Date().getUTCFullYear();

    const startDate = new Date(Date.UTC(year, month - 1, 1));
    const endDate = new Date(Date.UTC(year, month, 0));

    const records = await prisma.attendanceRecord.findMany({
      where: {
        organisationId,
        attendanceDate: { gte: startDate, lte: endDate },
      },
      include: { user: { select: { id: true, name: true, email: true } } },
    });

    const summaryMap = new Map<string, any>();
    for (const r of records) {
      const existing = summaryMap.get(r.userId) || {
        userId: r.userId,
        userName: r.user.name,
        presentDays: 0,
        halfDays: 0,
        totalWorkHours: 0,
      };
      if (r.status === 'PRESENT') existing.presentDays += 1;
      if (r.status === 'HALF_DAY') existing.halfDays += 1;
      existing.totalWorkHours = Number(
        new Prisma.Decimal(existing.totalWorkHours).plus(r.workHours).toDecimalPlaces(2),
      );
      summaryMap.set(r.userId, existing);
    }

    res.status(200).json({
      data: Array.from(summaryMap.values()),
      meta: { month, year, requestId: req.id },
    });
  }),
);
