import { Router, type Request, type Response } from 'express';
import { prisma } from '../../database/prisma.js';
import { requireAuth, requirePermission } from '../../common/middleware/auth.middleware.js';
import { validateRequest } from '../../common/middleware/validate.js';
import { NotFoundError, BadRequestError } from '../../common/errors/app-error.js';
import { recordAuditEvent } from '../../common/audit/audit.service.js';
import { Prisma } from '@prisma/client';
import {
  UpdateFinancialConfigSchema,
  CreateCustomerInvoiceSchema,
  CreateCustomerPaymentSchema,
} from './finance.schemas.js';
import {
  asyncHandler,
  generateFinanceNumber,
  getOrganisationFinancialConfig,
  round2,
} from './finance.service.js';

export const arAndConfigRoutes = Router();

// ------------------------------------------------------------------------------
// FINANCIAL CONFIGURATION
// ------------------------------------------------------------------------------
arAndConfigRoutes.get(
  '/config',
  requireAuth,
  requirePermission('finance.config.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const config = await getOrganisationFinancialConfig(req.auth!.organisationId!);
    res.status(200).json({ data: config, meta: { requestId: req.id } });
  }),
);

arAndConfigRoutes.patch(
  '/config',
  requireAuth,
  requirePermission('finance.config.manage'),
  validateRequest({ body: UpdateFinancialConfigSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const body = req.body;
    const data: any = { ...body };
    if (body.defaultGstRate !== undefined) {
      data.defaultGstRate = new Prisma.Decimal(body.defaultGstRate);
    }
    if (body.expenseApprovalThreshold !== undefined) {
      data.expenseApprovalThreshold = new Prisma.Decimal(body.expenseApprovalThreshold);
    }

    const updated = await prisma.organisationFinancialConfig.upsert({
      where: { organisationId },
      create: { organisationId, ...data },
      update: data,
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'finance.config_updated',
      resourceType: 'OrganisationFinancialConfig',
      resourceId: updated.id,
      metadataJson: { description: 'Updated organisation financial configuration' },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);

// ------------------------------------------------------------------------------
// CUSTOMER INVOICING (AR)
// ------------------------------------------------------------------------------
arAndConfigRoutes.get(
  '/invoices',
  requireAuth,
  requirePermission('finance.invoices.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { projectId, customerId, status } = req.query;

    const where: Prisma.CustomerInvoiceWhereInput = { organisationId };
    if (projectId) where.projectId = String(projectId);
    if (customerId) where.customerId = String(customerId);
    if (status) where.status = String(status);

    const invoices = await prisma.customerInvoice.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        project: { select: { id: true, name: true, projectNumber: true } },
        milestone: { select: { id: true, name: true } },
        _count: { select: { items: true, allocations: true } },
      },
    });

    res.status(200).json({ data: invoices, meta: { count: invoices.length, requestId: req.id } });
  }),
);

arAndConfigRoutes.post(
  '/invoices',
  requireAuth,
  requirePermission('finance.invoices.create'),
  validateRequest({ body: CreateCustomerInvoiceSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const {
      projectId,
      quotationId,
      milestoneId,
      parentInvoiceId,
      customerId,
      invoiceType,
      issueDate,
      dueDate,
      notes,
      items,
    } = req.body;

    const [project, customer] = await Promise.all([
      prisma.project.findFirst({ where: { id: projectId, organisationId } }),
      prisma.customer.findFirst({ where: { id: customerId, organisationId } }),
    ]);
    if (!project) throw new NotFoundError('Project not found');
    if (!customer) throw new NotFoundError('Customer not found');

    const invoiceNumber = await generateFinanceNumber(organisationId, 'INV');

    let subtotal = 0;
    let totalTax = 0;

    const itemsData = items.map((it: any) => {
      const lineSub = round2(it.quantity * it.unitRate);
      const tax = round2((lineSub * it.taxRate) / 100.0);
      const lineTot = round2(lineSub + tax);
      subtotal = round2(subtotal + lineSub);
      totalTax = round2(totalTax + tax);

      return {
        description: it.description,
        hsnSacCode: it.hsnSacCode || null,
        quantity: new Prisma.Decimal(it.quantity),
        unitRate: new Prisma.Decimal(it.unitRate),
        taxRate: new Prisma.Decimal(it.taxRate),
        taxAmount: new Prisma.Decimal(tax),
        lineTotal: new Prisma.Decimal(lineTot),
      };
    });

    const grandTotal = round2(subtotal + totalTax);

    const invoice = await prisma.customerInvoice.create({
      data: {
        organisationId,
        invoiceNumber,
        revisionNumber: 0,
        projectId,
        quotationId: quotationId || null,
        milestoneId: milestoneId || null,
        parentInvoiceId: parentInvoiceId || null,
        customerId,
        invoiceType,
        status: 'DRAFT',
        issueDate: issueDate ? new Date(issueDate) : new Date(),
        dueDate: new Date(dueDate),
        subtotalAmount: new Prisma.Decimal(subtotal),
        taxAmount: new Prisma.Decimal(totalTax),
        totalAmount: new Prisma.Decimal(grandTotal),
        notes,
        createdByUserId: userId,
        items: { create: itemsData },
      },
      include: { items: true },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'finance.invoice_created',
      resourceType: 'CustomerInvoice',
      resourceId: invoice.id,
      metadataJson: { description: `Created draft ${invoiceType} invoice ${invoiceNumber} (₹${grandTotal})` },
      afterJson: invoice as any,
    });

    res.status(201).json({ data: invoice, meta: { requestId: req.id } });
  }),
);

arAndConfigRoutes.get(
  '/invoices/:id',
  requireAuth,
  requirePermission('finance.invoices.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const invoice = await prisma.customerInvoice.findFirst({
      where: { id, organisationId },
      include: {
        project: true,
        milestone: true,
        items: true,
        allocations: { include: { payment: true } },
      },
    });
    if (!invoice) throw new NotFoundError('Customer invoice not found');

    res.status(200).json({ data: invoice, meta: { requestId: req.id } });
  }),
);

arAndConfigRoutes.post(
  '/invoices/:id/issue',
  requireAuth,
  requirePermission('finance.invoices.issue'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const invoice = await prisma.customerInvoice.findFirst({ where: { id, organisationId } });
    if (!invoice) throw new NotFoundError('Customer invoice not found');
    if (invoice.status !== 'DRAFT') {
      throw new BadRequestError(`Cannot issue invoice in ${invoice.status} status`);
    }

    const updated = await prisma.customerInvoice.update({
      where: { id },
      data: { status: 'ISSUED', issueDate: new Date() },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'finance.invoice_issued',
      resourceType: 'CustomerInvoice',
      resourceId: id,
      metadataJson: { description: `Issued customer invoice ${invoice.invoiceNumber} (locked)` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);

// ------------------------------------------------------------------------------
// ACCOUNTS RECEIVABLE (CUSTOMER PAYMENTS & ALLOCATIONS)
// ------------------------------------------------------------------------------
arAndConfigRoutes.get(
  '/customer-payments',
  requireAuth,
  requirePermission('finance.payments.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { customerId, projectId } = req.query;

    const where: Prisma.CustomerPaymentWhereInput = { organisationId };
    if (customerId) where.customerId = String(customerId);
    if (projectId) where.projectId = String(projectId);

    const payments = await prisma.customerPayment.findMany({
      where,
      orderBy: { paymentDate: 'desc' },
      include: {
        project: { select: { id: true, name: true, projectNumber: true } },
        allocations: {
          include: { invoice: { select: { id: true, invoiceNumber: true, totalAmount: true } } },
        },
      },
    });

    res.status(200).json({ data: payments, meta: { count: payments.length, requestId: req.id } });
  }),
);

arAndConfigRoutes.post(
  '/customer-payments',
  requireAuth,
  requirePermission('finance.payments.create'),
  validateRequest({ body: CreateCustomerPaymentSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const {
      customerId,
      projectId,
      paymentType,
      amount,
      paymentMode,
      paymentReference,
      paymentDate,
      remarks,
      allocations,
    } = req.body;

    const customer = await prisma.customer.findFirst({ where: { id: customerId, organisationId } });
    if (!customer) throw new NotFoundError('Customer not found');

    const totalAllocated = (allocations || []).reduce(
      (sum: number, a: any) => round2(sum + Number(a.allocatedAmount)),
      0,
    );
    if (totalAllocated > amount + 0.001) {
      throw new BadRequestError('Total allocated amount cannot exceed payment amount');
    }

    const paymentNumber = await generateFinanceNumber(organisationId, 'REC');
    const unallocated = round2(amount - totalAllocated);

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.customerPayment.create({
        data: {
          organisationId,
          paymentNumber,
          customerId,
          projectId: projectId || null,
          paymentType,
          amount: new Prisma.Decimal(amount),
          allocatedAmount: new Prisma.Decimal(totalAllocated),
          unallocatedAmount: new Prisma.Decimal(unallocated),
          paymentMode,
          paymentReference,
          paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
          settlementStatus: 'RECORDED',
          remarks,
          createdByUserId: userId,
        },
      });

      for (const alloc of allocations || []) {
        const inv = await tx.customerInvoice.findFirst({
          where: { id: alloc.invoiceId, organisationId, customerId },
        });
        if (!inv) throw new NotFoundError(`Invoice ${alloc.invoiceId} not found for customer`);
        if (inv.status === 'DRAFT' || inv.status === 'CANCELLED') {
          throw new BadRequestError(`Cannot allocate payment to ${inv.status} invoice`);
        }
        const remainingBalance = round2(Number(inv.totalAmount) - Number(inv.paidAmount));
        if (Number(alloc.allocatedAmount) > remainingBalance + 0.001) {
          throw new BadRequestError(
            `Allocation ₹${alloc.allocatedAmount} exceeds remaining invoice balance ₹${remainingBalance}`,
          );
        }

        await tx.customerPaymentAllocation.create({
          data: {
            paymentId: payment.id,
            invoiceId: inv.id,
            allocatedAmount: new Prisma.Decimal(alloc.allocatedAmount),
          },
        });

        const newPaid = round2(Number(inv.paidAmount) + Number(alloc.allocatedAmount));
        const nextStatus = newPaid >= Number(inv.totalAmount) ? 'PAID' : 'PARTIALLY_PAID';
        await tx.customerInvoice.update({
          where: { id: inv.id },
          data: { paidAmount: new Prisma.Decimal(newPaid), status: nextStatus },
        });
      }

      return payment;
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'finance.customer_payment_recorded',
      resourceType: 'CustomerPayment',
      resourceId: result.id,
      metadataJson: {
        description: `Recorded customer payment ${paymentNumber} of ₹${amount} (Unallocated advance: ₹${unallocated})`,
      },
    });

    res.status(201).json({ data: result, meta: { requestId: req.id } });
  }),
);
