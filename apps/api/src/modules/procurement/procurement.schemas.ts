import { z } from 'zod';

export const VendorCategoryEnum = z.enum([
  'CIVIL_MATERIALS',
  'ELECTRICAL',
  'PLUMBING',
  'WOODWORK',
  'FINISHES',
  'SUBCONTRACTOR',
  'SERVICES'
]);

export const VendorStatusEnum = z.enum([
  'DRAFT',
  'UNDER_VERIFICATION',
  'ACTIVE',
  'SUSPENDED',
  'BLACKLISTED'
]);

export const CreateVendorSchema = z.object({
  name: z.string().min(2).max(255),
  tradeName: z.string().max(255).optional().nullable(),
  category: VendorCategoryEnum,
  panNumber: z.string().regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, 'Invalid PAN format').optional().nullable(),
  gstin: z.string().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format').optional().nullable(),
  msmeType: z.enum(['MICRO', 'SMALL', 'MEDIUM', 'NONE']).default('NONE'),
  msmeRegistrationNo: z.string().max(100).optional().nullable(),
  primaryEmail: z.string().email().optional().nullable(),
  primaryPhone: z.string().min(8).max(20),
  website: z.string().url().optional().nullable(),
  registeredAddress: z.string().optional().nullable(),
  city: z.string().max(100).optional().nullable(),
  state: z.string().max(100).optional().nullable(),
  pincode: z.string().max(20).optional().nullable(),
  creditDays: z.number().int().min(0).max(365).default(30),
  standardPaymentTerm: z.string().max(100).optional().nullable()
});

export const UpdateVendorSchema = CreateVendorSchema.partial().extend({
  status: VendorStatusEnum.optional()
});

export const CreateVendorBankDetailSchema = z.object({
  accountHolder: z.string().min(2).max(255),
  bankName: z.string().min(2).max(255),
  accountNumber: z.string().min(5).max(50),
  ifscCode: z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Invalid IFSC code format'),
  branchName: z.string().max(255).optional().nullable(),
  isPrimary: z.boolean().default(true)
});

export const CreateVendorContactSchema = z.object({
  name: z.string().min(2).max(255),
  designation: z.string().max(100).optional().nullable(),
  email: z.string().email().optional().nullable(),
  phone: z.string().min(8).max(20),
  isPrimary: z.boolean().default(false)
});

export const CreateVendorMaterialRateSchema = z.object({
  materialId: z.string().uuid(),
  unitRate: z.number().positive(),
  leadTimeDays: z.number().int().min(0).optional().nullable(),
  minOrderQty: z.number().positive().optional().nullable(),
  validUntil: z.string().datetime().optional().nullable(),
  isPreferred: z.boolean().default(false)
});

export const CreateVendorReviewSchema = z.object({
  projectId: z.string().uuid().optional().nullable(),
  qualityScore: z.number().int().min(1).max(5),
  deliveryScore: z.number().int().min(1).max(5),
  pricingScore: z.number().int().min(1).max(5),
  communicationScore: z.number().int().min(1).max(5),
  reviewNotes: z.string().max(1000).optional().nullable()
});

export const CreateRequisitionSchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().min(3).max(255),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  requiredByDate: z.string().datetime(),
  siteDeliveryAddress: z.string().optional().nullable(),
  remarks: z.string().optional().nullable(),
  items: z.array(z.object({
    materialId: z.string().uuid(),
    boqItemId: z.string().uuid().optional().nullable(),
    requestedQty: z.number().positive(),
    specifications: z.string().max(500).optional().nullable()
  })).min(1, 'Requisition must include at least one item')
});

export const CreateRfqSchema = z.object({
  title: z.string().min(3).max(255),
  requisitionId: z.string().uuid().optional().nullable(),
  dueDate: z.string().datetime(),
  remarks: z.string().optional().nullable(),
  items: z.array(z.object({
    materialId: z.string().uuid(),
    prItemId: z.string().uuid().optional().nullable(),
    quantity: z.number().positive(),
    targetRate: z.number().positive().optional().nullable()
  })).min(1, 'RFQ must contain at least one line item'),
  vendorIds: z.array(z.string().uuid()).min(1, 'Must invite at least one vendor')
});

export const RecordVendorQuoteSchema = z.object({
  quoteRefNumber: z.string().max(100).optional().nullable(),
  quotedAt: z.string().datetime().optional().nullable(),
  deliveryTerms: z.string().max(255).optional().nullable(),
  paymentTerms: z.string().max(255).optional().nullable(),
  validUntil: z.string().datetime().optional().nullable(),
  items: z.array(z.object({
    rfqItemId: z.string().uuid(),
    unitRate: z.number().positive(),
    taxRate: z.number().min(0).max(100).default(18.0),
    freightAmount: z.number().min(0).default(0.0),
    leadTimeDays: z.number().int().min(0).optional().nullable()
  })).min(1)
});

export const SelectRfqVendorSchema = z.object({
  selectedVendorId: z.string().uuid(),
  justification: z.string().min(3).max(1000)
});

export const CreatePurchaseOrderSchema = z.object({
  projectId: z.string().uuid(),
  vendorId: z.string().uuid(),
  requisitionId: z.string().uuid().optional().nullable(),
  designVersionId: z.string().uuid().optional().nullable(),
  orderType: z.enum(['STANDARD_MATERIAL', 'CUSTOM_FABRICATION', 'SERVICE_SUBCONTRACT']).default('STANDARD_MATERIAL'),
  deliveryAddress: z.string().min(3),
  expectedDeliveryDate: z.string().datetime(),
  paymentTerms: z.string().min(2),
  shippingTerms: z.string().optional().nullable(),
  freightAmount: z.number().min(0).default(0),
  retentionPercentage: z.number().min(0).max(100).default(0),
  advancePercentage: z.number().min(0).max(100).default(0),
  items: z.array(z.object({
    materialId: z.string().uuid(),
    prItemId: z.string().uuid().optional().nullable(),
    description: z.string().max(500).optional().nullable(),
    quantity: z.number().positive(),
    unitRate: z.number().positive(),
    taxRate: z.number().min(0).max(100).default(18.0)
  })).min(1, 'Purchase order must have at least one line item')
});

export const CreateGoodsReceiptSchema = z.object({
  poId: z.string().uuid(),
  deliveryChallanNo: z.string().min(1).max(100),
  deliveryChallanDate: z.string().datetime(),
  vehicleNumber: z.string().max(50).optional().nullable(),
  transporterName: z.string().max(100).optional().nullable(),
  gatePassNumber: z.string().max(50).optional().nullable(),
  items: z.array(z.object({
    poItemId: z.string().uuid(),
    challanQty: z.number().positive(),
    receivedQty: z.number().min(0),
    acceptedQty: z.number().min(0),
    rejectedQty: z.number().min(0).default(0),
    rejectionReason: z.string().max(255).optional().nullable()
  })).min(1, 'GRN must include at least one item')
});

export const CreateVendorInvoiceSchema = z.object({
  poId: z.string().uuid(),
  invoiceNumber: z.string().min(1).max(100),
  invoiceDate: z.string().datetime(),
  receivedDate: z.string().datetime().optional().nullable(),
  invoiceFileUrl: z.string().url().optional().nullable(),
  items: z.array(z.object({
    poItemId: z.string().uuid(),
    billedQty: z.number().positive(),
    unitRate: z.number().positive(),
    taxRate: z.number().min(0).max(100).default(18.0)
  })).min(1, 'Invoice must have at least one item')
});

export const CreateVendorPaymentSchema = z.object({
  vendorId: z.string().uuid(),
  poId: z.string().uuid().optional().nullable(),
  invoiceId: z.string().uuid().optional().nullable(),
  paymentType: z.enum(['ADVANCE', 'PROGRESS', 'RETENTION_RELEASE']),
  amount: z.number().positive(),
  paymentMode: z.enum(['NEFT', 'RTGS', 'CHEQUE', 'UPI']),
  paymentReference: z.string().max(100).optional().nullable(),
  paymentDate: z.string().datetime(),
  remarks: z.string().max(500).optional().nullable()
});

export const UpdateProcurementConfigSchema = z.object({
  tier1ThresholdAmount: z.number().positive().optional(),
  tier2ThresholdAmount: z.number().positive().optional(),
  priceTolerancePct: z.number().min(0).max(100).optional(),
  qtyTolerancePct: z.number().min(0).max(100).optional(),
  maxRoundingVariance: z.number().min(0).optional(),
  defaultRetentionPct: z.number().min(0).max(100).optional()
});
