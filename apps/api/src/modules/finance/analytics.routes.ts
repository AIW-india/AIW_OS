import { Router, type Request, type Response } from 'express';
import { prisma } from '../../database/prisma.js';
import { requireAuth, requirePermission } from '../../common/middleware/auth.middleware.js';
import { NotFoundError } from '../../common/errors/app-error.js';
import { asyncHandler, round2 } from './finance.service.js';

export const financeAnalyticsRoutes = Router();

// ------------------------------------------------------------------------------
// PROJECT FINANCIAL SUMMARY (ZERO DOUBLE-COUNTING)
// ------------------------------------------------------------------------------
financeAnalyticsRoutes.get(
  '/projects/:projectId/summary',
  requireAuth,
  requirePermission('projects.costs.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const { projectId } = req.params;

    const project = await prisma.project.findFirst({
      where: { id: projectId, organisationId },
      select: { id: true, name: true, projectNumber: true, budgetBaselineAmount: true },
    });
    if (!project) throw new NotFoundError('Project not found');

    const [
      customerInvoices,
      customerPayments,
      pos,
      vendorInvoices,
      expenses,
      contractorCerts,
    ] = await Promise.all([
      prisma.customerInvoice.findMany({
        where: { organisationId, projectId, status: { notIn: ['DRAFT', 'CANCELLED'] } },
      }),
      prisma.customerPayment.findMany({ where: { organisationId, projectId } }),
      prisma.purchaseOrder.findMany({
        where: {
          organisationId,
          projectId,
          status: { in: ['APPROVED', 'DISPATCHED', 'PARTIALLY_RECEIVED', 'COMPLETED'] },
        },
        include: { items: true },
      }),
      prisma.vendorInvoice.findMany({
        where: { organisationId, purchaseOrder: { projectId } },
      }),
      prisma.expenseClaim.findMany({
        where: { organisationId, projectId, status: { in: ['APPROVED', 'REIMBURSED'] } },
      }),
      prisma.contractorWorkCertificate.findMany({
        where: { organisationId, projectId, status: { in: ['CERTIFIED', 'APPROVED', 'PAID'] } },
      }),
    ]);

    const contractValue = Number(project.budgetBaselineAmount);
    const customerInvoiced = round2(
      customerInvoices.reduce((s, i) => {
        return i.invoiceType === 'CREDIT_NOTE'
          ? s - Number(i.totalAmount)
          : s + Number(i.totalAmount);
      }, 0),
    );
    const customerCollected = round2(customerPayments.reduce((s, p) => s + Number(p.amount), 0));
    const outstandingReceivables = round2(customerInvoiced - customerCollected);

    const procurementCommittedCost = round2(pos.reduce((s, p) => s + Number(p.totalAmount), 0));
    const procurementReceivedCost = round2(
      pos.reduce(
        (s, p) =>
          s + p.items.reduce((ls, it) => ls + Number(it.receivedQty) * Number(it.unitRate), 0),
        0,
      ),
    );
    const procurementInvoicedCost = round2(
      vendorInvoices.reduce((s, vi) => s + Number(vi.totalAmount), 0),
    );
    const otherProjectExpenses = round2(expenses.reduce((s, e) => s + Number(e.totalAmount), 0));
    const contractorCosts = round2(contractorCerts.reduce((s, c) => s + Number(c.grossAmount), 0));

    const totalActualCost = round2(
      procurementInvoicedCost + otherProjectExpenses + contractorCosts,
    );
    const grossMargin = round2(contractValue - totalActualCost);
    const profitabilityPct =
      contractValue > 0 ? round2((grossMargin / contractValue) * 100) : 0;

    res.status(200).json({
      data: {
        project,
        contractValue,
        customerInvoiced,
        customerCollected,
        outstandingReceivables,
        procurementCommittedCost,
        procurementReceivedCost,
        procurementInvoicedCost,
        otherProjectExpenses,
        contractorCosts,
        totalActualCost,
        grossMargin,
        profitabilityPct,
      },
      meta: { requestId: req.id },
    });
  }),
);

// ------------------------------------------------------------------------------
// EXECUTIVE FINANCE DASHBOARD METRICS
// ------------------------------------------------------------------------------
financeAnalyticsRoutes.get(
  '/dashboard/metrics',
  requireAuth,
  requirePermission('finance.dashboard.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;
    const now = new Date();

    const [invoices, payments, vendorInvoices, expenses, payrollRuns, contractorCerts] =
      await Promise.all([
        prisma.customerInvoice.findMany({
          where: { organisationId, status: { notIn: ['DRAFT', 'CANCELLED'] } },
        }),
        prisma.customerPayment.findMany({ where: { organisationId } }),
        prisma.vendorInvoice.findMany({ where: { organisationId } }),
        prisma.expenseClaim.findMany({
          where: { organisationId, status: { in: ['APPROVED', 'REIMBURSED'] } },
        }),
        prisma.payrollRun.findMany({
          where: { organisationId, status: { in: ['PROCESSED', 'APPROVED'] } },
        }),
        prisma.contractorWorkCertificate.findMany({
          where: { organisationId, status: { in: ['CERTIFIED', 'APPROVED'] } },
        }),
      ]);

    const totalCustomerInvoiced = round2(
      invoices.reduce(
        (s, i) =>
          i.invoiceType === 'CREDIT_NOTE'
            ? s - Number(i.totalAmount)
            : s + Number(i.totalAmount),
        0,
      ),
    );
    const totalCustomerCollected = round2(payments.reduce((s, p) => s + Number(p.amount), 0));
    const outstandingReceivables = round2(totalCustomerInvoiced - totalCustomerCollected);
    const overdueInvoicesCount = invoices.filter(
      (i) => i.status !== 'PAID' && new Date(i.dueDate) < now,
    ).length;

    const procurementExpenditure = round2(
      vendorInvoices.reduce((s, v) => s + Number(v.totalAmount), 0),
    );
    const projectExpensesTotal = round2(expenses.reduce((s, e) => s + Number(e.totalAmount), 0));
    const payrollObligations = round2(
      payrollRuns.reduce((s, r) => s + Number(r.totalNetPayable), 0),
    );
    const contractorObligations = round2(
      contractorCerts.reduce((s, c) => s + Number(c.netPayableAmount), 0),
    );

    res.status(200).json({
      data: {
        totalCustomerInvoiced,
        totalCustomerCollected,
        outstandingReceivables,
        overdueInvoicesCount,
        procurementExpenditure,
        projectExpensesTotal,
        payrollObligations,
        contractorObligations,
      },
      meta: { requestId: req.id },
    });
  }),
);

// ------------------------------------------------------------------------------
// CASH FLOW FORECAST (PROJECTED INFLOWS VS OUTFLOWS)
// ------------------------------------------------------------------------------
financeAnalyticsRoutes.get(
  '/cash-flow/forecast',
  requireAuth,
  requirePermission('finance.reports.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const organisationId = req.auth!.organisationId!;

    const [unpaidInvoices, unpaidVendorInvoices, approvedExpenses, pendingPayroll, pendingContractors] =
      await Promise.all([
        prisma.customerInvoice.findMany({
          where: { organisationId, status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] } },
          select: { totalAmount: true, paidAmount: true },
        }),
        prisma.vendorInvoice.findMany({
          where: { organisationId, status: { not: 'PAID' } },
          select: { netPayableAmount: true, paidAmount: true },
        }),
        prisma.expenseClaim.findMany({
          where: { organisationId, status: 'APPROVED' },
          select: { totalAmount: true },
        }),
        prisma.payrollRun.findMany({
          where: { organisationId, status: { in: ['PROCESSED', 'APPROVED'] } },
          select: { totalNetPayable: true },
        }),
        prisma.contractorWorkCertificate.findMany({
          where: { organisationId, status: { in: ['CERTIFIED', 'APPROVED'] } },
          select: { netPayableAmount: true },
        }),
      ]);

    const expectedInflows = round2(
      unpaidInvoices.reduce((s, i) => s + (Number(i.totalAmount) - Number(i.paidAmount)), 0),
    );
    const vendorPayables = round2(
      unpaidVendorInvoices.reduce(
        (s, v) => s + (Number(v.netPayableAmount) - Number(v.paidAmount)),
        0,
      ),
    );
    const expenseReimbursements = round2(
      approvedExpenses.reduce((s, e) => s + Number(e.totalAmount), 0),
    );
    const payrollPayables = round2(
      pendingPayroll.reduce((s, p) => s + Number(p.totalNetPayable), 0),
    );
    const contractorPayables = round2(
      pendingContractors.reduce((s, c) => s + Number(c.netPayableAmount), 0),
    );

    const expectedOutflows = round2(
      vendorPayables + expenseReimbursements + payrollPayables + contractorPayables,
    );

    res.status(200).json({
      data: {
        isProjection: true,
        expectedInflows,
        expectedOutflows,
        netProjectedCashFlow: round2(expectedInflows - expectedOutflows),
        breakdown: {
          vendorPayables,
          expenseReimbursements,
          payrollPayables,
          contractorPayables,
        },
      },
      meta: { requestId: req.id },
    });
  }),
);
