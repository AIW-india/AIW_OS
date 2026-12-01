import { prisma } from '../../database/prisma.js';

export interface OdooSyncResult {
  success: boolean;
  odooId?: number;
  error?: string;
}

export async function processOutboxEvent(eventId: string): Promise<OdooSyncResult> {
  const event = await prisma.procurementOutboxEvent.findUnique({
    where: { id: eventId },
  });

  if (!event) return { success: false, error: 'Event not found' };

  try {
    // In production, this dispatches via REST/JSON-RPC to Odoo ERP endpoint.
    // Here we simulate the external ERP exchange contract.
    // If the external ERP is down, we capture the error, increment retryCount, and do NOT fail AIW OS workflows.
    const isOdooAvailable = process.env.ODOO_URL !== 'simulate_offline';

    if (!isOdooAvailable) {
      throw new Error('Odoo ERP gateway timeout (503 Service Unavailable)');
    }

    // Mock successful sync generation of Odoo ERP external ID
    const generatedOdooId = Math.floor(1000 + Math.random() * 9000);

    await prisma.$transaction(async (tx) => {
      await tx.procurementOutboxEvent.update({
        where: { id: eventId },
        data: {
          status: 'COMPLETED',
          processedAt: new Date(),
          lastError: null,
        },
      });

      // Update aggregate with external ERP reference
      if (event.aggregateType === 'Vendor') {
        await tx.vendor.update({
          where: { id: event.aggregateId },
          data: { odooPartnerId: generatedOdooId },
        });
      } else if (event.aggregateType === 'PurchaseOrder') {
        await tx.purchaseOrder.update({
          where: { id: event.aggregateId },
          data: { odooPoId: generatedOdooId },
        });
      } else if (event.aggregateType === 'VendorInvoice') {
        await tx.vendorInvoice.update({
          where: { id: event.aggregateId },
          data: { odooBillId: generatedOdooId },
        });
      } else if (event.aggregateType === 'VendorPayment') {
        await tx.vendorPayment.update({
          where: { id: event.aggregateId },
          data: { odooPaymentId: generatedOdooId },
        });
      }
    });

    return { success: true, odooId: generatedOdooId };
  } catch (err: any) {
    const errorMsg = err?.message || String(err);
    await prisma.procurementOutboxEvent.update({
      where: { id: eventId },
      data: {
        status: event.retryCount >= 5 ? 'FAILED' : 'PENDING',
        retryCount: event.retryCount + 1,
        lastError: errorMsg,
      },
    });

    return { success: false, error: errorMsg };
  }
}

export async function pollAndProcessPendingOutboxEvents(batchSize = 10): Promise<number> {
  const pendingEvents = await prisma.procurementOutboxEvent.findMany({
    where: {
      status: 'PENDING',
      retryCount: { lt: 5 },
    },
    take: batchSize,
    orderBy: { createdAt: 'asc' },
  });

  for (const ev of pendingEvents) {
    await processOutboxEvent(ev.id);
  }

  return pendingEvents.length;
}
