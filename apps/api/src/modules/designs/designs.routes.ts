import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import {
  requireAuth,
  requireOrganisation,
  requirePermission,
} from '../../common/middleware/auth.middleware.js';
import { validateRequest } from '../../common/middleware/validate.js';
import { NotFoundError, ForbiddenError, BadRequestError } from '../../common/errors/app-error.js';
import { recordAuditEvent } from '../../common/audit/audit.service.js';
import { checkDesignAccess } from './design-scope.js';
import { checkProjectAccess } from '../projects/project-scope.js';
import designVersionsRouter from './design-versions.routes.js';
import designCommentsRouter from './design-comments.routes.js';
import designFilesRouter from './design-files.routes.js';

const router = Router();

// Sub-routers
router.use('/versions', designVersionsRouter);
router.use('/comments', designCommentsRouter);
router.use('/files', designFilesRouter);

const DESIGN_CATEGORIES = [
  'ARCHITECTURAL',
  'INTERIOR',
  'FLOOR_PLANS',
  'ELECTRICAL',
  'PLUMBING',
  'CEILING',
  'ELEVATIONS',
  'SECTIONS',
  'FURNITURE',
  'MATERIAL_FINISH',
  'VISUALISATIONS_3D',
  'CONSTRUCTION_DRAWINGS',
] as const;

const CreateDesignPackageSchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().min(2).max(200),
  description: z.string().max(2000).optional(),
  category: z.enum(DESIGN_CATEGORIES),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  assignedDesignerId: z.string().uuid().optional(),
  startDate: z.string().datetime().optional(),
  dueDate: z.string().datetime().optional(),
  initialVersionTitle: z.string().min(2).max(200).optional().default('V1 Initial Draft'),
});

const UpdateDesignPackageSchema = z.object({
  title: z.string().min(2).max(200).optional(),
  description: z.string().max(2000).optional(),
  category: z.enum(DESIGN_CATEGORIES).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  assignedDesignerId: z.string().uuid().nullable().optional(),
  startDate: z.string().datetime().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
});

const AssignDesignerSchema = z.object({
  assignedDesignerId: z.string().uuid(),
});

// ------------------------------------------------------------------------------
// ELIGIBLE DESIGNERS DIRECTORY (Scoped to designs.view or designs.create)
// ------------------------------------------------------------------------------
router.get(
  '/meta/designers',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.view'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;

      // Retrieve users who belong to the organisation and have designer or architecture roles
      // or active user accounts suitable for design assignment
      const designers = await prisma.user.findMany({
        where: {
          organisationId: orgId,
          status: 'ACTIVE',
          userRoles: {
            some: {
              role: {
                code: {
                  in: [
                    'ARCHITECT_INTERIOR_DESIGNER',
                    'ORGANISATION_SUPER_ADMIN',
                    'ADMIN',
                    'PROJECT_MANAGER',
                  ],
                },
              },
            },
          },
        },
        select: {
          id: true,
          name: true,
          email: true,
        },
        orderBy: { name: 'asc' },
      });

      res.status(200).json({ data: designers, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// ------------------------------------------------------------------------------
// DASHBOARD METRICS
// ------------------------------------------------------------------------------
router.get(
  '/dashboard/metrics',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.view'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];

      const isSuperAdminOrHasViewAll =
        permissions.includes('projects.view_all') ||
        permissions.includes('organisation.manage');

      // Scoping: If user is designer or PM without view_all, filter to permitted packages
      const baseWhere: any = { organisationId: orgId };
      if (!isSuperAdminOrHasViewAll) {
        baseWhere.OR = [
          { assignedDesignerId: userId },
          { project: { projectManagerId: userId } },
          { project: { memberships: { some: { userId, status: 'ACTIVE' } } } },
        ];
      }

      const allPackages = await prisma.designPackage.findMany({
        where: baseWhere,
        include: {
          versions: {
            where: { isCurrent: true },
            select: {
              id: true,
              versionNumber: true,
              internalReviewStatus: true,
              clientApprovalStatus: true,
            },
          },
          project: {
            select: { id: true, name: true, projectNumber: true },
          },
          assignedDesigner: {
            select: { id: true, name: true, email: true },
          },
        },
      });

      const now = new Date();
      let totalActive = 0;
      let awaitingInternalReview = 0;
      let awaitingOwnerApproval = 0;
      let awaitingClientApproval = 0;
      let revisionRequested = 0;
      let approved = 0;
      let overdueDeliverables = 0;

      for (const pkg of allPackages) {
        if (pkg.status !== 'CANCELLED' && pkg.status !== 'CLIENT_APPROVED') {
          totalActive++;
        }

        if (pkg.dueDate && new Date(pkg.dueDate) < now && pkg.status !== 'CLIENT_APPROVED') {
          overdueDeliverables++;
        }

        const currentVer = pkg.versions[0];
        if (currentVer) {
          if (
            currentVer.internalReviewStatus === 'SUBMITTED' ||
            currentVer.internalReviewStatus === 'UNDER_REVIEW'
          ) {
            awaitingInternalReview++;
            awaitingOwnerApproval++;
          }
          if (
            currentVer.internalReviewStatus === 'APPROVED' &&
            currentVer.clientApprovalStatus === 'PENDING'
          ) {
            awaitingClientApproval++;
          }
          if (
            currentVer.internalReviewStatus === 'REVISION_REQUESTED' ||
            currentVer.clientApprovalStatus === 'REVISION_REQUESTED'
          ) {
            revisionRequested++;
          }
          if (
            currentVer.internalReviewStatus === 'APPROVED' &&
            currentVer.clientApprovalStatus === 'APPROVED'
          ) {
            approved++;
          }
        }
      }

      // Recent activities
      const recentActivities = await prisma.designActivity.findMany({
        where: { organisationId: orgId },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          actor: { select: { id: true, name: true } },
          designPackage: { select: { id: true, packageNumber: true, title: true } },
        },
      });

      res.status(200).json({
        data: {
          metrics: {
            totalActive,
            awaitingInternalReview,
            awaitingOwnerApproval,
            awaitingClientApproval,
            revisionRequested,
            approved,
            overdueDeliverables,
          },
          recentActivities,
        },
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ------------------------------------------------------------------------------
// LIST DESIGN PACKAGES
// ------------------------------------------------------------------------------
router.get(
  '/',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.view'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];

      const { projectId, designerId, category, status, search } = req.query;

      const isSuperAdminOrHasViewAll =
        permissions.includes('projects.view_all') ||
        permissions.includes('organisation.manage');

      const where: any = { organisationId: orgId };

      if (!isSuperAdminOrHasViewAll) {
        where.OR = [
          { assignedDesignerId: userId },
          { project: { projectManagerId: userId } },
          { project: { memberships: { some: { userId, status: 'ACTIVE' } } } },
        ];
      }

      if (projectId && typeof projectId === 'string') {
        where.projectId = projectId;
      }
      if (designerId && typeof designerId === 'string') {
        where.assignedDesignerId = designerId;
      }
      if (category && typeof category === 'string') {
        where.category = category;
      }
      if (status && typeof status === 'string') {
        where.status = status;
      }
      if (search && typeof search === 'string') {
        where.AND = [
          {
            OR: [
              { title: { contains: search, mode: 'insensitive' } },
              { packageNumber: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
            ],
          },
        ];
      }

      const packages = await prisma.designPackage.findMany({
        where,
        include: {
          project: { select: { id: true, name: true, projectNumber: true, customerId: true } },
          assignedDesigner: { select: { id: true, name: true, email: true } },
          createdBy: { select: { id: true, name: true } },
          versions: {
            where: { isCurrent: true },
            include: {
              attachments: true,
              reviews: { orderBy: { decidedAt: 'desc' }, take: 1 },
              clientApprovals: { orderBy: { approvalDate: 'desc' }, take: 1 },
            },
          },
          _count: { select: { versions: true, comments: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.status(200).json({ data: packages, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// ------------------------------------------------------------------------------
// CREATE DESIGN PACKAGE
// ------------------------------------------------------------------------------
router.post(
  '/',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.create'),
  validateRequest({ body: CreateDesignPackageSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];
      const body = req.body;

      // Validate project access
      const projectScope = await checkProjectAccess(
        orgId,
        body.projectId,
        userId,
        permissions,
      );
      if (!projectScope.hasAccess) {
        throw new ForbiddenError('Not authorised to create design packages for this project.');
      }

      // Generate next package number (e.g. DSG-00001)
      const count = await prisma.designPackage.count({ where: { organisationId: orgId } });
      const packageNumber = `DSG-${String(count + 1).padStart(5, '0')}`;

      const created = await prisma.$transaction(async (tx) => {
        const pkg = await tx.designPackage.create({
          data: {
            organisationId: orgId,
            projectId: body.projectId,
            packageNumber,
            title: body.title,
            description: body.description ?? null,
            category: body.category,
            priority: body.priority,
            assignedDesignerId: body.assignedDesignerId ?? null,
            createdByUserId: userId,
            startDate: body.startDate ? new Date(body.startDate) : null,
            dueDate: body.dueDate ? new Date(body.dueDate) : null,
            status: 'DRAFT',
            isExecutionReady: false,
          },
        });

        // Automatically create Version 1 (DRAFT)
        const v1 = await tx.designVersion.create({
          data: {
            organisationId: orgId,
            designPackageId: pkg.id,
            versionNumber: 1,
            title: body.initialVersionTitle || 'V1 Initial Draft',
            changelog: 'Initial version draft created.',
            internalReviewStatus: 'DRAFT',
            clientApprovalStatus: 'NOT_SUBMITTED',
            isCurrent: true,
            createdByUserId: userId,
          },
        });

        // Record Activity
        await tx.designActivity.create({
          data: {
            organisationId: orgId,
            designPackageId: pkg.id,
            actorUserId: userId,
            action: 'package.created',
            description: `Design package ${pkg.packageNumber} ("${pkg.title}") created with initial Version 1.`,
          },
        });

        return { pkg, v1 };
      });

      // Audit Log
      await recordAuditEvent({
        organisationId: orgId,
        actorUserId: userId,
        action: 'designs.package.created',
        resourceType: 'DesignPackage',
        resourceId: created.pkg.id,
        metadataJson: { packageNumber, title: body.title, projectId: body.projectId },
      });

      res.status(201).json({
        data: { ...created.pkg, currentVersion: created.v1 },
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ------------------------------------------------------------------------------
// GET DESIGN PACKAGE DETAILS
// ------------------------------------------------------------------------------
router.get(
  '/:id',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.view'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];

      const access = await checkDesignAccess(orgId, req.params.id, userId, permissions);
      if (!access.packageExists) throw new NotFoundError('Design package not found.');
      if (!access.hasAccess) throw new ForbiddenError('Not authorised to view this design package.');

      const pkg = await prisma.designPackage.findFirst({
        where: { id: req.params.id, organisationId: orgId },
        include: {
          project: {
            select: {
              id: true,
              name: true,
              projectNumber: true,
              projectManagerId: true,
              customer: { select: { id: true, name: true, email: true, phone: true } },
            },
          },
          assignedDesigner: { select: { id: true, name: true, email: true, phone: true } },
          createdBy: { select: { id: true, name: true } },
          versions: {
            orderBy: { versionNumber: 'desc' },
            include: {
              attachments: {
                include: { uploadedBy: { select: { id: true, name: true } } },
              },
              reviews: {
                orderBy: { decidedAt: 'desc' },
                include: { reviewer: { select: { id: true, name: true } } },
              },
              clientApprovals: {
                orderBy: { approvalDate: 'desc' },
                include: { recordedBy: { select: { id: true, name: true } } },
              },
              createdBy: { select: { id: true, name: true } },
              submittedBy: { select: { id: true, name: true } },
            },
          },
          activities: {
            orderBy: { createdAt: 'desc' },
            take: 25,
            include: { actor: { select: { id: true, name: true } } },
          },
        },
      });

      res.status(200).json({ data: pkg, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// ------------------------------------------------------------------------------
// UPDATE DESIGN PACKAGE
// ------------------------------------------------------------------------------
// ------------------------------------------------------------------------------
// UPDATE DESIGN PACKAGE (PATCH & PUT)
// ------------------------------------------------------------------------------
const updatePackageHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const permissions = req.auth!.permissions || [];
    const body = req.body;

    const access = await checkDesignAccess(orgId, req.params.id, userId, permissions);
    if (!access.packageExists) throw new NotFoundError('Design package not found.');
    if (!access.hasAccess) throw new ForbiddenError('Not authorised to update this design package.');

    const updated = await prisma.$transaction(async (tx) => {
      const pkg = await tx.designPackage.update({
        where: { id: req.params.id },
        data: {
          title: body.title,
          description: body.description,
          category: body.category,
          priority: body.priority,
          assignedDesignerId: body.assignedDesignerId,
          startDate: body.startDate !== undefined ? (body.startDate ? new Date(body.startDate) : null) : undefined,
          dueDate: body.dueDate !== undefined ? (body.dueDate ? new Date(body.dueDate) : null) : undefined,
        },
        include: {
          project: { select: { id: true, name: true, projectNumber: true } },
          assignedDesigner: { select: { id: true, name: true, email: true } },
        },
      });

      await tx.designActivity.create({
        data: {
          organisationId: orgId,
          designPackageId: pkg.id,
          actorUserId: userId,
          action: 'package.updated',
          description: `Updated design package details.`,
        },
      });

      return pkg;
    });

    await recordAuditEvent({
      organisationId: orgId,
      actorUserId: userId,
      action: 'designs.package.updated',
      resourceType: 'DesignPackage',
      resourceId: updated.id,
      metadataJson: body,
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
};

router.patch(
  '/:id',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.update'),
  validateRequest({ body: UpdateDesignPackageSchema }),
  updatePackageHandler,
);

router.put(
  '/:id',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.update'),
  validateRequest({ body: UpdateDesignPackageSchema }),
  updatePackageHandler,
);

// ------------------------------------------------------------------------------
// DELETE DESIGN PACKAGE
// ------------------------------------------------------------------------------
router.delete(
  '/:id',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.delete'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];

      const access = await checkDesignAccess(orgId, req.params.id, userId, permissions);
      if (!access.packageExists) throw new NotFoundError('Design package not found.');
      if (!access.hasAccess) throw new ForbiddenError('Not authorised to delete this design package.');

      // Check if package has approved versions or is execution ready
      const existing = await prisma.designPackage.findFirst({
        where: { id: req.params.id, organisationId: orgId },
        select: {
          id: true,
          packageNumber: true,
          title: true,
          isExecutionReady: true,
          versions: {
            where: {
              OR: [
                { internalReviewStatus: 'APPROVED' },
                { clientApprovalStatus: 'APPROVED' },
              ],
            },
            select: { id: true, versionNumber: true, internalReviewStatus: true, clientApprovalStatus: true },
          },
        },
      });

      if (!existing) throw new NotFoundError('Design package not found.');

      if (existing.isExecutionReady || existing.versions.length > 0) {
        throw new BadRequestError(
          'Cannot delete a design package that has approved versions or is marked execution-ready. Archive the package or revoke approvals first to preserve historical audit integrity.',
        );
      }

      await prisma.designPackage.delete({
        where: { id: req.params.id },
      });

      await recordAuditEvent({
        organisationId: orgId,
        actorUserId: userId,
        action: 'designs.package.deleted',
        resourceType: 'DesignPackage',
        resourceId: req.params.id,
        metadataJson: {
          packageNumber: existing.packageNumber,
          title: existing.title,
        },
      });

      res.status(200).json({
        data: { id: req.params.id, deleted: true },
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ------------------------------------------------------------------------------
// ASSIGN DESIGNER
// ------------------------------------------------------------------------------
router.post(
  '/:id/assign',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.assign'),
  validateRequest({ body: AssignDesignerSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];
      const { assignedDesignerId } = req.body;

      const access = await checkDesignAccess(orgId, req.params.id, userId, permissions);
      if (!access.packageExists) throw new NotFoundError('Design package not found.');
      if (!access.hasAccess) throw new ForbiddenError('Not authorised to assign designers for this package.');

      const designer = await prisma.user.findFirst({
        where: { id: assignedDesignerId, organisationId: orgId },
      });
      if (!designer) throw new BadRequestError('Designer user not found in this organisation.');

      const updated = await prisma.$transaction(async (tx) => {
        const pkg = await tx.designPackage.update({
          where: { id: req.params.id },
          data: { assignedDesignerId },
          include: { assignedDesigner: { select: { id: true, name: true, email: true } } },
        });

        await tx.designActivity.create({
          data: {
            organisationId: orgId,
            designPackageId: pkg.id,
            actorUserId: userId,
            action: 'package.assigned',
            description: `Assigned designer to ${designer.name}.`,
          },
        });

        return pkg;
      });

      await recordAuditEvent({
        organisationId: orgId,
        actorUserId: userId,
        action: 'designs.designer.assigned',
        resourceType: 'DesignPackage',
        resourceId: updated.id,
        metadataJson: { assignedDesignerId, designerName: designer.name },
      });

      res.status(200).json({ data: updated, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
