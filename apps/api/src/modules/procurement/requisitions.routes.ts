import { Router, type Request, type Response } from 'express';
import { prisma } from '../../database/prisma.js';
import {
  requireAuth,
  requirePermission,
} from '../../common/middleware/auth.middleware.js';
import { validateRequest } from '../../common/middleware/validate.js';
import { NotFoundError, BadRequestError } from '../../common/errors/app-error.js';
import { recordAuditEvent } from '../../common/audit/audit.service.js';
import { Prisma } from '@prisma/client';
import { CreateRequisitionSchema } from './procurement.schemas.js';
import { asyncHandler, generateProcurementNumber } from './procurement.service.js';

export const requisitionRoutes = Router();

requisitionRoutes.get(
  '/',
  requireAuth,
  requirePermission('requisitions.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { projectId, status } = req.query;

    const where: Prisma.PurchaseRequisitionWhereInput = { organisationId };
    if (projectId) where.projectId = String(projectId);
    if (status) where.status = String(status);

    const requisitions = await prisma.purchaseRequisition.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        project: { select: { id: true, name: true, projectNumber: true } },
        createdBy: { select: { id: true, name: true, email: true } },
        _count: { select: { items: true, rfqs: true, purchaseOrders: true } },
      },
    });

    res.status(200).json({
      data: requisitions,
      meta: { count: requisitions.length, requestId: req.id },
    });
  }),
);

requisitionRoutes.post(
  '/',
  requireAuth,
  requirePermission('requisitions.create'),
  validateRequest({ body: CreateRequisitionSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const { projectId, title, priority, requiredByDate, siteDeliveryAddress, remarks, items } =
      req.body;

    const project = await prisma.project.findFirst({ where: { id: projectId, organisationId } });
    if (!project) throw new NotFoundError('Project not found');

    const requisitionNumber = await generateProcurementNumber(organisationId, 'PR');

    let isBudgetOverrun = false;
    for (const it of items) {
      if (it.boqItemId) {
        const boqItem = await prisma.boqItem.findUnique({ where: { id: it.boqItemId } });
        if (boqItem && Number(it.requestedQty) > Number(boqItem.materialQty)) {
          isBudgetOverrun = true;
        }
      }
    }

    const pr = await prisma.purchaseRequisition.create({
      data: {
        organisationId,
        requisitionNumber,
        projectId,
        title,
        priority,
        status: 'DRAFT',
        requiredByDate: new Date(requiredByDate),
        siteDeliveryAddress,
        isBudgetOverrun,
        remarks,
        createdByUserId: userId,
        items: {
          create: items.map((it: any) => ({
            materialId: it.materialId,
            boqItemId: it.boqItemId || null,
            requestedQty: new Prisma.Decimal(it.requestedQty),
            specifications: it.specifications,
          })),
        },
      },
      include: { items: { include: { material: true } } },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'requisition.created',
      resourceType: 'PurchaseRequisition',
      resourceId: pr.id,
      metadataJson: { description: `Created requisition ${pr.title} (${requisitionNumber})` },
      afterJson: pr as any,
    });

    res.status(201).json({ data: pr, meta: { requestId: req.id } });
  }),
);

requisitionRoutes.get(
  '/:id',
  requireAuth,
  requirePermission('requisitions.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const pr = await prisma.purchaseRequisition.findFirst({
      where: { id, organisationId },
      include: {
        project: true,
        createdBy: { select: { id: true, name: true, email: true } },
        items: { include: { material: true, boqItem: true } },
        approvals: {
          include: { approver: { select: { id: true, name: true, email: true } } },
          orderBy: { createdAt: 'asc' },
        },
        purchaseOrders: { select: { id: true, poNumber: true, totalAmount: true, status: true } },
      },
    });

    if (!pr) throw new NotFoundError('Requisition not found');

    res.status(200).json({ data: pr, meta: { requestId: req.id } });
  }),
);

requisitionRoutes.post(
  '/:id/submit',
  requireAuth,
  requirePermission('requisitions.create'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const pr = await prisma.purchaseRequisition.findFirst({ where: { id, organisationId } });
    if (!pr) throw new NotFoundError('Requisition not found');
    if (pr.status !== 'DRAFT') {
      throw new BadRequestError(`Cannot submit requisition in ${pr.status} status`);
    }

    const updated = await prisma.purchaseRequisition.update({
      where: { id },
      data: { status: 'SUBMITTED' },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'requisition.submitted',
      resourceType: 'PurchaseRequisition',
      resourceId: id,
      metadataJson: { description: `Submitted requisition ${pr.requisitionNumber} for approval` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);

requisitionRoutes.post(
  '/:id/approve',
  requireAuth,
  requirePermission('requisitions.approve'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const { id } = req.params;
    const { comments, itemApprovals } = req.body;

    const pr = await prisma.purchaseRequisition.findFirst({
      where: { id, organisationId },
      include: { items: true },
    });
    if (!pr) throw new NotFoundError('Requisition not found');

    await prisma.$transaction(async (tx) => {
      if (Array.isArray(itemApprovals)) {
        for (const itemApp of itemApprovals) {
          await tx.purchaseRequisitionItem.update({
            where: { id: itemApp.itemId },
            data: { approvedQty: new Prisma.Decimal(itemApp.approvedQty) },
          });
        }
      } else {
        for (const item of pr.items) {
          await tx.purchaseRequisitionItem.update({
            where: { id: item.id },
            data: { approvedQty: item.requestedQty },
          });
        }
      }

      await tx.purchaseRequisitionApproval.create({
        data: {
          requisitionId: id,
          approverUserId: userId,
          level: 1,
          status: 'APPROVED',
          comments,
          actionDate: new Date(),
        },
      });

      await tx.purchaseRequisition.update({ where: { id }, data: { status: 'APPROVED' } });
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'requisition.approved',
      resourceType: 'PurchaseRequisition',
      resourceId: id,
      metadataJson: { description: `Approved requisition ${pr.requisitionNumber}` },
    });

    res.status(200).json({ data: { id, status: 'APPROVED' }, meta: { requestId: req.id } });
  }),
);

requisitionRoutes.post(
  '/:id/reject',
  requireAuth,
  requirePermission('requisitions.approve'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const { id } = req.params;
    const { comments } = req.body;

    if (!comments) throw new BadRequestError('Comments are required when rejecting a requisition');

    const pr = await prisma.purchaseRequisition.findFirst({ where: { id, organisationId } });
    if (!pr) throw new NotFoundError('Requisition not found');

    await prisma.$transaction([
      prisma.purchaseRequisitionApproval.create({
        data: {
          requisitionId: id,
          approverUserId: userId,
          level: 1,
          status: 'REJECTED',
          comments,
          actionDate: new Date(),
        },
      }),
      prisma.purchaseRequisition.update({ where: { id }, data: { status: 'REJECTED' } }),
    ]);

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'requisition.rejected',
      resourceType: 'PurchaseRequisition',
      resourceId: id,
      metadataJson: { description: `Rejected requisition ${pr.requisitionNumber}: ${comments}` },
    });

    res.status(200).json({ data: { id, status: 'REJECTED' }, meta: { requestId: req.id } });
  }),
);
