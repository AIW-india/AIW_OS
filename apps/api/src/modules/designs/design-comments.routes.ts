import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import {
  requireAuth,
  requireOrganisation,
  requirePermission,
} from '../../common/middleware/auth.middleware.js';
import { validateRequest } from '../../common/middleware/validate.js';
import { NotFoundError, ForbiddenError } from '../../common/errors/app-error.js';
import { checkDesignAccess } from './design-scope.js';

const router = Router();

const AddCommentSchema = z.object({
  designPackageId: z.string().uuid(),
  designVersionId: z.string().uuid().optional(),
  commentType: z.enum(['INTERNAL', 'REVIEW_FEEDBACK', 'CLIENT_FEEDBACK', 'REVISION_NOTE']).default('INTERNAL'),
  content: z.string().min(1).max(3000),
});

// ------------------------------------------------------------------------------
// LIST COMMENTS FOR A DESIGN PACKAGE
// ------------------------------------------------------------------------------
router.get(
  '/package/:packageId',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.view'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];

      const access = await checkDesignAccess(orgId, req.params.packageId, userId, permissions);
      if (!access.packageExists) throw new NotFoundError('Design package not found.');
      if (!access.hasAccess) throw new ForbiddenError('Not authorised to view comments.');

      const { versionId } = req.query;
      const where: any = {
        designPackageId: req.params.packageId,
        organisationId: orgId,
      };

      if (versionId && typeof versionId === 'string') {
        where.designVersionId = versionId;
      }

      const comments = await prisma.designComment.findMany({
        where,
        include: {
          author: { select: { id: true, name: true, email: true } },
          designVersion: { select: { id: true, versionNumber: true, title: true } },
        },
        orderBy: { createdAt: 'asc' },
      });

      res.status(200).json({ data: comments, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// ------------------------------------------------------------------------------
// ADD COMMENT
// ------------------------------------------------------------------------------
router.post(
  '/',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.comments.create'),
  validateRequest({ body: AddCommentSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];
      const { designPackageId, designVersionId, commentType, content } = req.body;

      const access = await checkDesignAccess(orgId, designPackageId, userId, permissions);
      if (!access.packageExists) throw new NotFoundError('Design package not found.');
      if (!access.hasAccess) throw new ForbiddenError('Not authorised to post comments on this package.');

      const comment = await prisma.$transaction(async (tx) => {
        const c = await tx.designComment.create({
          data: {
            organisationId: orgId,
            designPackageId,
            designVersionId: designVersionId ?? null,
            authorUserId: userId,
            commentType,
            content,
          },
          include: {
            author: { select: { id: true, name: true } },
          },
        });

        await tx.designActivity.create({
          data: {
            organisationId: orgId,
            designPackageId,
            actorUserId: userId,
            action: 'comment.created',
            description: `Comment posted by ${c.author?.name || 'User'} (${commentType}).`,
          },
        });

        return c;
      });

      res.status(201).json({ data: comment, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
