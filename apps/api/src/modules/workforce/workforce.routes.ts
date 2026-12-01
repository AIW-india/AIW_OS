import { Router, type Request, type Response } from 'express';
import { prisma } from '../../database/prisma.js';
import { requireAuth, requirePermission } from '../../common/middleware/auth.middleware.js';
import { validateRequest } from '../../common/middleware/validate.js';
import { NotFoundError, BadRequestError } from '../../common/errors/app-error.js';
import { recordAuditEvent } from '../../common/audit/audit.service.js';
import { Prisma } from '@prisma/client';
import {
  UpsertWorkforceProfileSchema,
  CreateSiteAssignmentSchema,
} from './workforce.schemas.js';
import { asyncHandler } from './workforce.service.js';

export const workforceRoutes = Router();

workforceRoutes.get(
  '/profiles',
  requireAuth,
  requirePermission('workforce.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { workerType, status } = req.query;

    const where: Prisma.WorkforceProfileWhereInput = { organisationId };
    if (workerType) where.workerType = String(workerType);
    if (status) where.status = String(status);

    const profiles = await prisma.workforceProfile.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, email: true, status: true } },
        vendor: { select: { id: true, name: true, vendorNumber: true } },
      },
    });

    res.status(200).json({ data: profiles, meta: { count: profiles.length, requestId: req.id } });
  }),
);

workforceRoutes.put(
  '/profiles/:userId',
  requireAuth,
  requirePermission('workforce.update'),
  validateRequest({ body: UpsertWorkforceProfileSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { userId } = req.params;
    const { workerType, vendorId, tradeSkill, employeeCode, emergencyContact, status } = req.body;

    const user = await prisma.user.findFirst({ where: { id: userId, organisationId } });
    if (!user) throw new NotFoundError('User not found in organisation');

    if (workerType === 'CONTRACTOR_WORKER' && vendorId) {
      const vendor = await prisma.vendor.findFirst({ where: { id: vendorId, organisationId } });
      if (!vendor) throw new NotFoundError('Contractor vendor not found');
    }

    const profile = await prisma.workforceProfile.upsert({
      where: { userId },
      create: {
        organisationId,
        userId,
        workerType,
        vendorId: vendorId || null,
        tradeSkill,
        employeeCode,
        emergencyContact,
        status,
      },
      update: {
        workerType,
        vendorId: vendorId || null,
        tradeSkill,
        employeeCode,
        emergencyContact,
        status,
      },
    });

    if (status !== 'ACTIVE') {
      await prisma.siteWorkforceAssignment.updateMany({
        where: { organisationId, userId, isActive: true },
        data: { isActive: false, assignedTo: new Date() },
      });
    }

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'workforce.profile_updated',
      resourceType: 'WorkforceProfile',
      resourceId: profile.id,
      metadataJson: { description: `Updated workforce profile for ${user.name} (${workerType}, ${status})` },
    });

    res.status(200).json({ data: profile, meta: { requestId: req.id } });
  }),
);

workforceRoutes.get(
  '/assignments',
  requireAuth,
  requirePermission('workforce.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { projectId, userId, activeOnly } = req.query;

    const where: Prisma.SiteWorkforceAssignmentWhereInput = { organisationId };
    if (projectId) where.projectId = String(projectId);
    if (userId) where.userId = String(userId);
    if (activeOnly === 'true') where.isActive = true;

    const assignments = await prisma.siteWorkforceAssignment.findMany({
      where,
      orderBy: { assignedFrom: 'desc' },
      include: {
        project: { select: { id: true, name: true, projectNumber: true } },
        user: { select: { id: true, name: true, email: true } },
      },
    });

    res.status(200).json({ data: assignments, meta: { count: assignments.length, requestId: req.id } });
  }),
);

workforceRoutes.post(
  '/assignments',
  requireAuth,
  requirePermission('workforce.update'),
  validateRequest({ body: CreateSiteAssignmentSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { projectId, userId, shiftCode } = req.body;

    const [project, user] = await Promise.all([
      prisma.project.findFirst({ where: { id: projectId, organisationId } }),
      prisma.user.findFirst({ where: { id: userId, organisationId } }),
    ]);
    if (!project) throw new NotFoundError('Project not found');
    if (!user) throw new NotFoundError('User not found');

    const existingActive = await prisma.siteWorkforceAssignment.findFirst({
      where: { organisationId, projectId, userId, isActive: true },
    });
    if (existingActive) {
      throw new BadRequestError('Worker already has an active assignment on this project');
    }

    const assignment = await prisma.siteWorkforceAssignment.create({
      data: {
        organisationId,
        projectId,
        userId,
        shiftCode,
        isActive: true,
      },
      include: {
        project: { select: { id: true, name: true, projectNumber: true } },
        user: { select: { id: true, name: true, email: true } },
      },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'workforce.site_assigned',
      resourceType: 'SiteWorkforceAssignment',
      resourceId: assignment.id,
      metadataJson: { description: `Assigned ${user.name} to ${project.name} (${shiftCode})` },
    });

    res.status(201).json({ data: assignment, meta: { requestId: req.id } });
  }),
);

workforceRoutes.patch(
  '/assignments/:id/end',
  requireAuth,
  requirePermission('workforce.update'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const existing = await prisma.siteWorkforceAssignment.findFirst({
      where: { id, organisationId },
    });
    if (!existing) throw new NotFoundError('Site assignment not found');

    const updated = await prisma.siteWorkforceAssignment.update({
      where: { id },
      data: { isActive: false, assignedTo: new Date() },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);
