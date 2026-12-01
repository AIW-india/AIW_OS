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
  CreateVendorInvoiceSchema,
  CreateVendorPaymentSchema,
  UpdateProcurementConfigSchema,
} from './procurement.schemas.js';
import {
  asyncHandler,
  generateProcurementNumber,
  getOrganisationProcurementConfig,
  queueProcurementOutboxEvent,
} from './procurement.service.js';

export const invoiceAndPaymentRoutes = Router();

invoiceAndPaymentRoutes.get(
  '/invoices',
  requireAuth,
  requirePermission('invoices.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { poId, vendorId, matchStatus, status } = req.query;

    const where: Prisma.VendorInvoiceWhereInput = { organisationId };
    if (poId) where.poId = String(poId);
    if (vendorId) where.vendorId = String(vendorId);
    if (matchStatus) where.matchStatus = String(matchStatus);
    if (status) where.status = String(status);

    const invoices = await prisma.vendorInvoice.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        vendor: { select: { id: true, name: true, vendorNumber: true } },
        purchaseOrder: { select: { id: true, poNumber: true, projectId: true } },
        _count: { select: { items: true, payments: true } },
      },
    });

    res.status(200).json({ data: invoices, meta: { count: invoices.length, requestId: req.id } });
  }),
);

invoiceAndPaymentRoutes.post(
  '/invoices',
  requireAuth,
  requirePermission('invoices.create'),
  validateRequest({ body: CreateVendorInvoiceSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const { poId, invoiceNumber, invoiceDate, receivedDate, invoiceFileUrl, items } = req.body;

    const po = await prisma.purchaseOrder.findFirst({
      where: { id: poId, organisationId },
      include: {
        items: true,
        vendor: true,
        grns: { where: { status: 'CERTIFIED' }, include: { items: true } },
      },
    });
    if (!po) throw new NotFoundError('Purchase Order not found');

    const duplicateInvoice = await prisma.vendorInvoice.findFirst({
      where: { organisationId, vendorId: po.vendorId, invoiceNumber },
    });
    if (duplicateInvoice) {
      throw new BadRequestError(`Duplicate invoice number ${invoiceNumber} for vendor ${po.vendor.name}`);
    }

    const config = await getOrganisationProcurementConfig(organisationId);
    const maxRounding = Number(config.maxRoundingVariance);

    let invoiceSubtotal = 0;
    let invoiceTax = 0;
    let hasVariance = false;
    const varianceNotes: string[] = [];
    const invoiceItemsData: any[] = [];

    for (const invItem of items) {
      const poItem = po.items.find((p) => p.id === invItem.poItemId);
      if (!poItem) {
        throw new BadRequestError(`Line item ${invItem.poItemId} does not belong to PO ${po.poNumber}`);
      }

      const lineSub = invItem.billedQty * invItem.unitRate;
      const tax = (lineSub * invItem.taxRate) / 100.0;
      const lineTot = lineSub + tax;

      invoiceSubtotal += lineSub;
      invoiceTax += tax;

      const priceVariance = Math.abs(Number(invItem.unitRate) - Number(poItem.unitRate));
      if (priceVariance > maxRounding) {
        hasVariance = true;
        varianceNotes.push(
          `Price variance on item ${poItem.id}: Billed ₹${invItem.unitRate} vs PO ₹${poItem.unitRate}`,
        );
      }

      const totalGrnAcceptedForLine = po.grns.reduce((sum, grn) => {
        const matchingGrnItem = grn.items.find((gi) => gi.poItemId === poItem.id);
        return sum + (matchingGrnItem ? Number(matchingGrnItem.acceptedQty) : 0);
      }, 0);

      const alreadyInvoicedQty = Number(poItem.invoicedQty);
      const availableAcceptedQty = totalGrnAcceptedForLine - alreadyInvoicedQty;

      if (invItem.billedQty > availableAcceptedQty + 0.0001) {
        hasVariance = true;
        varianceNotes.push(
          `Quantity variance on item ${poItem.id}: Billed ${invItem.billedQty} exceeds un-invoiced accepted GRN quantity (${availableAcceptedQty})`,
        );
      }

      invoiceItemsData.push({
        poItemId: invItem.poItemId,
        billedQty: new Prisma.Decimal(invItem.billedQty),
        unitRate: new Prisma.Decimal(invItem.unitRate),
        taxRate: new Prisma.Decimal(invItem.taxRate),
        taxAmount: new Prisma.Decimal(tax),
        lineTotal: new Prisma.Decimal(lineTot),
      });
    }

    const totalInvoiceAmount = invoiceSubtotal + invoiceTax;
    const retentionRate = Number(po.retentionPercentage || 0);
    const retentionDeduction = (totalInvoiceAmount * retentionRate) / 100.0;
    const netPayable = totalInvoiceAmount - retentionDeduction;

    const matchStatus = hasVariance ? 'VARIANCE_DETECTED' : 'PERFECT_MATCH';
    const invoiceStatus = hasVariance ? 'SUBMITTED' : 'VERIFIED';

    const result = await prisma.$transaction(async (tx) => {
      const inv = await tx.vendorInvoice.create({
        data: {
          organisationId,
          poId,
          vendorId: po.vendorId,
          invoiceNumber,
          invoiceDate: new Date(invoiceDate),
          receivedDate: receivedDate ? new Date(receivedDate) : new Date(),
          invoiceFileUrl,
          subtotalAmount: new Prisma.Decimal(invoiceSubtotal),
          taxAmount: new Prisma.Decimal(invoiceTax),
          totalAmount: new Prisma.Decimal(totalInvoiceAmount),
          retentionDeduction: new Prisma.Decimal(retentionDeduction),
          netPayableAmount: new Prisma.Decimal(netPayable),
          matchStatus,
          status: invoiceStatus,
          varianceNotes: varianceNotes.join('; ') || null,
          createdByUserId: userId,
          items: { create: invoiceItemsData },
        },
        include: { items: true },
      });

      for (const invItem of items) {
        const poItem = po.items.find((p) => p.id === invItem.poItemId);
        if (poItem) {
          const newInvoicedQty = Number(poItem.invoicedQty) + Number(invItem.billedQty);
          await tx.purchaseOrderItem.update({
            where: { id: invItem.poItemId },
            data: { invoicedQty: new Prisma.Decimal(newInvoicedQty) },
          });
        }
      }

      if (matchStatus === 'PERFECT_MATCH') {
        await queueProcurementOutboxEvent(
          organisationId,
          'INVOICE_POST',
          'VendorInvoice',
          inv.id,
          {
            invoiceNumber,
            vendorNumber: po.vendor.vendorNumber,
            poNumber: po.poNumber,
            totalAmount: totalInvoiceAmount,
            netPayable,
          },
          tx,
        );
      }

      return inv;
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'invoice.recorded',
      resourceType: 'VendorInvoice',
      resourceId: result.id,
      metadataJson: { description: `Recorded invoice ${invoiceNumber} against PO ${po.poNumber}: ${matchStatus}` },
    });

    res.status(201).json({ data: result, meta: { requestId: req.id } });
  }),
);

invoiceAndPaymentRoutes.get(
  '/invoices/:id',
  requireAuth,
  requirePermission('invoices.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const invoice = await prisma.vendorInvoice.findFirst({
      where: { id, organisationId },
      include: {
        vendor: true,
        purchaseOrder: { include: { project: true } },
        items: { include: { poItem: { include: { material: true } }, matches: true } },
        payments: true,
      },
    });

    if (!invoice) throw new NotFoundError('Invoice not found');

    res.status(200).json({ data: invoice, meta: { requestId: req.id } });
  }),
);

invoiceAndPaymentRoutes.post(
  '/invoices/:id/approve',
  requireAuth,
  requirePermission('invoices.verify'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const invoice = await prisma.vendorInvoice.findFirst({
      where: { id, organisationId },
      include: { purchaseOrder: true, vendor: true },
    });
    if (!invoice) throw new NotFoundError('Invoice not found');

    const updated = await prisma.$transaction(async (tx) => {
      const inv = await tx.vendorInvoice.update({
        where: { id },
        data: { status: 'APPROVED_FOR_PAYMENT', matchStatus: 'EXCEPTION_APPROVED' },
      });

      await queueProcurementOutboxEvent(
        organisationId,
        'INVOICE_POST',
        'VendorInvoice',
        inv.id,
        {
          invoiceNumber: inv.invoiceNumber,
          vendorNumber: invoice.vendor.vendorNumber,
          poNumber: invoice.purchaseOrder.poNumber,
          totalAmount: Number(inv.totalAmount),
          netPayable: Number(inv.netPayableAmount),
        },
        tx,
      );

      return inv;
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'invoice.exception_approved',
      resourceType: 'VendorInvoice',
      resourceId: id,
      metadataJson: { description: `Approved invoice ${invoice.invoiceNumber} with exception` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);

invoiceAndPaymentRoutes.get(
  '/payments',
  requireAuth,
  requirePermission('payments.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { vendorId, poId, invoiceId } = req.query;

    const where: Prisma.VendorPaymentWhereInput = { organisationId };
    if (vendorId) where.vendorId = String(vendorId);
    if (poId) where.poId = String(poId);
    if (invoiceId) where.invoiceId = String(invoiceId);

    const payments = await prisma.vendorPayment.findMany({
      where,
      orderBy: { paymentDate: 'desc' },
      include: {
        vendor: { select: { id: true, name: true, vendorNumber: true } },
        purchaseOrder: { select: { id: true, poNumber: true } },
        invoice: { select: { id: true, invoiceNumber: true } },
      },
    });

    res.status(200).json({ data: payments, meta: { count: payments.length, requestId: req.id } });
  }),
);

invoiceAndPaymentRoutes.post(
  '/payments',
  requireAuth,
  requirePermission('payments.create'),
  validateRequest({ body: CreateVendorPaymentSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const {
      vendorId,
      poId,
      invoiceId,
      paymentType,
      amount,
      paymentMode,
      paymentReference,
      paymentDate,
      remarks,
    } = req.body;

    const vendor = await prisma.vendor.findFirst({ where: { id: vendorId, organisationId } });
    if (!vendor) throw new NotFoundError('Vendor not found');

    const paymentNumber = await generateProcurementNumber(organisationId, 'PAY');

    const payment = await prisma.$transaction(async (tx) => {
      if (invoiceId) {
        const inv = await tx.vendorInvoice.findFirst({
          where: { id: invoiceId, organisationId, vendorId },
        });
        if (!inv) {
          throw new NotFoundError('Linked vendor invoice not found for this vendor/organisation');
        }
        const newPaid = Number(inv.paidAmount) + amount;
        const isFullyPaid = newPaid >= Number(inv.netPayableAmount);
        await tx.vendorInvoice.update({
          where: { id: invoiceId },
          data: {
            paidAmount: new Prisma.Decimal(newPaid),
            status: isFullyPaid ? 'PAID' : 'PARTIALLY_PAID',
          },
        });
      }

      const pay = await tx.vendorPayment.create({
        data: {
          organisationId,
          paymentNumber,
          vendorId,
          poId: poId || null,
          invoiceId: invoiceId || null,
          paymentType,
          amount: new Prisma.Decimal(amount),
          paymentMode,
          paymentReference,
          paymentDate: new Date(paymentDate),
          status: 'PAID',
          remarks,
          createdByUserId: userId,
        },
      });

      await queueProcurementOutboxEvent(
        organisationId,
        'PAYMENT_RECORD',
        'VendorPayment',
        pay.id,
        {
          paymentNumber,
          vendorNumber: vendor.vendorNumber,
          amount,
          paymentMode,
          paymentReference,
        },
        tx,
      );

      return pay;
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'vendor_payment.recorded',
      resourceType: 'VendorPayment',
      resourceId: payment.id,
      metadataJson: {
        description: `Recorded payment ${paymentNumber} of ₹${amount} to ${vendor.name} (${paymentMode})`,
      },
    });

    res.status(201).json({ data: payment, meta: { requestId: req.id } });
  }),
);

invoiceAndPaymentRoutes.get(
  '/dashboard/metrics',
  requireAuth,
  requirePermission('procurement.analytics'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { projectId } = req.query;

    const poWhere: Prisma.PurchaseOrderWhereInput = { organisationId };
    const invWhere: Prisma.VendorInvoiceWhereInput = { organisationId };
    const payWhere: Prisma.VendorPaymentWhereInput = { organisationId };
    const prWhere: Prisma.PurchaseRequisitionWhereInput = { organisationId };

    if (projectId) {
      poWhere.projectId = String(projectId);
      prWhere.projectId = String(projectId);
      invWhere.purchaseOrder = { projectId: String(projectId) };
      payWhere.purchaseOrder = { projectId: String(projectId) };
    }

    const [allPos, allInvoices, allPayments, pendingPrCount, activeVendorCount] =
      await Promise.all([
        prisma.purchaseOrder.findMany({
          where: poWhere,
          select: { status: true, totalAmount: true, items: true },
        }),
        prisma.vendorInvoice.findMany({
          where: invWhere,
          select: { status: true, totalAmount: true, netPayableAmount: true, retentionDeduction: true },
        }),
        prisma.vendorPayment.findMany({
          where: payWhere,
          select: { amount: true, paymentType: true },
        }),
        prisma.purchaseRequisition.count({ where: { ...prWhere, status: 'SUBMITTED' } }),
        prisma.vendor.count({ where: { organisationId, status: 'ACTIVE' } }),
      ]);

    const approvedPos = allPos.filter((p) =>
      ['APPROVED', 'DISPATCHED', 'PARTIALLY_RECEIVED', 'COMPLETED'].includes(p.status),
    );
    const committedCost = approvedPos.reduce((sum, p) => sum + Number(p.totalAmount), 0);

    const receivedCost = approvedPos.reduce((sum, p) => {
      const lineCost = p.items.reduce(
        (lSum, item) => lSum + Number(item.receivedQty) * Number(item.unitRate),
        0,
      );
      return sum + lineCost;
    }, 0);

    const invoicedCost = allInvoices.reduce((sum, i) => sum + Number(i.totalAmount), 0);
    const totalRetentionHeld = allInvoices.reduce(
      (sum, i) => sum + Number(i.retentionDeduction),
      0,
    );
    const paidCost = allPayments.reduce((sum, p) => sum + Number(p.amount), 0);

    res.status(200).json({
      data: {
        committedCost,
        receivedCost,
        invoicedCost,
        paidCost,
        totalRetentionHeld,
        activeVendorCount,
        pendingPrCount,
        totalPoCount: allPos.length,
      },
      meta: { requestId: req.id },
    });
  }),
);

invoiceAndPaymentRoutes.get(
  '/config',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const config = await getOrganisationProcurementConfig(organisationId);
    res.status(200).json({ data: config, meta: { requestId: req.id } });
  }),
);

invoiceAndPaymentRoutes.patch(
  '/config',
  requireAuth,
  requirePermission('procurement.config.manage'),
  validateRequest({ body: UpdateProcurementConfigSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const body = req.body;

    const data: any = {};
    if (body.tier1ThresholdAmount !== undefined)
      data.tier1ThresholdAmount = new Prisma.Decimal(body.tier1ThresholdAmount);
    if (body.tier2ThresholdAmount !== undefined)
      data.tier2ThresholdAmount = new Prisma.Decimal(body.tier2ThresholdAmount);
    if (body.priceTolerancePct !== undefined)
      data.priceTolerancePct = new Prisma.Decimal(body.priceTolerancePct);
    if (body.qtyTolerancePct !== undefined)
      data.qtyTolerancePct = new Prisma.Decimal(body.qtyTolerancePct);
    if (body.maxRoundingVariance !== undefined)
      data.maxRoundingVariance = new Prisma.Decimal(body.maxRoundingVariance);
    if (body.defaultRetentionPct !== undefined)
      data.defaultRetentionPct = new Prisma.Decimal(body.defaultRetentionPct);

    const updated = await prisma.organisationProcurementConfig.upsert({
      where: { organisationId },
      create: { organisationId, ...data },
      update: data,
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'procurement_config.updated',
      resourceType: 'OrganisationProcurementConfig',
      resourceId: updated.id,
      metadataJson: { description: `Updated procurement approval thresholds and tolerances` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);
