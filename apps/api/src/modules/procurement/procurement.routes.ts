import { Router } from 'express';
import { vendorRoutes } from './vendors.routes.js';
import { requisitionRoutes } from './requisitions.routes.js';
import { rfqRoutes } from './rfq.routes.js';
import { purchaseOrderRoutes } from './purchase-orders.routes.js';
import { grnRoutes } from './grn.routes.js';
import { invoiceAndPaymentRoutes } from './invoices-and-payments.routes.js';

export const procurementRoutes = Router();

procurementRoutes.use('/vendors', vendorRoutes);
procurementRoutes.use('/requisitions', requisitionRoutes);
procurementRoutes.use('/rfqs', rfqRoutes);
procurementRoutes.use('/purchase-orders', purchaseOrderRoutes);
procurementRoutes.use('/grns', grnRoutes);
procurementRoutes.use('/', invoiceAndPaymentRoutes);
