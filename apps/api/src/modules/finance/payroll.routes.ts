import { Router, type Request, type Response } from 'express';
import { prisma } from '../../database/prisma.js';
import { requireAuth, requirePermission } from '../../common/middleware/auth.middleware.js';
import { validateRequest } from '../../common/middleware/validate.js';
import { NotFoundError, BadRequestError } from '../../common/errors/app-error.js';
import { recordAuditEvent } from '../../common/audit/audit.service.js';
import { Prisma } from '@prisma/client';
import { UpsertSalaryStructureSchema, CreatePayrollRunSchema } from './finance.schemas.js';
import { asyncHandler, generateFinanceNumber, round2 } from './finance.service.js';

export const payrollRoutes = Router();

payrollRoutes.get(
  '/payroll/structures',
  requireAuth,
  requirePermission('finance.payroll.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const structures = await prisma.employeeSalaryStructure.findMany({
      where: { organisationId },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });
    res.status(200).json({ data: structures, meta: { requestId: req.id } });
  }),
);

payrollRoutes.put(
  '/payroll/structures/:userId',
  requireAuth,
  requirePermission('finance.payroll.manage'),
  validateRequest({ body: UpsertSalaryStructureSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { userId } = req.params;
    const body = req.body;

    const user = await prisma.user.findFirst({ where: { id: userId, organisationId } });
    if (!user) throw new NotFoundError('Employee not found in organisation');

    const structure = await prisma.employeeSalaryStructure.upsert({
      where: { userId },
      create: {
        organisationId,
        userId,
        basicSalary: new Prisma.Decimal(body.basicSalary),
        hra: new Prisma.Decimal(body.hra),
        specialAllowance: new Prisma.Decimal(body.specialAllowance),
        conveyanceAllowance: new Prisma.Decimal(body.conveyanceAllowance),
        pfDeduction: new Prisma.Decimal(body.pfDeduction),
        esiDeduction: new Prisma.Decimal(body.esiDeduction),
        ptDeduction: new Prisma.Decimal(body.ptDeduction),
        tdsDeduction: new Prisma.Decimal(body.tdsDeduction),
      },
      update: {
        basicSalary: new Prisma.Decimal(body.basicSalary),
        hra: new Prisma.Decimal(body.hra),
        specialAllowance: new Prisma.Decimal(body.specialAllowance),
        conveyanceAllowance: new Prisma.Decimal(body.conveyanceAllowance),
        pfDeduction: new Prisma.Decimal(body.pfDeduction),
        esiDeduction: new Prisma.Decimal(body.esiDeduction),
        ptDeduction: new Prisma.Decimal(body.ptDeduction),
        tdsDeduction: new Prisma.Decimal(body.tdsDeduction),
      },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'finance.salary_structure_updated',
      resourceType: 'EmployeeSalaryStructure',
      resourceId: structure.id,
      metadataJson: { description: `Updated salary structure for ${user.name}` },
    });

    res.status(200).json({ data: structure, meta: { requestId: req.id } });
  }),
);

payrollRoutes.get(
  '/payroll/runs',
  requireAuth,
  requirePermission('finance.payroll.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const runs = await prisma.payrollRun.findMany({
      where: { organisationId },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
      include: {
        approvedBy: { select: { id: true, name: true } },
        _count: { select: { payslips: true } },
      },
    });
    res.status(200).json({ data: runs, meta: { requestId: req.id } });
  }),
);

payrollRoutes.post(
  '/payroll/runs',
  requireAuth,
  requirePermission('finance.payroll.manage'),
  validateRequest({ body: CreatePayrollRunSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { month, year } = req.body;

    const existing = await prisma.payrollRun.findUnique({
      where: { organisationId_month_year: { organisationId, month, year } },
    });
    if (existing) {
      throw new BadRequestError(`Payroll run for ${month}/${year} already exists`);
    }

    const structures = await prisma.employeeSalaryStructure.findMany({
      where: { organisationId },
    });
    if (structures.length === 0) {
      throw new BadRequestError('No employee salary structures configured');
    }

    let totalGross = 0;
    let totalDeductions = 0;
    let totalNetPayable = 0;

    const payslipsData = structures.map((s) => {
      const gross = round2(
        Number(s.basicSalary) +
          Number(s.hra) +
          Number(s.specialAllowance) +
          Number(s.conveyanceAllowance),
      );
      const ded = round2(
        Number(s.pfDeduction) +
          Number(s.esiDeduction) +
          Number(s.ptDeduction) +
          Number(s.tdsDeduction),
      );
      const net = round2(gross - ded);

      totalGross = round2(totalGross + gross);
      totalDeductions = round2(totalDeductions + ded);
      totalNetPayable = round2(totalNetPayable + net);

      return {
        userId: s.userId,
        grossEarnings: new Prisma.Decimal(gross),
        totalDeductions: new Prisma.Decimal(ded),
        advanceRecovery: new Prisma.Decimal(0),
        netPayable: new Prisma.Decimal(net),
        paymentStatus: 'PENDING',
      };
    });

    const runNumber = await generateFinanceNumber(organisationId, 'PAYR');

    const run = await prisma.payrollRun.create({
      data: {
        organisationId,
        runNumber,
        month,
        year,
        status: 'PROCESSED',
        totalGross: new Prisma.Decimal(totalGross),
        totalDeductions: new Prisma.Decimal(totalDeductions),
        totalNetPayable: new Prisma.Decimal(totalNetPayable),
        payslips: { create: payslipsData },
      },
      include: { payslips: true },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'finance.payroll_run_created',
      resourceType: 'PayrollRun',
      resourceId: run.id,
      metadataJson: { description: `Generated payroll run ${runNumber} for ${month}/${year}` },
    });

    res.status(201).json({ data: run, meta: { requestId: req.id } });
  }),
);

payrollRoutes.post(
  '/payroll/runs/:id/approve',
  requireAuth,
  requirePermission('finance.payroll.approve'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { id } = req.params;

    const run = await prisma.payrollRun.findFirst({ where: { id, organisationId } });
    if (!run) throw new NotFoundError('Payroll run not found');
    if (run.status !== 'PROCESSED') {
      throw new BadRequestError(`Cannot approve payroll run in ${run.status} status`);
    }

    const updated = await prisma.payrollRun.update({
      where: { id },
      data: { status: 'APPROVED', approvedByUserId: req.auth!.userId, approvedAt: new Date() },
    });

    await recordAuditEvent({
      organisationId,
      actorUserId: req.auth!.userId,
      action: 'finance.payroll_run_approved',
      resourceType: 'PayrollRun',
      resourceId: id,
      metadataJson: { description: `Approved payroll run ${run.runNumber}` },
    });

    res.status(200).json({ data: updated, meta: { requestId: req.id } });
  }),
);
