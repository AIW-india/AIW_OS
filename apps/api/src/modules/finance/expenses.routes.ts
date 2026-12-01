import { Router, type Request, type Response } from 'express';
import { prisma } from '../../database/prisma.js';
import { requireAuth, requirePermission } from '../../common/middleware/auth.middleware.js';
import { validateRequest } from '../../common/middleware/validate.js';
import { NotFoundError, BadRequestError, ForbiddenError } from '../../common/errors/app-error.js';
import { recordAuditEvent } from '../../common/audit/audit.service.js';
import { Prisma } from '@prisma/client';
import { CreateExpenseClaimSchema } from './finance.schemas.js';
import { asyncHandler, generateFinanceNumber } from './finance.service.js';

export const expenseRoutes = Router();

expenseRoutes.get(
  '/expense-categories',
  requireAuth,
  requirePermission('finance.expenses.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    let categories = await prisma.expenseCategory.findMany({
      where: { organisationId, isActive: true },
      orderBy: { name: 'asc' },
    });

    if (categories.length === 0) {
      await prisma.expenseCategory.createMany({
        data: [
          { organisationId, name: 'Site Expense', code: 'SITE_EXPENSE' },
          { organisationId, name: 'Travel & Conveyance', code: 'TRAVEL' },
          { organisationId, name: 'Office Expense', code: 'OFFICE_EXPENSE' },
          { organisationId, name: 'Utilities', code: 'UTILITIES' },
          { organisationId, name: 'Miscellaneous', code: 'MISCELLANEOUS' },
        ],
        skipDuplicates: true,
      });
      categories = await prisma.expenseCategory.findMany({
        where: { organisationId, isActive: true },
        orderBy: { name: 'asc' },
      });
    }

    res.status(200).json({ data: categories, meta: { requestId: req.id } });
  }),
);

expenseRoutes.get(
  '/expenses',
  requireAuth,
  requirePermission('finance.expenses.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { projectId, status } = req.query;

    const where: Prisma.ExpenseClaimWhereInput = { organisationId };
    if (projectId) where.projectId = String(projectId);
    if (status) where.status = String(status);

    const expenses = await prisma.expenseClaim.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        project: { select: { id: true, name: true, projectNumber: true } },
        category: { select: { id: true, name: true, code: true } },
        submittedBy: { select: { id: true, name: true, email: true } },
        approvedBy: { select: { id: true, name: true } },
      },
    });

    res.status(200).json({ data: expenses, meta: { count: expenses.length, requestId: req.id } });
  }),
);

expenseRoutes.post(
  '/expenses',
  requireAuth,
  requirePermission('finance.expenses.create'),
  validateRequest({ body: CreateExpenseClaimSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const { projectId, categoryId, title, expenseDate, totalAmount, receiptFileUrl, remarks } =
      req.body;

    const category = await prisma.expenseCategory.findFirst({
      where: { id: categoryId, organisationId },
    });
    if (!category) throw new NotFoundError('Expense category not found');

    const claimNumber = await generateFinanceNumber(organisationId, 'EXP');

    const claim = await prisma.expenseClaim.create({
      data: {
        organisationId,
        claimNumber,
        projectId: projectId || null,
        categoryId,
        submittedByUserId: userId,
        title,
        expenseDate: new Date(expenseDate),
        totalAmount: new Prisma.Decimal(totalAmount),
        status: 'SUBMITTED',
        receiptFileUrl,
        remarks,
      },
      include: { category: true },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'finance.expense_submitted',
      resourceType: 'ExpenseClaim',
      resourceId: claim.id,
      metadataJson: { description: `Submitted expense claim ${claimNumber}: ${title} (₹${totalAmount})` },
    });

    res.status(201).json({ data: claim, meta: { requestId: req.id } });
  }),
);

expenseRoutes.post(
  '/expenses/:id/approve',
  requireAuth,
  requirePermission('finance.expenses.approve'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const userId = req.auth!.userId;
    const { id } = req.params;

    const claim = await prisma.expenseClaim.findFirst({ where: { id, organisationId } });
    if (!claim) throw new NotFoundError('Expense claim not found');
    if (claim.status !== 'SUBMITTED') {
      throw new BadRequestError(`Cannot approve expense in ${claim.status} status`);
    }
    if (claim.submittedByUserId === userId) {
      throw new ForbiddenError('Separation of duties: cannot approve your own expense claim');
    }

    const updated = await prisma.expenseClaim.update({
      where: { id },
      data: { status: 'APPROVED', approvedByUserId: userId, approvedAt: new Date() },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: userId,
      action: 'finance.expense_approved',
      resourceType: 'ExpenseClaim',
      resourceId: id,
      metadataJson: { description: `Approved expense claim ${claim.claimNumber}` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);

expenseRoutes.post(
  '/expenses/:id/reimburse',
  requireAuth,
  requirePermission('finance.expenses.reimburse'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const claim = await prisma.expenseClaim.findFirst({ where: { id, organisationId } });
    if (!claim) throw new NotFoundError('Expense claim not found');
    if (claim.status !== 'APPROVED') {
      throw new BadRequestError('Expense claim must be APPROVED before reimbursement');
    }

    const updated = await prisma.expenseClaim.update({
      where: { id },
      data: { status: 'REIMBURSED', reimbursedAt: new Date() },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'finance.expense_reimbursed',
      resourceType: 'ExpenseClaim',
      resourceId: id,
      metadataJson: { description: `Reimbursed expense claim ${claim.claimNumber}` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);
