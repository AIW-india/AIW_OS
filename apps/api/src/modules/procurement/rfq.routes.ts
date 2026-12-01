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
import {
  CreateRfqSchema,
  RecordVendorQuoteSchema,
  SelectRfqVendorSchema,
} from './procurement.schemas.js';
import { asyncHandler, generateProcurementNumber } from './procurement.service.js';

export const rfqRoutes = Router();

rfqRoutes.get(
  '/',
  requireAuth,
  requirePermission('rfq.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { status } = req.query;

    const where: Prisma.RfqWhereInput = { organisationId };
    if (status) where.status = String(status);

    const rfqs = await prisma.rfq.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        requisition: { select: { id: true, requisitionNumber: true, title: true } },
        _count: { select: { items: true, vendors: true } },
      },
    });

    res.status(200).json({
      data: rfqs,
      meta: { count: rfqs.length, requestId: req.id },
    });
  }),
);

rfqRoutes.post(
  '/',
  requireAuth,
  requirePermission('rfq.create'),
  validateRequest({ body: CreateRfqSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { title, requisitionId, dueDate, remarks, items, vendorIds } = req.body;

    const rfqNumber = await generateProcurementNumber(organisationId, 'RFQ');

    const rfq = await prisma.rfq.create({
      data: {
        organisationId,
        rfqNumber,
        title,
        requisitionId: requisitionId || null,
        dueDate: new Date(dueDate),
        remarks,
        status: 'ISSUED',
        items: {
          create: items.map((it: any) => ({
            materialId: it.materialId,
            prItemId: it.prItemId || null,
            quantity: new Prisma.Decimal(it.quantity),
            targetRate: it.targetRate ? new Prisma.Decimal(it.targetRate) : null,
          })),
        },
        vendors: {
          create: vendorIds.map((vId: string) => ({ vendorId: vId, status: 'INVITED' })),
        },
      },
      include: {
        items: { include: { material: true } },
        vendors: { include: { vendor: true } },
      },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'rfq.created',
      resourceType: 'Rfq',
      resourceId: rfq.id,
      metadataJson: { description: `Issued RFQ ${rfq.title} (${rfqNumber}) to ${vendorIds.length} vendor(s)` },
    });

    res.status(201).json({ data: rfq, meta: { requestId: req.id } });
  }),
);

rfqRoutes.get(
  '/:id',
  requireAuth,
  requirePermission('rfq.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const rfq = await prisma.rfq.findFirst({
      where: { id, organisationId },
      include: {
        requisition: true,
        items: { include: { material: true } },
        vendors: {
          include: {
            vendor: true,
            quoteItems: { include: { rfqItem: { include: { material: true } } } },
          },
        },
        comparisons: true,
      },
    });

    if (!rfq) throw new NotFoundError('RFQ not found');

    res.status(200).json({ data: rfq, meta: { requestId: req.id } });
  }),
);

rfqRoutes.post(
  '/:id/vendors/:vendorId/quotes',
  requireAuth,
  requirePermission('rfq.edit'),
  validateRequest({ body: RecordVendorQuoteSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id: rfqId, vendorId } = req.params;
    const { quoteRefNumber, quotedAt, deliveryTerms, paymentTerms, validUntil, items } = req.body;

    const rfqVendor = await prisma.rfqVendor.findFirst({
      where: { rfqId, vendorId, rfq: { organisationId } },
    });
    if (!rfqVendor) throw new NotFoundError('Vendor invitation not found on this RFQ');

    let totalAmount = 0;
    const quoteItemsData = items.map((it: any) => {
      const lineSubtotal = it.unitRate;
      const taxAmt = (lineSubtotal * it.taxRate) / 100.0;
      const lineTotal = lineSubtotal + taxAmt + it.freightAmount;
      totalAmount += lineTotal;

      return {
        rfqItemId: it.rfqItemId,
        unitRate: new Prisma.Decimal(it.unitRate),
        taxRate: new Prisma.Decimal(it.taxRate),
        freightAmount: new Prisma.Decimal(it.freightAmount),
        lineTotal: new Prisma.Decimal(lineTotal),
        leadTimeDays: it.leadTimeDays,
      };
    });

    await prisma.$transaction(async (tx) => {
      await tx.rfqVendorQuoteItem.deleteMany({ where: { rfqVendorId: rfqVendor.id } });
      await tx.rfqVendorQuoteItem.createMany({
        data: quoteItemsData.map((d: any) => ({ ...d, rfqVendorId: rfqVendor.id })),
      });
      await tx.rfqVendor.update({
        where: { id: rfqVendor.id },
        data: {
          status: 'QUOTED',
          quoteRefNumber,
          quotedAt: quotedAt ? new Date(quotedAt) : new Date(),
          deliveryTerms,
          paymentTerms,
          validUntil: validUntil ? new Date(validUntil) : null,
          totalAmount: new Prisma.Decimal(totalAmount),
        },
      });
    });

    res.status(200).json({ data: { rfqVendorId: rfqVendor.id, totalAmount }, meta: { requestId: req.id } });
  }),
);

rfqRoutes.get(
  '/:id/comparative-statement',
  requireAuth,
  requirePermission('rfq.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const rfq = await prisma.rfq.findFirst({
      where: { id, organisationId },
      include: {
        items: { include: { material: true } },
        vendors: { include: { vendor: true, quoteItems: true } },
      },
    });
    if (!rfq) throw new NotFoundError('RFQ not found');

    const comparativeMatrix = rfq.items.map((item) => {
      const vendorQuotes = rfq.vendors.map((v) => {
        const quoteLine = v.quoteItems.find((qi) => qi.rfqItemId === item.id);
        const landedCost = quoteLine
          ? Number(quoteLine.unitRate) +
            (Number(quoteLine.unitRate) * Number(quoteLine.taxRate)) / 100 +
            Number(quoteLine.freightAmount)
          : null;

        return {
          vendorId: v.vendorId,
          vendorName: v.vendor.name,
          quoted: Boolean(quoteLine),
          unitRate: quoteLine ? Number(quoteLine.unitRate) : null,
          taxRate: quoteLine ? Number(quoteLine.taxRate) : null,
          freightAmount: quoteLine ? Number(quoteLine.freightAmount) : null,
          landedCost,
          leadTimeDays: quoteLine?.leadTimeDays ?? null,
        };
      });

      const validLandedCosts = vendorQuotes
        .map((vq) => vq.landedCost)
        .filter((c): c is number => c !== null);
      const lowestRate = validLandedCosts.length > 0 ? Math.min(...validLandedCosts) : null;

      return {
        rfqItemId: item.id,
        material: item.material.name,
        unit: item.material.unit,
        quantity: Number(item.quantity),
        lowestLandedRate: lowestRate,
        vendorQuotes: vendorQuotes.map((vq) => ({
          ...vq,
          isL1: lowestRate !== null && vq.landedCost === lowestRate,
        })),
      };
    });

    res.status(200).json({
      data: { rfqId: rfq.id, rfqNumber: rfq.rfqNumber, title: rfq.title, comparativeMatrix },
      meta: { requestId: req.id },
    });
  }),
);

rfqRoutes.post(
  '/:id/select-vendor',
  requireAuth,
  requirePermission('rfq.approve'),
  validateRequest({ body: SelectRfqVendorSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const { id: rfqId } = req.params;
    const { selectedVendorId, justification } = req.body;

    const rfq = await prisma.rfq.findFirst({
      where: { id: rfqId, organisationId },
      include: { vendors: { include: { quoteItems: true } } },
    });
    if (!rfq) throw new NotFoundError('RFQ not found');

    const selected = rfq.vendors.find((v) => v.vendorId === selectedVendorId);
    if (!selected) throw new BadRequestError('Selected vendor is not part of this RFQ');

    const quotedVendors = rfq.vendors
      .filter((v) => v.totalAmount !== null)
      .map((v) => ({ id: v.vendorId, total: Number(v.totalAmount) }));

    const lowestTotal = quotedVendors.length > 0 ? Math.min(...quotedVendors.map((qv) => qv.total)) : null;
    const isL1 = lowestTotal !== null && Number(selected.totalAmount) === lowestTotal;

    await prisma.$transaction([
      prisma.rfqComparison.create({
        data: { rfqId, selectedVendorId, justification, isL1Bidder: isL1, approvedByUserId: userId },
      }),
      prisma.rfqVendor.updateMany({
        where: { rfqId, vendorId: selectedVendorId },
        data: { status: 'SELECTED' },
      }),
      prisma.rfq.update({ where: { id: rfqId }, data: { status: 'EVALUATED' } }),
    ]);

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'rfq.vendor_selected',
      resourceType: 'Rfq',
      resourceId: rfqId,
      metadataJson: {
        description: `Finalized vendor selection for RFQ ${rfq.rfqNumber}: selected ${selectedVendorId} (${isL1 ? 'L1 Bidder' : 'Non-L1 with justification'})`,
      },
    });

    res.status(200).json({ data: { rfqId, selectedVendorId, isL1 }, meta: { requestId: req.id } });
  }),
);
