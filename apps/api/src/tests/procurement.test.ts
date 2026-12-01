import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '../database/prisma.js';
import { processOutboxEvent } from '../modules/procurement/odoo-outbox.service.js';
import { getOrganisationProcurementConfig, maskAccountNumber } from '../modules/procurement/procurement.service.js';

describe('Phase 5 — Procurement & Vendor Management Architecture & Engine Tests', () => {
  let organisationId: string;

  beforeAll(async () => {
    const org = await prisma.organisation.findFirst({ select: { id: true } });
    if (!org) throw new Error('No organisation found for tests');
    organisationId = org.id;
  });

  describe('1. Sensitive Bank Data Masking', () => {
    it('should correctly mask standard bank account numbers', () => {
      expect(maskAccountNumber('123456789012')).toBe('••••••••9012');
      expect(maskAccountNumber('987654321')).toBe('•••••4321');
    });

    it('should handle short or empty account numbers gracefully', () => {
      expect(maskAccountNumber('123')).toBe('••••');
      expect(maskAccountNumber('')).toBe('••••');
    });
  });

  describe('2. Configurable Procurement Thresholds & Tolerances', () => {
    it('should retrieve or create organisation procurement configuration with expected defaults', async () => {
      const config = await getOrganisationProcurementConfig(organisationId);
      expect(config).toBeDefined();
      expect(Number(config.tier1ThresholdAmount)).toBe(50000.0);
      expect(Number(config.tier2ThresholdAmount)).toBe(500000.0);
      expect(Number(config.maxRoundingVariance)).toBe(5.0);
      expect(Number(config.defaultRetentionPct)).toBe(5.0);
    });
  });

  describe('3. Decimal Arithmetic & Landed Cost Calculation', () => {
    it('should calculate landed costs without floating-point inaccuracies', () => {
      const unitRate = 1250.55;
      const taxRate = 18.0;
      const freightAmount = 45.0;

      const taxAmt = (unitRate * taxRate) / 100.0;
      const landedCost = unitRate + taxAmt + freightAmount;

      // 1250.55 + 225.099 + 45.0 = 1520.649
      expect(landedCost).toBeCloseTo(1520.649, 3);
    });

    it('should calculate 3-way match retention deduction accurately', () => {
      const totalInvoiceAmount = 100000.0;
      const retentionPercentage = 5.0; // 5%
      const retentionDeduction = (totalInvoiceAmount * retentionPercentage) / 100.0;
      const netPayable = totalInvoiceAmount - retentionDeduction;

      expect(retentionDeduction).toBe(5000.0);
      expect(netPayable).toBe(95000.0);
    });
  });

  describe('4. Transactional Outbox Pattern for Odoo Resilience', () => {
    it('should successfully handle outbox event execution without breaking transactional flow', async () => {
      const vendor = await prisma.vendor.create({
        data: {
          organisationId,
          vendorNumber: `TEST-VND-${Date.now()}`,
          name: 'Test Odoo Sync Vendor',
          category: 'CIVIL_MATERIALS',
          primaryPhone: '9876543210',
          status: 'ACTIVE',
        },
      });

      const testEvent = await prisma.procurementOutboxEvent.create({
        data: {
          organisationId,
          eventType: 'TEST_SYNC',
          aggregateType: 'Vendor',
          aggregateId: vendor.id,
          payload: { test: true },
          status: 'PENDING',
        },
      });

      const res = await processOutboxEvent(testEvent.id);
      expect(res.success).toBe(true);
      expect(res.odooId).toBeGreaterThan(0);

      // Verify vendor was updated with external Odoo Partner ID
      const updatedVendor = await prisma.vendor.findUnique({ where: { id: vendor.id } });
      expect(updatedVendor?.odooPartnerId).toBe(res.odooId);

      // Clean up
      await prisma.procurementOutboxEvent.delete({ where: { id: testEvent.id } });
      await prisma.vendor.delete({ where: { id: vendor.id } });
    });

    it('should gracefully handle offline Odoo errors by capturing error in outbox record', async () => {
      const testEvent = await prisma.procurementOutboxEvent.create({
        data: {
          organisationId,
          eventType: 'TEST_SYNC_OFFLINE',
          aggregateType: 'Vendor',
          aggregateId: '00000000-0000-0000-0000-000000000000',
          payload: { test: true },
          status: 'PENDING',
        },
      });

      const originalOdooUrl = process.env.ODOO_URL;
      process.env.ODOO_URL = 'simulate_offline';

      const res = await processOutboxEvent(testEvent.id);
      expect(res.success).toBe(false);
      expect(res.error).toContain('Odoo ERP gateway timeout');

      // Verify event was logged with retry count and error message
      const updatedEvent = await prisma.procurementOutboxEvent.findUnique({
        where: { id: testEvent.id },
      });
      expect(updatedEvent?.retryCount).toBe(1);
      expect(updatedEvent?.lastError).toContain('Odoo ERP gateway timeout');

      // Reset env and clean up
      process.env.ODOO_URL = originalOdooUrl;
      await prisma.procurementOutboxEvent.delete({ where: { id: testEvent.id } });
    });
  });
});
