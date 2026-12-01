import { Router, type Request, type Response } from 'express';
import { prisma } from '../../database/prisma.js';
import {
  requireAuth,
  requirePermission,
} from '../../common/middleware/auth.middleware.js';
import { validateRequest } from '../../common/middleware/validate.js';
import { NotFoundError, BadRequestError, ForbiddenError } from '../../common/errors/app-error.js';
import { recordAuditEvent } from '../../common/audit/audit.service.js';
import { Prisma } from '@prisma/client';
import { CreatePurchaseOrderSchema } from './procurement.schemas.js';
import {
  asyncHandler,
  generateProcurementNumber,
  getOrganisationProcurementConfig,
  queueProcurementOutboxEvent,
} from './procurement.service.js';

export const purchaseOrderRoutes = Router();

purchaseOrderRoutes.get(
  '/',
  requireAuth,
  requirePermission('purchase_orders.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { projectId, vendorId, status } = req.query;

    const where: Prisma.PurchaseOrderWhereInput = { organisationId };
    if (projectId) where.projectId = String(projectId);
    if (vendorId) where.vendorId = String(vendorId);
    if (status) where.status = String(status);

    const pos = await prisma.purchaseOrder.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        project: { select: { id: true, name: true, projectNumber: true } },
        vendor: { select: { id: true, name: true, vendorNumber: true } },
        _count: { select: { items: true, grns: true, invoices: true } },
      },
    });

    res.status(200).json({ data: pos, meta: { count: pos.length, requestId: req.id } });
  }),
);

purchaseOrderRoutes.post(
  '/',
  requireAuth,
  requirePermission('purchase_orders.create'),
  validateRequest({ body: CreatePurchaseOrderSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const {
      projectId,
      vendorId,
      requisitionId,
      designVersionId,
      orderType,
      deliveryAddress,
      expectedDeliveryDate,
      paymentTerms,
      shippingTerms,
      freightAmount,
      retentionPercentage,
      advancePercentage,
      items,
    } = req.body;

    const [project, vendor] = await Promise.all([
      prisma.project.findFirst({ where: { id: projectId, organisationId } }),
      prisma.vendor.findFirst({ where: { id: vendorId, organisationId } }),
    ]);
    if (!project) throw new NotFoundError('Project not found');
    if (!vendor) throw new NotFoundError('Vendor not found');

    if (designVersionId) {
      const designVersion = await prisma.designVersion.findFirst({
        where: { id: designVersionId, organisationId },
      });
      if (!designVersion) throw new NotFoundError('Design drawing version not found');
      if (designVersion.internalReviewStatus !== 'APPROVED') {
        throw new BadRequestError('Custom fabrication POs require an APPROVED drawing version');
      }
    }

    const poNumber = await generateProcurementNumber(organisationId, 'PO');

    let subtotal = 0;
    let totalTax = 0;

    const poItemsData = items.map((it: any) => {
      const lineSub = it.quantity * it.unitRate;
      const tax = (lineSub * it.taxRate) / 100.0;
      const lineTot = lineSub + tax;

      subtotal += lineSub;
      totalTax += tax;

      return {
        materialId: it.materialId,
        prItemId: it.prItemId || null,
        description: it.description,
        quantity: new Prisma.Decimal(it.quantity),
        unitRate: new Prisma.Decimal(it.unitRate),
        taxRate: new Prisma.Decimal(it.taxRate),
        taxAmount: new Prisma.Decimal(tax),
        lineTotal: new Prisma.Decimal(lineTot),
      };
    });

    const grandTotal = subtotal + totalTax + Number(freightAmount || 0);

    const po = await prisma.purchaseOrder.create({
      data: {
        organisationId,
        poNumber,
        revisionNumber: 0,
        projectId,
        vendorId,
        requisitionId: requisitionId || null,
        designVersionId: designVersionId || null,
        orderType,
        status: 'DRAFT',
        deliveryAddress,
        expectedDeliveryDate: new Date(expectedDeliveryDate),
        paymentTerms,
        shippingTerms,
        subtotalAmount: new Prisma.Decimal(subtotal),
        taxAmount: new Prisma.Decimal(totalTax),
        freightAmount: new Prisma.Decimal(freightAmount || 0),
        totalAmount: new Prisma.Decimal(grandTotal),
        retentionPercentage: new Prisma.Decimal(retentionPercentage || 0),
        advancePercentage: new Prisma.Decimal(advancePercentage || 0),
        createdByUserId: userId,
        items: { create: poItemsData },
      },
      include: { items: { include: { material: true } } },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'purchase_order.created',
      resourceType: 'PurchaseOrder',
      resourceId: po.id,
      metadataJson: {
        description: `Drafted PO ${poNumber} for vendor ${vendor.name} (₹${grandTotal.toFixed(2)})`,
      },
      afterJson: po as any,
    });

    res.status(201).json({ data: po, meta: { requestId: req.id } });
  }),
);

purchaseOrderRoutes.get(
  '/:id',
  requireAuth,
  requirePermission('purchase_orders.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const po = await prisma.purchaseOrder.findFirst({
      where: { id, organisationId },
      include: {
        project: true,
        vendor: true,
        designVersion: { include: { designPackage: true, attachments: true } },
        items: { include: { material: true } },
        approvals: {
          include: { approver: { select: { id: true, name: true, email: true } } },
          orderBy: { tierLevel: 'asc' },
        },
        grns: { include: { items: true }, orderBy: { createdAt: 'desc' } },
        invoices: { orderBy: { createdAt: 'desc' } },
        payments: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!po) throw new NotFoundError('Purchase Order not found');

    res.status(200).json({ data: po, meta: { requestId: req.id } });
  }),
);

purchaseOrderRoutes.post(
  '/:id/submit-approval',
  requireAuth,
  requirePermission('purchase_orders.create'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const po = await prisma.purchaseOrder.findFirst({ where: { id, organisationId } });
    if (!po) throw new NotFoundError('Purchase Order not found');
    if (po.status !== 'DRAFT') {
      throw new BadRequestError(`Cannot submit PO in ${po.status} status`);
    }

    const updated = await prisma.purchaseOrder.update({
      where: { id },
      data: { status: 'PENDING_APPROVAL' },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'purchase_order.submitted_for_approval',
      resourceType: 'PurchaseOrder',
      resourceId: id,
      metadataJson: { description: `Submitted PO ${po.poNumber} for tiered approvals` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);

purchaseOrderRoutes.post(
  '/:id/approve',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const userPermissions = req.auth!.permissions || [];
    const { id } = req.params;
    const { comments } = req.body;

    const po = await prisma.purchaseOrder.findFirst({
      where: { id, organisationId },
      include: { approvals: true },
    });
    if (!po) throw new NotFoundError('Purchase Order not found');
    if (po.status !== 'PENDING_APPROVAL') {
      throw new BadRequestError(`Cannot approve PO in ${po.status} status`);
    }
    if (po.createdByUserId === userId) {
      throw new ForbiddenError('Separation of duties: PO creator cannot approve their own Purchase Order');
    }

    const config = await getOrganisationProcurementConfig(organisationId);
    const poAmount = Number(po.totalAmount);
    const tier1Limit = Number(config.tier1ThresholdAmount);
    const tier2Limit = Number(config.tier2ThresholdAmount);

    let requiredTiers = 1;
    if (poAmount > tier2Limit) {
      requiredTiers = 3;
    } else if (poAmount > tier1Limit) {
      requiredTiers = 2;
    }

    const approvedTiers = new Set(
      po.approvals.filter((a) => a.status === 'APPROVED').map((a) => a.tierLevel),
    );
    let nextTier = 1;
    while (approvedTiers.has(nextTier)) {
      nextTier++;
    }

    if (nextTier > requiredTiers) {
      throw new BadRequestError('All required approval tiers have already been completed');
    }

    const requiredPermission =
      nextTier === 1
        ? 'purchase_orders.approve_tier1'
        : nextTier === 2
          ? 'purchase_orders.approve_tier2'
          : 'purchase_orders.approve_tier3';

    if (!userPermissions.includes(requiredPermission)) {
      throw new ForbiddenError(
        `Missing permission ${requiredPermission} required to sign off Tier ${nextTier} approval`,
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.purchaseOrderApproval.create({
        data: {
          poId: id,
          tierLevel: nextTier,
          approverUserId: userId,
          status: 'APPROVED',
          comments,
          actionDate: new Date(),
        },
      });

      if (nextTier === requiredTiers) {
        await tx.purchaseOrder.update({ where: { id }, data: { status: 'APPROVED' } });
      }
    });

    const isFullyApproved = nextTier === requiredTiers;

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'purchase_order.approved',
      resourceType: 'PurchaseOrder',
      resourceId: id,
      metadataJson: {
        description: `Approved Tier ${nextTier} on PO ${po.poNumber} (${isFullyApproved ? 'Fully Approved' : 'Awaiting Next Tier'})`,
      },
    });

    res.status(200).json({
      data: {
        poId: id,
        tierApproved: nextTier,
        isFullyApproved,
        status: isFullyApproved ? 'APPROVED' : 'PENDING_APPROVAL',
      },
      meta: { requestId: req.id },
    });
  }),
);

purchaseOrderRoutes.post(
  '/:id/dispatch',
  requireAuth,
  requirePermission('purchase_orders.dispatch'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const po = await prisma.purchaseOrder.findFirst({
      where: { id, organisationId },
      include: { vendor: true, project: true, items: { include: { material: true } } },
    });
    if (!po) throw new NotFoundError('Purchase Order not found');
    if (po.status !== 'APPROVED') {
      throw new BadRequestError(`Cannot dispatch PO in ${po.status} status. It must be APPROVED first.`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const dispatchedPo = await tx.purchaseOrder.update({
        where: { id },
        data: { status: 'DISPATCHED' },
      });

      await queueProcurementOutboxEvent(
        organisationId,
        'PO_CONFIRM',
        'PurchaseOrder',
        po.id,
        {
          poNumber: po.poNumber,
          vendorNumber: po.vendor.vendorNumber,
          totalAmount: Number(po.totalAmount),
          projectNumber: po.project.projectNumber,
          items: po.items.map((i) => ({
            sku: i.material.sku,
            quantity: Number(i.quantity),
            unitRate: Number(i.unitRate),
          })),
        },
        tx,
      );

      return dispatchedPo;
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'purchase_order.dispatched',
      resourceType: 'PurchaseOrder',
      resourceId: id,
      metadataJson: { description: `Dispatched PO ${po.poNumber} to vendor ${po.vendor.name}` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);
