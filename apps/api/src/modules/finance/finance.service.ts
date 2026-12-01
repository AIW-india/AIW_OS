import { prisma } from '../../database/prisma.js';
import { Prisma } from '@prisma/client';
import type { Request, Response, NextFunction } from 'express';

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export function round2(val: number): number {
  return new Prisma.Decimal(val).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toNumber();
}

export function dRound2(val: Prisma.Decimal | number | string): Prisma.Decimal {
  return new Prisma.Decimal(val).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export async function getOrganisationFinancialConfig(organisationId: string) {
  let config = await prisma.organisationFinancialConfig.findUnique({
    where: { organisationId },
  });

  if (!config) {
    config = await prisma.organisationFinancialConfig.create({
      data: {
        organisationId,
        financialYearStartMonth: 4,
        defaultCurrency: 'INR',
        defaultGstRate: new Prisma.Decimal(18.0),
        invoicePrefix: 'INV',
        paymentPrefix: 'REC',
        expenseApprovalThreshold: new Prisma.Decimal(25000.0),
      },
    });
  }

  return config;
}

export async function generateFinanceNumber(
  organisationId: string,
  prefix: 'INV' | 'REC' | 'EXP' | 'PAYR' | 'CWC' | 'CPAY',
): Promise<string> {
  const count = await (async () => {
    switch (prefix) {
      case 'INV':
        return prisma.customerInvoice.count({ where: { organisationId } });
      case 'REC':
        return prisma.customerPayment.count({ where: { organisationId } });
      case 'EXP':
        return prisma.expenseClaim.count({ where: { organisationId } });
      case 'PAYR':
        return prisma.payrollRun.count({ where: { organisationId } });
      case 'CWC':
        return prisma.contractorWorkCertificate.count({ where: { organisationId } });
      case 'CPAY':
        return prisma.contractorPayment.count({ where: { organisationId } });
    }
  })();

  const seq = (count + 1).toString().padStart(5, '0');
  return `${prefix}-${seq}`;
}
