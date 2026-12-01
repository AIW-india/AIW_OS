import { Router, type Request, type Response } from 'express';
import { prisma } from '../../database/prisma.js';
import {
  requireAuth,
  requirePermission,
} from '../../common/middleware/auth.middleware.js';
import { validateRequest } from '../../common/middleware/validate.js';
import { NotFoundError } from '../../common/errors/app-error.js';
import { recordAuditEvent } from '../../common/audit/audit.service.js';
import { Prisma } from '@prisma/client';
import {
  CreateVendorSchema,
  UpdateVendorSchema,
  CreateVendorBankDetailSchema,
  CreateVendorContactSchema,
  CreateVendorMaterialRateSchema,
  CreateVendorReviewSchema,
} from './procurement.schemas.js';
import {
  asyncHandler,
  generateProcurementNumber,
  maskAccountNumber,
  queueProcurementOutboxEvent,
} from './procurement.service.js';

export const vendorRoutes = Router();

vendorRoutes.get(
  '/',
  requireAuth,
  requirePermission('vendors.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { category, status, search } = req.query;

    const where: Prisma.VendorWhereInput = { organisationId };
    if (category) where.category = String(category);
    if (status) where.status = String(status);
    if (search) {
      where.OR = [
        { name: { contains: String(search), mode: 'insensitive' } },
        { vendorNumber: { contains: String(search), mode: 'insensitive' } },
        { gstin: { contains: String(search), mode: 'insensitive' } },
        { primaryPhone: { contains: String(search), mode: 'insensitive' } },
      ];
    }

    const vendors = await prisma.vendor.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        contacts: { where: { isPrimary: true }, take: 1 },
        _count: { select: { purchaseOrders: true, materialRates: true } },
      },
    });

    res.status(200).json({
      data: vendors,
      meta: { count: vendors.length, requestId: req.id },
    });
  }),
);

vendorRoutes.post(
  '/',
  requireAuth,
  requirePermission('vendors.create'),
  validateRequest({ body: CreateVendorSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const body = req.body;

    const vendorNumber = await generateProcurementNumber(organisationId, 'VND');

    const vendor = await prisma.vendor.create({
      data: {
        ...body,
        organisationId,
        vendorNumber,
        createdByUserId: userId,
        status: 'DRAFT',
      },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'vendor.created',
      resourceType: 'Vendor',
      resourceId: vendor.id,
      metadataJson: { description: `Registered vendor ${vendor.name} (${vendorNumber})` },
      afterJson: vendor as any,
    });

    res.status(201).json({
      data: vendor,
      meta: { requestId: req.id },
    });
  }),
);

vendorRoutes.get(
  '/:id',
  requireAuth,
  requirePermission('vendors.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const vendor = await prisma.vendor.findFirst({
      where: { id, organisationId },
      include: {
        contacts: true,
        bankDetails: true,
        documents: true,
        materialRates: { include: { material: true } },
        performanceReviews: {
          include: { reviewedBy: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!vendor) throw new NotFoundError('Vendor not found');

    const sanitizedBankDetails = vendor.bankDetails.map((b) => ({
      ...b,
      accountNumber: maskAccountNumber(b.accountNumber),
    }));

    res.status(200).json({
      data: { ...vendor, bankDetails: sanitizedBankDetails },
      meta: { requestId: req.id },
    });
  }),
);

vendorRoutes.patch(
  '/:id',
  requireAuth,
  requirePermission('vendors.edit'),
  validateRequest({ body: UpdateVendorSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const existing = await prisma.vendor.findFirst({ where: { id, organisationId } });
    if (!existing) throw new NotFoundError('Vendor not found');

    const updated = await prisma.vendor.update({ where: { id }, data: req.body });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'vendor.updated',
      resourceType: 'Vendor',
      resourceId: id,
      metadataJson: { description: `Updated profile for vendor ${updated.name}` },
      beforeJson: existing as any,
      afterJson: updated as any,
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);

vendorRoutes.post(
  '/:id/verify',
  requireAuth,
  requirePermission('vendors.verify'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const vendor = await prisma.vendor.findFirst({ where: { id, organisationId } });
    if (!vendor) throw new NotFoundError('Vendor not found');

    const updated = await prisma.vendor.update({ where: { id }, data: { status: 'ACTIVE' } });

    await queueProcurementOutboxEvent(
      organisationId,
      'VENDOR_SYNC',
      'Vendor',
      vendor.id,
      {
        action: 'UPSERT',
        vendorId: vendor.id,
        vendorNumber: vendor.vendorNumber,
        name: vendor.name,
        gstin: vendor.gstin,
        pan: vendor.panNumber,
        phone: vendor.primaryPhone,
        email: vendor.primaryEmail,
      },
    );

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'vendor.verified',
      resourceType: 'Vendor',
      resourceId: id,
      metadataJson: { description: `Verified and activated vendor ${vendor.name}` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);

vendorRoutes.get(
  '/:id/bank-details',
  requireAuth,
  requirePermission('vendors.manage_sensitive'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const vendor = await prisma.vendor.findFirst({
      where: { id, organisationId },
      include: { bankDetails: true },
    });
    if (!vendor) throw new NotFoundError('Vendor not found');

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'vendor.bank_details_viewed',
      resourceType: 'Vendor',
      resourceId: id,
      metadataJson: { description: `Accessed unmasked sensitive bank details for vendor ${vendor.name}` },
    });

    res.status(200).json({ data: vendor.bankDetails, meta: { requestId: req.id } });
  }),
);

vendorRoutes.post(
  '/:id/bank-details',
  requireAuth,
  requirePermission('vendors.manage_sensitive'),
  validateRequest({ body: CreateVendorBankDetailSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id: vendorId } = req.params;

    const vendor = await prisma.vendor.findFirst({ where: { id: vendorId, organisationId } });
    if (!vendor) throw new NotFoundError('Vendor not found');

    const bankDetail = await prisma.vendorBankDetail.create({
      data: {
        ...req.body,
        vendorId,
        isVerified: true,
        verifiedAt: new Date(),
        verifiedByUserId: req.auth!.userId,
      },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'vendor.bank_details_added',
      resourceType: 'VendorBankDetail',
      resourceId: bankDetail.id,
      metadataJson: { description: `Added bank account (${bankDetail.bankName}) for vendor ${vendor.name}` },
    });

    res.status(201).json({ data: bankDetail, meta: { requestId: req.id } });
  }),
);

vendorRoutes.post(
  '/:id/contacts',
  requireAuth,
  requirePermission('vendors.edit'),
  validateRequest({ body: CreateVendorContactSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id: vendorId } = req.params;

    const vendor = await prisma.vendor.findFirst({ where: { id: vendorId, organisationId } });
    if (!vendor) throw new NotFoundError('Vendor not found');

    const contact = await prisma.vendorContact.create({ data: { ...req.body, vendorId } });
    res.status(201).json({ data: contact, meta: { requestId: req.id } });
  }),
);

vendorRoutes.post(
  '/:id/rates',
  requireAuth,
  requirePermission('vendors.edit'),
  validateRequest({ body: CreateVendorMaterialRateSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id: vendorId } = req.params;
    const { materialId, unitRate, leadTimeDays, minOrderQty, validUntil, isPreferred } = req.body;

    const vendor = await prisma.vendor.findFirst({ where: { id: vendorId, organisationId } });
    if (!vendor) throw new NotFoundError('Vendor not found');

    const rate = await prisma.vendorMaterialPrice.upsert({
      where: { vendorId_materialId: { vendorId, materialId } },
      create: {
        vendorId,
        materialId,
        unitRate: new Prisma.Decimal(unitRate),
        leadTimeDays,
        minOrderQty: minOrderQty ? new Prisma.Decimal(minOrderQty) : null,
        validUntil: validUntil ? new Date(validUntil) : null,
        isPreferred,
      },
      update: {
        unitRate: new Prisma.Decimal(unitRate),
        leadTimeDays,
        minOrderQty: minOrderQty ? new Prisma.Decimal(minOrderQty) : null,
        validUntil: validUntil ? new Date(validUntil) : null,
        isPreferred,
      },
    });

    res.status(200).json({ data: rate, meta: { requestId: req.id } });
  }),
);

vendorRoutes.post(
  '/:id/reviews',
  requireAuth,
  requirePermission('vendors.edit'),
  validateRequest({ body: CreateVendorReviewSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id: vendorId } = req.params;
    const { qualityScore, deliveryScore, pricingScore, communicationScore, reviewNotes, projectId } = req.body;

    const vendor = await prisma.vendor.findFirst({ where: { id: vendorId, organisationId } });
    if (!vendor) throw new NotFoundError('Vendor not found');

    const overallRating = (qualityScore + deliveryScore + pricingScore + communicationScore) / 4.0;

    const review = await prisma.vendorPerformanceReview.create({
      data: {
        vendorId,
        projectId,
        qualityScore,
        deliveryScore,
        pricingScore,
        communicationScore,
        overallRating: new Prisma.Decimal(overallRating),
        reviewNotes,
        reviewedByUserId: req.auth!.userId,
      },
    });

    const allReviews = await prisma.vendorPerformanceReview.findMany({
      where: { vendorId },
      select: { overallRating: true },
    });
    const avgRating =
      allReviews.reduce((sum, r) => sum + Number(r.overallRating), 0) / allReviews.length;

    await prisma.vendor.update({
      where: { id: vendorId },
      data: { rating: new Prisma.Decimal(avgRating) },
    });

    res.status(201).json({ data: review, meta: { requestId: req.id } });
  }),
);
