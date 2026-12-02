import { Router, type Request, type Response, type NextFunction } from 'express';
import path from 'node:path';
import { z } from 'zod';
import multer from 'multer';
import {
  enqueueStorageDeletion,
  StorageObjectNotFoundError,
  StorageValidationError,
  validateAppObjectKey,
} from '@aiw/storage';
import { prisma } from '../../database/prisma.js';
import {
  requireAuth,
  requireOrganisation,
  requirePermission,
} from '../../common/middleware/auth.middleware.js';
import { validateRequest } from '../../common/middleware/validate.js';
import { NotFoundError, ForbiddenError, BadRequestError } from '../../common/errors/app-error.js';
import { recordAuditEvent } from '../../common/audit/audit.service.js';
import { storageService } from '../../common/storage/storage.service.js';
import { checkDesignAccess } from './design-scope.js';
import { defaultStorageAdapter } from './storage-adapter.js';

const router = Router();

// Configure multer memory storage with 50MB file size limit
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB
  },
});

const AddAttachmentSchema = z.object({
  designVersionId: z.string().uuid(),
  fileName: z.string().min(1).max(255),
  fileSize: z.number().int().positive(),
  mimeType: z.string().min(1).max(100),
  category: z.enum([
    'DRAWING',
    'RENDER_3D',
    'SPECIFICATION',
    'CLIENT_SIGN_OFF',
    'PRESENTATION',
    'OTHER',
  ]),
  fileUrl: z.string().min(1),
  description: z.string().max(500).optional(),
});

// ------------------------------------------------------------------------------
// LIST ATTACHMENTS FOR A DESIGN VERSION
// ------------------------------------------------------------------------------
router.get(
  '/version/:versionId',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.view'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];

      const version = await prisma.designVersion.findFirst({
        where: { id: req.params.versionId, organisationId: orgId },
      });
      if (!version) throw new NotFoundError('Design version not found.');

      const access = await checkDesignAccess(orgId, version.designPackageId, userId, permissions);
      if (!access.hasAccess) throw new ForbiddenError('Not authorised to view design files.');

      const attachments = await prisma.designAttachment.findMany({
        where: { designVersionId: req.params.versionId, organisationId: orgId },
        include: { uploadedBy: { select: { id: true, name: true, email: true } } },
        orderBy: { createdAt: 'desc' },
      });

      res.status(200).json({ data: attachments, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// ------------------------------------------------------------------------------
// MULTIPART BINARY FILE UPLOAD & ATTACHMENT RECORD CREATION
// ------------------------------------------------------------------------------
router.post(
  '/upload',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.upload'),
  upload.single('file'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];

      if (!req.file) {
        throw new BadRequestError('No file uploaded.');
      }

      const { designVersionId, category, description } = req.body;
      if (!designVersionId) {
        throw new BadRequestError('designVersionId is required.');
      }

      const validCategories = [
        'DRAWING',
        'RENDER_3D',
        'SPECIFICATION',
        'CLIENT_SIGN_OFF',
        'PRESENTATION',
        'OTHER',
      ];
      const fileCategory = validCategories.includes(category) ? category : 'DRAWING';

      const version = await prisma.designVersion.findFirst({
        where: { id: designVersionId, organisationId: orgId },
      });
      if (!version) throw new NotFoundError('Design version not found.');

      const access = await checkDesignAccess(orgId, version.designPackageId, userId, permissions);
      if (!access.hasAccess)
        throw new ForbiddenError('Not authorised to upload files to this design package.');

      if (version.internalReviewStatus === 'APPROVED') {
        throw new BadRequestError(
          'Cannot upload files to an already approved version. Create a new revision version.',
        );
      }

      // Persist to storage adapter first
      const stored = await defaultStorageAdapter.saveFile(orgId, {
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
        buffer: req.file.buffer,
      });

      let attachment;
      try {
        attachment = await prisma.$transaction(async (tx) => {
          const att = await tx.designAttachment.create({
            data: {
              organisationId: orgId,
              designVersionId: version.id,
              fileName: stored.fileName,
              fileSize: stored.fileSize,
              mimeType: stored.mimeType,
              fileUrl: stored.fileUrl,
              category: fileCategory,
              description: description ?? null,
              uploadedByUserId: userId,
            },
            include: { uploadedBy: { select: { id: true, name: true } } },
          });

          await tx.designActivity.create({
            data: {
              organisationId: orgId,
              designPackageId: version.designPackageId,
              actorUserId: userId,
              action: 'file.uploaded',
              description: `File "${att.fileName}" (${att.category}) uploaded to Version ${version.versionNumber}.`,
            },
          });

          return att;
        });
      } catch (dbErr) {
        // Compensate outside the rolled-back transaction: try immediate delete, then outbox fallback
        try {
          await storageService.deleteObject(stored.objectKey);
        } catch (cleanupErr) {
          try {
            await enqueueStorageDeletion(prisma, orgId, stored.objectKey);
          } catch (outboxErr) {
            console.error('[Design Upload Cleanup Failure]', {
              requestId: req.id,
              organisationId: orgId,
              objectKey: stored.objectKey,
              cleanupErr: cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr),
              outboxErr: outboxErr instanceof Error ? outboxErr.message : String(outboxErr),
            });
          }
        }
        throw dbErr;
      }

      await recordAuditEvent({
        organisationId: orgId,
        actorUserId: userId,
        action: 'designs.file.uploaded',
        resourceType: 'DesignAttachment',
        resourceId: attachment.id,
        metadataJson: {
          fileName: attachment.fileName,
          designVersionId: version.id,
          designPackageId: version.designPackageId,
          versionNumber: version.versionNumber,
          fileSize: attachment.fileSize,
        },
      });

      res.status(201).json({ data: attachment, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// ------------------------------------------------------------------------------
// REGISTER FILE ATTACHMENT RECORD (JSON / DIRECT METADATA)
// ------------------------------------------------------------------------------
router.post(
  '/',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.upload'),
  validateRequest({ body: AddAttachmentSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];
      const body = req.body;

      const version = await prisma.designVersion.findFirst({
        where: { id: body.designVersionId, organisationId: orgId },
      });
      if (!version) throw new NotFoundError('Design version not found.');

      const access = await checkDesignAccess(orgId, version.designPackageId, userId, permissions);
      if (!access.hasAccess)
        throw new ForbiddenError('Not authorised to upload files to this design package.');

      // Immutability rule: Approved versions cannot have drawings silently attached or modified
      if (version.internalReviewStatus === 'APPROVED') {
        throw new BadRequestError(
          'Cannot upload files to an already approved version. Create a new revision version.',
        );
      }

      const attachment = await prisma.$transaction(async (tx) => {
        const att = await tx.designAttachment.create({
          data: {
            organisationId: orgId,
            designVersionId: version.id,
            fileName: body.fileName,
            fileSize: body.fileSize,
            mimeType: body.mimeType,
            fileUrl: body.fileUrl,
            category: body.category,
            description: body.description ?? null,
            uploadedByUserId: userId,
          },
          include: { uploadedBy: { select: { id: true, name: true } } },
        });

        await tx.designActivity.create({
          data: {
            organisationId: orgId,
            designPackageId: version.designPackageId,
            actorUserId: userId,
            action: 'file.uploaded',
            description: `Drawing "${att.fileName}" (${att.category}) added to Version ${version.versionNumber}.`,
          },
        });

        return att;
      });

      await recordAuditEvent({
        organisationId: orgId,
        actorUserId: userId,
        action: 'designs.file.uploaded',
        resourceType: 'DesignAttachment',
        resourceId: attachment.id,
        metadataJson: {
          fileName: attachment.fileName,
          designVersionId: version.id,
          designPackageId: version.designPackageId,
          versionNumber: version.versionNumber,
        },
      });

      res.status(201).json({ data: attachment, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// ------------------------------------------------------------------------------
// DELETE ATTACHMENT RECORD
// ------------------------------------------------------------------------------
router.delete(
  '/:id',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.upload'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];

      const existing = await prisma.designAttachment.findFirst({
        where: { id: req.params.id, organisationId: orgId },
        include: {
          designVersion: {
            select: {
              id: true,
              versionNumber: true,
              designPackageId: true,
              internalReviewStatus: true,
            },
          },
        },
      });
      if (!existing) throw new NotFoundError('Attachment not found.');

      const access = await checkDesignAccess(
        orgId,
        existing.designVersion.designPackageId,
        userId,
        permissions,
      );
      if (!access.hasAccess) throw new ForbiddenError('Not authorised to delete this file.');

      await prisma.$transaction(async (tx) => {
        await tx.designAttachment.delete({
          where: { id: existing.id },
        });

        await tx.designActivity.create({
          data: {
            organisationId: orgId,
            designPackageId: existing.designVersion.designPackageId,
            actorUserId: userId,
            action: 'file.deleted',
            description: `Deleted attachment "${existing.fileName}" from Version ${existing.designVersion.versionNumber}.`,
          },
        });

        const downloadPrefix = `/api/v1/designs/files/download/${orgId}/`;
        if (existing.fileUrl.startsWith(downloadPrefix)) {
          const storedName = path.basename(existing.fileUrl);
          const objectKey = validateAppObjectKey(`designs/${orgId}/${storedName}`, orgId);
          await enqueueStorageDeletion(tx, orgId, objectKey);
        }
      });

      await recordAuditEvent({
        organisationId: orgId,
        actorUserId: userId,
        action: 'designs.file.deleted',
        resourceType: 'DesignAttachment',
        resourceId: existing.id,
        metadataJson: {
          fileName: existing.fileName,
          designVersionId: existing.designVersionId,
          versionNumber: existing.designVersion.versionNumber,
        },
      });

      res.status(200).json({ success: true, message: 'Attachment deleted.' });
    } catch (err) {
      next(err);
    }
  },
);

// ------------------------------------------------------------------------------
// SECURE DOWNLOAD / STREAMING ENDPOINT
// ------------------------------------------------------------------------------
router.get(
  '/download/:orgId/:filename',
  requireAuth,
  requireOrganisation,
  requirePermission('designs.view'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userOrgId = req.auth!.organisationId!;
      const userId = req.auth!.userId;
      const permissions = req.auth!.permissions || [];

      if (req.params.orgId !== userOrgId) {
        throw new ForbiddenError(
          'Tenant isolation violation: cannot download files from another organisation.',
        );
      }

      const safeFilename = path.basename(req.params.filename);
      const expectedFileUrl = `/api/v1/designs/files/download/${userOrgId}/${safeFilename}`;

      const attachment = await prisma.designAttachment.findFirst({
        where: { organisationId: userOrgId, fileUrl: expectedFileUrl },
        include: { designVersion: { select: { designPackageId: true } } },
      });

      if (attachment) {
        const access = await checkDesignAccess(
          userOrgId,
          attachment.designVersion.designPackageId,
          userId,
          permissions,
        );
        if (!access.hasAccess) {
          throw new ForbiddenError('Not authorised to download files from this design package.');
        }
      }

      let objectResult;
      try {
        objectResult = await defaultStorageAdapter.getObjectStream(userOrgId, safeFilename);
      } catch (err) {
        if (err instanceof StorageObjectNotFoundError) {
          throw new NotFoundError('Requested file not found in storage.');
        }
        if (err instanceof StorageValidationError) {
          throw new BadRequestError(err.message);
        }
        throw err;
      }

      const contentType =
        attachment?.mimeType || objectResult.contentType || 'application/octet-stream';
      const downloadName = (attachment?.fileName || safeFilename).replace(/["\r\n]/g, '_');

      res.setHeader('Content-Type', contentType);
      if (objectResult.contentLength !== undefined) {
        res.setHeader('Content-Length', String(objectResult.contentLength));
      }
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.setHeader('Cache-Control', 'private, no-store');

      objectResult.stream.on('error', (streamErr) => {
        if (!res.headersSent) {
          next(streamErr);
        } else {
          res.destroy(streamErr);
        }
      });

      objectResult.stream.pipe(res);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
