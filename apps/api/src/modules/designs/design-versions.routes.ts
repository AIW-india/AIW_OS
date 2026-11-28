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

const router = Router();

const CreateVersionSchema = z.object({
  designPackageId: z.string().uuid(),
  title: z.string().min(2).max(200),
  changelog: z.string().max(2000).optional(),
});

const SubmitForReviewSchema = z.object({
  submissionNotes: z.string().max(1000).optional(),
});

const InternalReviewSchema = z.object({
  decision: z.enum(['APPROVED', 'REVISION_REQUESTED', 'REJECTED']),
  comments: z.string().max(2000).optional(),
  revisionReason: z.string().max(2000).optional(),
});

const RecordClientApprovalSchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REVISION_REQUESTED', 'REJECTED']),
  clientContactName: z.string().min(2).max(100),
  clientContactEmail: z.string().email().optional(),
  clientContactPhone: z.string().max(30).optional(),
  approvalDate: z.string().datetime().optional(),
  comments: z.string().max(2000).optional(),
  revisionReason: z.string().max(2000).optional(),
  evidenceUrl: z.string().max(500).optional(),
});

/**
 * Recalculates and updates the overall package execution readiness
 * A package is execution-ready ONLY if:
 * 1. Current version has internalReviewStatus === 'APPROVED'
 * 2. Current version has clientApprovalStatus === 'APPROVED'
 */
async function syncExecutionReadiness(tx: any, designPackageId: string) {
  const currentVer = await tx.designVersion.findFirst({
    where: { designPackageId, isCurrent: true },
  });

  const isReady =
    currentVer &&
    currentVer.internalReviewStatus === 'APPROVED' &&
    currentVer.clientApprovalStatus === 'APPROVED';

  let packageStatus = 'IN_PROGRESS';
  if (currentVer) {
    if (currentVer.clientApprovalStatus === 'APPROVED') {
      packageStatus = 'CLIENT_APPROVED';
    } else if (currentVer.clientApprovalStatus === 'REJECTED') {
      packageStatus = 'CLIENT_REJECTED';
    } else if (currentVer.clientApprovalStatus === 'PENDING') {
      packageStatus = 'AWAITING_CLIENT_APPROVAL';
    } else if (currentVer.internalReviewStatus === 'APPROVED') {
      packageStatus = 'INTERNALLY_APPROVED';
    } else if (
      currentVer.internalReviewStatus === 'SUBMITTED' ||
      currentVer.internalReviewStatus === 'UNDER_REVIEW'
    ) {
      packageStatus = 'AWAITING_INTERNAL_REVIEW';
    } else if (
      currentVer.internalReviewStatus === 'REVISION_REQUESTED' ||
      currentVer.clientApprovalStatus === 'REVISION_REQUESTED'
    ) {
      packageStatus = 'REVISION_REQUESTED';
    } else {
      packageStatus = 'DRAFT';
    }
  }

  await tx.designPackage.update({
    where: { id: designPackageId },
    data: {
      isExecutionReady: !!isReady,
      status: packageStatus,
    },
  });
}

// ------------------------------------------------------------------------------
// CREATE NEW IMMUTABLE VERSION (REVISION)
// ------------------------------------------------------------------------------
router.post(
  '/',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.manage_versions'),
  validateRequest({ body: CreateVersionSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];
      const { designPackageId, title, changelog } = req.body;

      const access = await checkDesignAccess(orgId, designPackageId, userId, permissions);
      if (!access.packageExists) throw new NotFoundError('Design package not found.');
      if (!access.hasAccess) throw new ForbiddenError('Not authorised to create versions for this package.');

      const result = await prisma.$transaction(async (tx) => {
        // Find highest version number
        const lastVersion = await tx.designVersion.findFirst({
          where: { designPackageId },
          orderBy: { versionNumber: 'desc' },
        });

        const nextVersionNum = (lastVersion?.versionNumber || 0) + 1;

        // Reset previous versions' isCurrent to false
        await tx.designVersion.updateMany({
          where: { designPackageId, isCurrent: true },
          data: { isCurrent: false },
        });

        // Create new version: IMMUTABLE, resets approvals to fresh state
        const newVersion = await tx.designVersion.create({
          data: {
            organisationId: orgId,
            designPackageId,
            versionNumber: nextVersionNum,
            title,
            changelog: changelog ?? null,
            internalReviewStatus: 'DRAFT',
            clientApprovalStatus: 'NOT_SUBMITTED',
            isCurrent: true,
            createdByUserId: userId,
          },
        });

        await syncExecutionReadiness(tx, designPackageId);

        await tx.designActivity.create({
          data: {
            organisationId: orgId,
            designPackageId,
            actorUserId: userId,
            action: 'version.created',
            description: `Created revision Version ${nextVersionNum} ("${title}").`,
          },
        });

        return newVersion;
      });

      await recordAuditEvent({
        organisationId: orgId,
        actorUserId: userId,
        action: 'designs.version.created',
        resourceType: 'DesignVersion',
        resourceId: result.id,
        metadataJson: { designPackageId, versionNumber: result.versionNumber, title },
      });

      res.status(201).json({ data: result, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// ------------------------------------------------------------------------------
// SUBMIT VERSION FOR INTERNAL REVIEW
// ------------------------------------------------------------------------------
router.post(
  '/:versionId/submit',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.submit'),
  validateRequest({ body: SubmitForReviewSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];
      const { submissionNotes } = req.body;

      const version = await prisma.designVersion.findFirst({
        where: { id: req.params.versionId, organisationId: orgId },
        include: { designPackage: true },
      });
      if (!version) throw new NotFoundError('Design version not found.');

      const access = await checkDesignAccess(orgId, version.designPackageId, userId, permissions);
      if (!access.hasAccess) throw new ForbiddenError('Not authorised to submit this design version.');

      if (version.internalReviewStatus === 'APPROVED') {
        throw new BadRequestError('Cannot resubmit an already internally approved version.');
      }

      const updated = await prisma.$transaction(async (tx) => {
        const v = await tx.designVersion.update({
          where: { id: version.id },
          data: {
            internalReviewStatus: 'SUBMITTED',
            submittedAt: new Date(),
            submittedByUserId: userId,
          },
        });

        if (submissionNotes) {
          await tx.designComment.create({
            data: {
              organisationId: orgId,
              designPackageId: version.designPackageId,
              designVersionId: version.id,
              authorUserId: userId,
              commentType: 'INTERNAL',
              content: `Submission Notes: ${submissionNotes}`,
            },
          });
        }

        await tx.designActivity.create({
          data: {
            organisationId: orgId,
            designPackageId: version.designPackageId,
            actorUserId: userId,
            action: 'version.submitted',
            description: `Submitted Version ${v.versionNumber} for internal review.`,
          },
        });

        await syncExecutionReadiness(tx, version.designPackageId);

        return v;
      });

      await recordAuditEvent({
        organisationId: orgId,
        actorUserId: userId,
        action: 'designs.version.submitted',
        resourceType: 'DesignVersion',
        resourceId: updated.id,
        metadataJson: { designPackageId: version.designPackageId, versionNumber: updated.versionNumber },
      });

      res.status(200).json({ data: updated, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// ------------------------------------------------------------------------------
// CONDUCT INTERNAL REVIEW (PM / OWNER / SUPER_ADMIN)
// ------------------------------------------------------------------------------
router.post(
  '/:versionId/review',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.review'),
  validateRequest({ body: InternalReviewSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];
      const { decision, comments, revisionReason } = req.body;

      const version = await prisma.designVersion.findFirst({
        where: { id: req.params.versionId, organisationId: orgId },
        include: { designPackage: { include: { project: true } } },
      });
      if (!version) throw new NotFoundError('Design version not found.');

      const access = await checkDesignAccess(orgId, version.designPackageId, userId, permissions);
      if (!access.canReview) {
        throw new ForbiddenError('Not authorised to review designs for this project.');
      }

      // If approving, require designs.approve_internal permission
      if (decision === 'APPROVED' && !access.canApproveInternal) {
        throw new ForbiddenError('Insufficient permissions to internally approve designs.');
      }

      // If revision requested, reason is required
      if (decision === 'REVISION_REQUESTED' && !revisionReason && !comments) {
        throw new BadRequestError('Revision reason or comments must be provided for revision requests.');
      }

      const roleAtReview = access.isOwnerOrSuperAdmin
        ? 'SUPER_ADMIN'
        : access.isProjectManager
        ? 'PROJECT_MANAGER'
        : 'REVIEWER';

      const updated = await prisma.$transaction(async (tx) => {
        // Record review record (immutable history)
        const rev = await tx.designReview.create({
          data: {
            organisationId: orgId,
            designVersionId: version.id,
            reviewerUserId: userId,
            roleAtReview,
            decision,
            comments: comments ?? null,
            revisionReason: revisionReason ?? null,
            decidedAt: new Date(),
          },
        });

        // Update version review status
        const v = await tx.designVersion.update({
          where: { id: version.id },
          data: {
            internalReviewStatus: decision,
          },
        });

        // Also add comment if comments were supplied
        if (comments || revisionReason) {
          await tx.designComment.create({
            data: {
              organisationId: orgId,
              designPackageId: version.designPackageId,
              designVersionId: version.id,
              authorUserId: userId,
              commentType: 'REVIEW_FEEDBACK',
              content: `[${decision}] ${revisionReason || comments}`,
            },
          });
        }

        await tx.designActivity.create({
          data: {
            organisationId: orgId,
            designPackageId: version.designPackageId,
            actorUserId: userId,
            action: `review.${decision.toLowerCase()}`,
            description: `Version ${v.versionNumber} marked ${decision} by ${roleAtReview}.`,
          },
        });

        await syncExecutionReadiness(tx, version.designPackageId);

        return { version: v, review: rev };
      });

      await recordAuditEvent({
        organisationId: orgId,
        actorUserId: userId,
        action: `designs.review.${decision.toLowerCase()}`,
        resourceType: 'DesignVersion',
        resourceId: version.id,
        metadataJson: {
          decision,
          roleAtReview,
          designPackageId: version.designPackageId,
          versionNumber: version.versionNumber,
        },
      });

      res.status(200).json({ data: updated, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// ------------------------------------------------------------------------------
// RECORD CLIENT APPROVAL (COMPLETELY SEPARATE WORKFLOW)
// ------------------------------------------------------------------------------
router.post(
  '/:versionId/client-approval',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.client_approval.record'),
  validateRequest({ body: RecordClientApprovalSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];
      const body = req.body;

      const version = await prisma.designVersion.findFirst({
        where: { id: req.params.versionId, organisationId: orgId },
        include: { designPackage: true },
      });
      if (!version) throw new NotFoundError('Design version not found.');

      const access = await checkDesignAccess(orgId, version.designPackageId, userId, permissions);
      if (!access.hasAccess) throw new ForbiddenError('Not authorised to record client approvals for this package.');

      // Internal approval and client approval separation:
      // Client approval must not be marked APPROVED if internal approval is not APPROVED
      if (body.status === 'APPROVED' && version.internalReviewStatus !== 'APPROVED') {
        throw new BadRequestError('Cannot record client approval on a version that is not internally approved.');
      }

      const updated = await prisma.$transaction(async (tx) => {
        const clientAppr = await tx.clientDesignApproval.create({
          data: {
            organisationId: orgId,
            designVersionId: version.id,
            status: body.status,
            clientContactName: body.clientContactName,
            clientContactEmail: body.clientContactEmail ?? null,
            clientContactPhone: body.clientContactPhone ?? null,
            approvalDate: body.approvalDate ? new Date(body.approvalDate) : new Date(),
            comments: body.comments ?? null,
            revisionReason: body.revisionReason ?? null,
            evidenceUrl: body.evidenceUrl ?? null,
            recordedByUserId: userId,
          },
        });

        const v = await tx.designVersion.update({
          where: { id: version.id },
          data: {
            clientApprovalStatus: body.status,
          },
        });

        if (body.comments || body.revisionReason) {
          await tx.designComment.create({
            data: {
              organisationId: orgId,
              designPackageId: version.designPackageId,
              designVersionId: version.id,
              authorUserId: userId,
              commentType: 'CLIENT_FEEDBACK',
              content: `Client ${body.clientContactName} marked [${body.status}]: ${body.revisionReason || body.comments}`,
            },
          });
        }

        await tx.designActivity.create({
          data: {
            organisationId: orgId,
            designPackageId: version.designPackageId,
            actorUserId: userId,
            action: `client_approval.${body.status.toLowerCase()}`,
            description: `Client approval for Version ${v.versionNumber} recorded as "${body.status}" by ${body.clientContactName}.`,
          },
        });

        await syncExecutionReadiness(tx, version.designPackageId);

        return { version: v, clientApproval: clientAppr };
      });

      await recordAuditEvent({
        organisationId: orgId,
        actorUserId: userId,
        action: `designs.client_approval.${body.status.toLowerCase()}`,
        resourceType: 'DesignVersion',
        resourceId: version.id,
        metadataJson: {
          clientStatus: body.status,
          clientContactName: body.clientContactName,
          designPackageId: version.designPackageId,
          versionNumber: version.versionNumber,
        },
      });

      res.status(200).json({ data: updated, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
