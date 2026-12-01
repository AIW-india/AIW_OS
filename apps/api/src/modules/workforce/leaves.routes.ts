import { Router, type Request, type Response } from 'express';
import { prisma } from '../../database/prisma.js';
import { requireAuth, requirePermission } from '../../common/middleware/auth.middleware.js';
import { validateRequest } from '../../common/middleware/validate.js';
import { NotFoundError, BadRequestError, ForbiddenError } from '../../common/errors/app-error.js';
import { recordAuditEvent } from '../../common/audit/audit.service.js';
import { Prisma } from '@prisma/client';
import { CreateLeaveRequestSchema } from './workforce.schemas.js';
import { asyncHandler } from './workforce.service.js';

export const leaveRoutes = Router();

leaveRoutes.get(
  '/leave-types',
  requireAuth,
  requirePermission('attendance.view_own'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    let types = await prisma.leaveType.findMany({
      where: { organisationId, isActive: true },
      orderBy: { name: 'asc' },
    });

    if (types.length === 0) {
      await prisma.leaveType.createMany({
        data: [
          { organisationId, name: 'Casual Leave', code: 'CL', annualQuotaDays: 12, isPaid: true },
          { organisationId, name: 'Sick Leave', code: 'SL', annualQuotaDays: 10, isPaid: true },
          { organisationId, name: 'Earned Leave', code: 'EL', annualQuotaDays: 15, maxCarryForwardDays: 15, isPaid: true },
          { organisationId, name: 'Unpaid Leave', code: 'LWP', annualQuotaDays: 365, isPaid: false },
        ],
        skipDuplicates: true,
      });
      types = await prisma.leaveType.findMany({
        where: { organisationId, isActive: true },
        orderBy: { name: 'asc' },
      });
    }

    res.status(200).json({ data: types, meta: { requestId: req.id } });
  }),
);

leaveRoutes.get(
  '/leaves',
  requireAuth,
  requirePermission('attendance.view_own'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const canViewTeam = (req.auth!.permissions || []).includes('attendance.view_team');
    const scope = req.query.scope;

    const where: Prisma.LeaveRequestWhereInput = { organisationId };
    if (!canViewTeam || scope !== 'team') {
      where.userId = userId;
    }

    const leaves = await prisma.leaveRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, email: true } },
        leaveType: { select: { id: true, name: true, code: true, isPaid: true } },
        approvedBy: { select: { id: true, name: true } },
      },
    });

    res.status(200).json({ data: leaves, meta: { count: leaves.length, requestId: req.id } });
  }),
);

leaveRoutes.post(
  '/leaves',
  requireAuth,
  requirePermission('attendance.leave.apply'),
  validateRequest({ body: CreateLeaveRequestSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const { leaveTypeId, startDate, endDate, isHalfDay, halfDaySession, reason } = req.body;

    const leaveType = await prisma.leaveType.findFirst({
      where: { id: leaveTypeId, organisationId, isActive: true },
    });
    if (!leaveType) throw new NotFoundError('Leave type not found');

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (end < start) throw new BadRequestError('End date cannot be before start date');

    // Overlap detection
    const overlapping = await prisma.leaveRequest.findFirst({
      where: {
        organisationId,
        userId,
        status: { in: ['SUBMITTED', 'APPROVED'] },
        startDate: { lte: end },
        endDate: { gte: start },
      },
    });
    if (overlapping) {
      throw new BadRequestError('Overlapping leave request already exists for these dates');
    }

    const diffDays = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
    const totalDays = isHalfDay ? 0.5 : diffDays;

    const leave = await prisma.leaveRequest.create({
      data: {
        organisationId,
        userId,
        leaveTypeId,
        startDate: start,
        endDate: end,
        totalDays: new Prisma.Decimal(totalDays),
        isHalfDay,
        halfDaySession: isHalfDay ? halfDaySession || 'FIRST_HALF' : null,
        reason,
        status: 'SUBMITTED',
      },
      include: { leaveType: true },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'attendance.leave_applied',
      resourceType: 'LeaveRequest',
      resourceId: leave.id,
      metadataJson: { description: `Applied for ${totalDays} day(s) of ${leaveType.name}` },
    });

    res.status(201).json({ data: leave, meta: { requestId: req.id } });
  }),
);

leaveRoutes.post(
  '/leaves/:id/approve',
  requireAuth,
  requirePermission('attendance.leave.approve'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const approverId = req.auth!.userId;
    const { id } = req.params;

    const leave = await prisma.leaveRequest.findFirst({
      where: { id, organisationId },
      include: { leaveType: true },
    });
    if (!leave) throw new NotFoundError('Leave request not found');
    if (leave.status !== 'SUBMITTED') {
      throw new BadRequestError(`Cannot approve leave in ${leave.status} status`);
    }
    if (leave.userId === approverId) {
      throw new ForbiddenError('Separation of duties: cannot approve your own leave request');
    }

    const year = leave.startDate.getUTCFullYear();

    const updated = await prisma.$transaction(async (tx) => {
      const claimed = await tx.leaveRequest.updateMany({
        where: { id, organisationId, status: 'SUBMITTED' },
        data: { status: 'APPROVED', approvedByUserId: approverId, approvedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new BadRequestError('Leave request is no longer in SUBMITTED status');
      }

      let balance = await tx.leaveBalance.findUnique({
        where: {
          organisationId_userId_leaveTypeId_year: {
            organisationId,
            userId: leave.userId,
            leaveTypeId: leave.leaveTypeId,
            year,
          },
        },
      });

      if (!balance) {
        balance = await tx.leaveBalance.create({
          data: {
            organisationId,
            userId: leave.userId,
            leaveTypeId: leave.leaveTypeId,
            year,
            allocatedDays: leave.leaveType.annualQuotaDays,
            usedDays: new Prisma.Decimal(0),
            remainingDays: leave.leaveType.annualQuotaDays,
          },
        });
      }

      const newUsed = new Prisma.Decimal(balance.usedDays).plus(leave.totalDays);
      const newRemaining = new Prisma.Decimal(balance.allocatedDays)
        .plus(balance.carriedForwardDays)
        .minus(newUsed);

      if (leave.leaveType.isPaid && newRemaining.lt(0)) {
        throw new BadRequestError('Insufficient leave balance for this paid leave request');
      }

      await tx.leaveBalance.update({
        where: { id: balance.id },
        data: { usedDays: newUsed, remainingDays: newRemaining },
      });

      return tx.leaveRequest.findUniqueOrThrow({ where: { id } });
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: approverId,
      action: 'attendance.leave_approved',
      resourceType: 'LeaveRequest',
      resourceId: id,
      metadataJson: { description: `Approved leave request ${id}` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);

leaveRoutes.post(
  '/leaves/:id/reject',
  requireAuth,
  requirePermission('attendance.leave.approve'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const approverId = req.auth!.userId;
    const { id } = req.params;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : undefined;

    const leave = await prisma.leaveRequest.findFirst({ where: { id, organisationId } });
    if (!leave) throw new NotFoundError('Leave request not found');
    if (leave.status !== 'SUBMITTED') {
      throw new BadRequestError(`Cannot reject leave in ${leave.status} status`);
    }
    if (leave.userId === approverId) {
      throw new ForbiddenError('Separation of duties: cannot reject your own leave request');
    }

    const updated = await prisma.leaveRequest.update({
      where: { id },
      data: {
        status: 'REJECTED',
        approvedByUserId: approverId,
        approvedAt: new Date(),
        rejectionReason: reason || 'Rejected by approver',
      },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: approverId,
      action: 'attendance.leave_rejected',
      resourceType: 'LeaveRequest',
      resourceId: id,
      metadataJson: { description: `Rejected leave request ${id}` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);

leaveRoutes.post(
  '/leaves/:id/cancel',
  requireAuth,
  requirePermission('attendance.leave.apply'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const { id } = req.params;

    const leave = await prisma.leaveRequest.findFirst({ where: { id, organisationId } });
    if (!leave) throw new NotFoundError('Leave request not found');
    if (leave.userId !== userId) {
      throw new ForbiddenError('Cannot cancel another user leave request');
    }
    if (!['SUBMITTED', 'APPROVED'].includes(leave.status)) {
      throw new BadRequestError(`Cannot cancel leave in ${leave.status} status`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (leave.status === 'APPROVED') {
        const year = leave.startDate.getUTCFullYear();
        const balance = await tx.leaveBalance.findUnique({
          where: {
            organisationId_userId_leaveTypeId_year: {
              organisationId,
              userId: leave.userId,
              leaveTypeId: leave.leaveTypeId,
              year,
            },
          },
        });
        if (balance) {
          const newUsed = Prisma.Decimal.max(
            new Prisma.Decimal(0),
            new Prisma.Decimal(balance.usedDays).minus(leave.totalDays),
          );
          const newRemaining = new Prisma.Decimal(balance.allocatedDays)
            .plus(balance.carriedForwardDays)
            .minus(newUsed);
          await tx.leaveBalance.update({
            where: { id: balance.id },
            data: { usedDays: newUsed, remainingDays: newRemaining },
          });
        }
      }

      return tx.leaveRequest.update({
        where: { id },
        data: { status: 'CANCELLED', cancelledAt: new Date() },
      });
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);

leaveRoutes.post(
  '/leaves/:id/reject',
  requireAuth,
  requirePermission('attendance.leave.approve'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const approverId = req.auth!.userId;
    const { id } = req.params;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : undefined;

    const leave = await prisma.leaveRequest.findFirst({ where: { id, organisationId } });
    if (!leave) throw new NotFoundError('Leave request not found');
    if (leave.status !== 'SUBMITTED') {
      throw new BadRequestError(`Cannot reject leave in ${leave.status} status`);
    }
    if (leave.userId === approverId) {
      throw new ForbiddenError('Separation of duties: cannot reject your own leave request');
    }

    const updated = await prisma.leaveRequest.update({
      where: { id },
      data: {
        status: 'REJECTED',
        approvedByUserId: approverId,
        approvedAt: new Date(),
        rejectionReason: reason || 'Rejected by approver',
      },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: approverId,
      action: 'attendance.leave_rejected',
      resourceType: 'LeaveRequest',
      resourceId: id,
      metadataJson: { description: `Rejected leave request ${id}` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);
