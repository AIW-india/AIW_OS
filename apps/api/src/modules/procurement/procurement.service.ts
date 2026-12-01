import { prisma } from '../../database/prisma.js';
import { Prisma } from '@prisma/client';
import type { Request, Response, NextFunction } from 'express';

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export async function getOrganisationProcurementConfig(organisationId: string) {
  let config = await prisma.organisationProcurementConfig.findUnique({
    where: { organisationId },
  });

  if (!config) {
    config = await prisma.organisationProcurementConfig.create({
      data: {
        organisationId,
        tier1ThresholdAmount: new Prisma.Decimal(50000.0),
        tier2ThresholdAmount: new Prisma.Decimal(500000.0),
        priceTolerancePct: new Prisma.Decimal(0.0),
        qtyTolerancePct: new Prisma.Decimal(0.0),
        maxRoundingVariance: new Prisma.Decimal(5.0),
        defaultRetentionPct: new Prisma.Decimal(5.0),
      },
    });
  }

  return config;
}

export async function generateProcurementNumber(
  organisationId: string,
  prefix: 'VND' | 'PR' | 'RFQ' | 'PO' | 'GRN' | 'PAY',
): Promise<string> {
  const count = await (async () => {
    switch (prefix) {
      case 'VND':
        return prisma.vendor.count({ where: { organisationId } });
      case 'PR':
        return prisma.purchaseRequisition.count({ where: { organisationId } });
      case 'RFQ':
        return prisma.rfq.count({ where: { organisationId } });
      case 'PO':
        return prisma.purchaseOrder.count({ where: { organisationId } });
      case 'GRN':
        return prisma.goodsReceiptNote.count({ where: { organisationId } });
      case 'PAY':
        return prisma.vendorPayment.count({ where: { organisationId } });
    }
  })();

  const seq = (count + 1).toString().padStart(5, '0');
  return `${prefix}-${seq}`;
}

export function maskAccountNumber(acc: string): string {
  if (!acc || acc.length <= 4) return '••••';
  return '•'.repeat(Math.max(4, acc.length - 4)) + acc.slice(-4);
}

export async function queueProcurementOutboxEvent(
  organisationId: string,
  eventType: string,
  aggregateType: string,
  aggregateId: string,
  payload: any,
  tx?: Prisma.TransactionClient,
) {
  const client = tx || prisma;
  return client.procurementOutboxEvent.create({
    data: {
      organisationId,
      eventType,
      aggregateType,
      aggregateId,
      payload,
      status: 'PENDING',
    },
  });
}
