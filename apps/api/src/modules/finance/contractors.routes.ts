import { Router, type Request, type Response } from 'express';
import { prisma } from '../../database/prisma.js';
import { requireAuth, requirePermission } from '../../common/middleware/auth.middleware.js';
import { validateRequest } from '../../common/middleware/validate.js';
import { NotFoundError, BadRequestError, ForbiddenError } from '../../common/errors/app-error.js';
import { recordAuditEvent } from '../../common/audit/audit.service.js';
import { Prisma } from '@prisma/client';
import {
  CreateContractorCertificateSchema,
  CreateContractorPaymentSchema,
} from './finance.schemas.js';
import { asyncHandler, generateFinanceNumber, round2 } from './finance.service.js';

export const contractorRoutes = Router();

contractorRoutes.get(
  '/contractor-certificates',
  requireAuth,
  requirePermission('finance.contractors.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { projectId, vendorId, status } = req.query;

    const where: Prisma.ContractorWorkCertificateWhereInput = { organisationId };
    if (projectId) where.projectId = String(projectId);
    if (vendorId) where.vendorId = String(vendorId);
    if (status) where.status = String(status);

    const certs = await prisma.contractorWorkCertificate.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        project: { select: { id: true, name: true, projectNumber: true } },
        milestone: { select: { id: true, name: true } },
        vendor: { select: { id: true, name: true, vendorNumber: true } },
      },
    });

    res.status(200).json({ data: certs, meta: { count: certs.length, requestId: req.id } });
  }),
);

contractorRoutes.post(
  '/contractor-certificates',
  requireAuth,
  requirePermission('finance.contractors.create'),
  validateRequest({ body: CreateContractorCertificateSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const {
      projectId,
      milestoneId,
      vendorId,
      workDescription,
      approvedQty,
      contractRate,
      retentionPct,
      advanceRecovery,
    } = req.body;

    const [project, vendor] = await Promise.all([
      prisma.project.findFirst({ where: { id: projectId, organisationId } }),
      prisma.vendor.findFirst({ where: { id: vendorId, organisationId } }),
    ]);
    if (!project) throw new NotFoundError('Project not found');
    if (!vendor) throw new NotFoundError('Contractor vendor not found');

    const grossAmount = round2(approvedQty * contractRate);
    const retentionAmount = round2((grossAmount * retentionPct) / 100.0);
    const netPayableAmount = round2(grossAmount - retentionAmount - advanceRecovery);
    if (netPayableAmount < 0) {
      throw new BadRequestError('Net payable amount cannot be negative');
    }

    const certificateNumber = await generateFinanceNumber(organisationId, 'CWC');

    const cert = await prisma.contractorWorkCertificate.create({
      data: {
        organisationId,
        certificateNumber,
        projectId,
        milestoneId: milestoneId || null,
        vendorId,
        workDescription,
        approvedQty: new Prisma.Decimal(approvedQty),
        contractRate: new Prisma.Decimal(contractRate),
        grossAmount: new Prisma.Decimal(grossAmount),
        retentionPct: new Prisma.Decimal(retentionPct),
        retentionAmount: new Prisma.Decimal(retentionAmount),
        advanceRecovery: new Prisma.Decimal(advanceRecovery),
        netPayableAmount: new Prisma.Decimal(netPayableAmount),
        status: 'SUBMITTED',
      },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'finance.contractor_certificate_created',
      resourceType: 'ContractorWorkCertificate',
      resourceId: cert.id,
      metadataJson: { description: `Created contractor certificate ${certificateNumber} (Net ₹${netPayableAmount})` },
    });

    res.status(201).json({ data: cert, meta: { requestId: req.id } });
  }),
);

contractorRoutes.post(
  '/contractor-certificates/:id/certify',
  requireAuth,
  requirePermission('finance.contractors.certify'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const cert = await prisma.contractorWorkCertificate.findFirst({ where: { id, organisationId } });
    if (!cert) throw new NotFoundError('Contractor work certificate not found');
    if (cert.status !== 'SUBMITTED') {
      throw new BadRequestError(`Cannot certify certificate in ${cert.status} status`);
    }

    const updated = await prisma.contractorWorkCertificate.update({
      where: { id },
      data: { status: 'CERTIFIED', certifiedByUserId: req.auth!.userId },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'finance.contractor_certificate_certified',
      resourceType: 'ContractorWorkCertificate',
      resourceId: id,
      metadataJson: { description: `Certified contractor work certificate ${cert.certificateNumber}` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);

contractorRoutes.post(
  '/contractor-certificates/:id/approve',
  requireAuth,
  requirePermission('finance.contractors.approve'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const { id } = req.params;

    const cert = await prisma.contractorWorkCertificate.findFirst({ where: { id, organisationId } });
    if (!cert) throw new NotFoundError('Contractor work certificate not found');
    if (cert.status !== 'CERTIFIED') {
      throw new BadRequestError('Certificate must be CERTIFIED before approval');
    }
    if (cert.certifiedByUserId === userId) {
      throw new ForbiddenError('Separation of duties: certifier cannot approve their own certificate');
    }

    const updated = await prisma.contractorWorkCertificate.update({
      where: { id },
      data: { status: 'APPROVED', approvedByUserId: userId },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'finance.contractor_certificate_approved',
      resourceType: 'ContractorWorkCertificate',
      resourceId: id,
      metadataJson: { description: `Approved contractor work certificate ${cert.certificateNumber}` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);

contractorRoutes.get(
  '/contractor-payments',
  requireAuth,
  requirePermission('finance.contractors.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const payments = await prisma.contractorPayment.findMany({
      where: { organisationId },
      orderBy: { paymentDate: 'desc' },
      include: {
        vendor: { select: { id: true, name: true, vendorNumber: true } },
        certificate: { select: { id: true, certificateNumber: true, netPayableAmount: true } },
      },
    });
    res.status(200).json({ data: payments, meta: { count: payments.length, requestId: req.id } });
  }),
);

contractorRoutes.post(
  '/contractor-payments',
  requireAuth,
  requirePermission('finance.contractors.pay'),
  validateRequest({ body: CreateContractorPaymentSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const { certificateId, amount, paymentMode, paymentReference, paymentDate } = req.body;

    const cert = await prisma.contractorWorkCertificate.findFirst({
      where: { id: certificateId, organisationId },
    });
    if (!cert) throw new NotFoundError('Contractor work certificate not found');
    if (cert.status !== 'APPROVED') {
      throw new BadRequestError('Certificate must be APPROVED before recording payment');
    }
    if (amount > Number(cert.netPayableAmount) + 0.001) {
      throw new BadRequestError(
        `Payment amount ₹${amount} exceeds certified net payable ₹${Number(cert.netPayableAmount)}`,
      );
    }

    const paymentNumber = await generateFinanceNumber(organisationId, 'CPAY');

    const payment = await prisma.$transaction(async (tx) => {
      const pay = await tx.contractorPayment.create({
        data: {
          organisationId,
          paymentNumber,
          certificateId,
          vendorId: cert.vendorId,
          amount: new Prisma.Decimal(amount),
          paymentMode,
          paymentReference,
          paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
          settlementStatus: 'RECORDED',
          createdByUserId: userId,
        },
      });

      await tx.contractorWorkCertificate.update({
        where: { id: certificateId },
        data: { status: 'PAID' },
      });

      return pay;
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'finance.contractor_payment_recorded',
      resourceType: 'ContractorPayment',
      resourceId: payment.id,
      metadataJson: { description: `Recorded contractor payment ${paymentNumber} of ₹${amount}` },
    });

    res.status(201).json({ data: payment, meta: { requestId: req.id } });
  }),
);
