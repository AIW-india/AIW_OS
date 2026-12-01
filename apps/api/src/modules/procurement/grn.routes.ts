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
import { CreateGoodsReceiptSchema } from './procurement.schemas.js';
import {
  asyncHandler,
  generateProcurementNumber,
  queueProcurementOutboxEvent,
} from './procurement.service.js';

export const grnRoutes = Router();

grnRoutes.get(
  '/',
  requireAuth,
  requirePermission('grn.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { poId, vendorId, status } = req.query;

    const where: Prisma.GoodsReceiptNoteWhereInput = { organisationId };
    if (poId) where.poId = String(poId);
    if (vendorId) where.vendorId = String(vendorId);
    if (status) where.status = String(status);

    const grns = await prisma.goodsReceiptNote.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        purchaseOrder: { select: { id: true, poNumber: true, projectId: true } },
        vendor: { select: { id: true, name: true, vendorNumber: true } },
        inspectedBy: { select: { id: true, name: true } },
        _count: { select: { items: true, attachments: true } },
      },
    });

    res.status(200).json({
      data: grns,
      meta: { count: grns.length, requestId: req.id },
    });
  }),
);

grnRoutes.post(
  '/',
  requireAuth,
  requirePermission('grn.create'),
  validateRequest({ body: CreateGoodsReceiptSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const {
      poId,
      deliveryChallanNo,
      deliveryChallanDate,
      vehicleNumber,
      transporterName,
      gatePassNumber,
      items,
    } = req.body;

    const po = await prisma.purchaseOrder.findFirst({
      where: { id: poId, organisationId },
      include: { items: true, vendor: true },
    });
    if (!po) throw new NotFoundError('Purchase Order not found');
    if (!['DISPATCHED', 'PARTIALLY_RECEIVED'].includes(po.status)) {
      throw new BadRequestError(`Cannot record GRN for PO in ${po.status} status. It must be DISPATCHED.`);
    }

    const grnNumber = await generateProcurementNumber(organisationId, 'GRN');

    const result = await prisma.$transaction(async (tx) => {
      const grn = await tx.goodsReceiptNote.create({
        data: {
          organisationId,
          grnNumber,
          poId,
          vendorId: po.vendorId,
          deliveryChallanNo,
          deliveryChallanDate: new Date(deliveryChallanDate),
          vehicleNumber,
          transporterName,
          gatePassNumber,
          status: 'CERTIFIED',
          inspectedByUserId: userId,
          inspectedAt: new Date(),
          createdByUserId: userId,
          items: {
            create: items.map((it: any) => ({
              poItemId: it.poItemId,
              challanQty: new Prisma.Decimal(it.challanQty),
              receivedQty: new Prisma.Decimal(it.receivedQty),
              acceptedQty: new Prisma.Decimal(it.acceptedQty),
              rejectedQty: new Prisma.Decimal(it.rejectedQty || 0),
              rejectionReason: it.rejectionReason,
            })),
          },
        },
        include: { items: true },
      });

      let allItemsFullyReceived = true;
      for (const it of items) {
        const poItem = po.items.find((p) => p.id === it.poItemId);
        if (poItem) {
          const newReceivedQty = Number(poItem.receivedQty) + Number(it.acceptedQty);
          await tx.purchaseOrderItem.update({
            where: { id: it.poItemId },
            data: { receivedQty: new Prisma.Decimal(newReceivedQty) },
          });

          if (newReceivedQty < Number(poItem.quantity)) {
            allItemsFullyReceived = false;
          }
        }
      }

      const nextPoStatus = allItemsFullyReceived ? 'COMPLETED' : 'PARTIALLY_RECEIVED';
      await tx.purchaseOrder.update({
        where: { id: poId },
        data: { status: nextPoStatus },
      });

      await queueProcurementOutboxEvent(
        organisationId,
        'GRN_STOCK_MOVE',
        'GoodsReceiptNote',
        grn.id,
        {
          grnNumber,
          poNumber: po.poNumber,
          challanNumber: deliveryChallanNo,
          items: items.map((i: any) => ({
            poItemId: i.poItemId,
            acceptedQty: i.acceptedQty,
            rejectedQty: i.rejectedQty,
          })),
        },
        tx,
      );

      return grn;
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'grn.created',
      resourceType: 'GoodsReceiptNote',
      resourceId: result.id,
      metadataJson: {
        description: `Recorded site GRN ${grnNumber} against PO ${po.poNumber} (Challan ${deliveryChallanNo})`,
      },
    });

    res.status(201).json({
      data: result,
      meta: { requestId: req.id },
    });
  }),
);

grnRoutes.get(
  '/:id',
  requireAuth,
  requirePermission('grn.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const grn = await prisma.goodsReceiptNote.findFirst({
      where: { id, organisationId },
      include: {
        purchaseOrder: { include: { project: true } },
        vendor: true,
        inspectedBy: { select: { id: true, name: true, email: true } },
        items: { include: { poItem: { include: { material: true } } } },
        attachments: true,
      },
    });

    if (!grn) throw new NotFoundError('GRN not found');

    res.status(200).json({
      data: grn,
      meta: { requestId: req.id },
    });
  }),
);
