import { z } from 'zod';

export const UpdateFinancialConfigSchema = z.object({
  financialYearStartMonth: z.number().int().min(1).max(12).optional(),
  defaultCurrency: z.string().min(3).max(5).optional(),
  gstin: z.string().max(20).optional().nullable(),
  stateCode: z.string().max(10).optional().nullable(),
  defaultGstRate: z.number().min(0).max(100).optional(),
  invoicePrefix: z.string().min(1).max(10).optional(),
  paymentPrefix: z.string().min(1).max(10).optional(),
  expenseApprovalThreshold: z.number().min(0).optional(),
});

export const CreateCustomerInvoiceSchema = z.object({
  projectId: z.string().uuid(),
  quotationId: z.string().uuid().optional().nullable(),
  milestoneId: z.string().uuid().optional().nullable(),
  parentInvoiceId: z.string().uuid().optional().nullable(),
  customerId: z.string().uuid(),
  invoiceType: z
    .enum(['ADVANCE', 'MILESTONE', 'PARTIAL', 'FINAL', 'CREDIT_NOTE', 'DEBIT_NOTE'])
    .default('MILESTONE'),
  issueDate: z.string().datetime().optional(),
  dueDate: z.string().datetime(),
  notes: z.string().max(1000).optional().nullable(),
  items: z
    .array(
      z.object({
        description: z.string().min(2).max(500),
        hsnSacCode: z.string().max(20).optional().nullable(),
        quantity: z.number().positive(),
        unitRate: z.number().positive(),
        taxRate: z.number().min(0).max(100).default(18.0),
      }),
    )
    .min(1, 'Invoice must have at least one line item'),
});

export const CreateCustomerPaymentSchema = z.object({
  customerId: z.string().uuid(),
  projectId: z.string().uuid().optional().nullable(),
  paymentType: z.enum(['ADVANCE', 'MILESTONE', 'PROGRESS', 'FINAL']).default('MILESTONE'),
  amount: z.number().positive(),
  paymentMode: z.enum(['NEFT', 'RTGS', 'CHEQUE', 'UPI']),
  paymentReference: z.string().max(100).optional().nullable(),
  paymentDate: z.string().datetime().optional(),
  remarks: z.string().max(500).optional().nullable(),
  allocations: z
    .array(
      z.object({
        invoiceId: z.string().uuid(),
        allocatedAmount: z.number().positive(),
      }),
    )
    .optional(),
});

export const CreateExpenseClaimSchema = z.object({
  projectId: z.string().uuid().optional().nullable(),
  categoryId: z.string().uuid(),
  title: z.string().min(3).max(255),
  expenseDate: z.string().datetime(),
  totalAmount: z.number().positive(),
  receiptFileUrl: z.string().url().optional().nullable(),
  remarks: z.string().max(500).optional().nullable(),
});

export const UpsertSalaryStructureSchema = z.object({
  basicSalary: z.number().min(0),
  hra: z.number().min(0).default(0),
  specialAllowance: z.number().min(0).default(0),
  conveyanceAllowance: z.number().min(0).default(0),
  pfDeduction: z.number().min(0).default(0),
  esiDeduction: z.number().min(0).default(0),
  ptDeduction: z.number().min(0).default(0),
  tdsDeduction: z.number().min(0).default(0),
});

export const CreatePayrollRunSchema = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2020).max(2100),
});

export const CreateContractorCertificateSchema = z.object({
  projectId: z.string().uuid(),
  milestoneId: z.string().uuid().optional().nullable(),
  vendorId: z.string().uuid(),
  workDescription: z.string().min(3).max(1000),
  approvedQty: z.number().positive(),
  contractRate: z.number().positive(),
  retentionPct: z.number().min(0).max(100).default(5.0),
  advanceRecovery: z.number().min(0).default(0),
});

export const CreateContractorPaymentSchema = z.object({
  certificateId: z.string().uuid(),
  amount: z.number().positive(),
  paymentMode: z.enum(['NEFT', 'RTGS', 'CHEQUE', 'UPI']),
  paymentReference: z.string().max(100).optional().nullable(),
  paymentDate: z.string().datetime().optional(),
});
