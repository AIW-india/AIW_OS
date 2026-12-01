export interface Vendor {
  id: string;
  vendorNumber: string;
  name: string;
  tradeName?: string | null;
  category: string;
  status: string;
  rating: number;
  panNumber?: string | null;
  gstin?: string | null;
  primaryEmail?: string | null;
  primaryPhone: string;
  creditDays: number;
  odooPartnerId?: number | null;
  createdAt: string;
  contacts?: any[];
  bankDetails?: any[];
  materialRates?: any[];
  performanceReviews?: any[];
}

export interface PurchaseRequisition {
  id: string;
  requisitionNumber: string;
  projectId: string;
  title: string;
  priority: string;
  status: string;
  requiredByDate: string;
  isBudgetOverrun: boolean;
  remarks?: string | null;
  project?: { id: string; name: string; projectNumber: string };
  createdBy?: { id: string; name: string; email: string };
  items?: any[];
  approvals?: any[];
  _count?: { items: number };
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  revisionNumber: number;
  projectId: string;
  vendorId: string;
  orderType: string;
  status: string;
  deliveryAddress: string;
  expectedDeliveryDate: string;
  paymentTerms: string;
  subtotalAmount: number;
  taxAmount: number;
  freightAmount?: number;
  totalAmount: number;
  retentionPercentage: number;
  advancePercentage: number;
  odooPoId?: number | null;
  project?: { id: string; name: string; projectNumber: string };
  vendor?: { id: string; name: string; vendorNumber: string };
  items?: any[];
  approvals?: any[];
  grns?: any[];
  invoices?: any[];
  createdAt: string;
}

export interface GoodsReceiptNote {
  id: string;
  grnNumber: string;
  poId: string;
  vendorId: string;
  deliveryChallanNo: string;
  deliveryChallanDate: string;
  vehicleNumber?: string | null;
  status: string;
  purchaseOrder?: { id: string; poNumber: string };
  vendor?: { id: string; name: string; vendorNumber: string };
  inspectedBy?: { id: string; name: string };
  items?: any[];
  createdAt: string;
}

export interface VendorInvoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  totalAmount: number;
  netPayableAmount: number;
  paidAmount: number;
  retentionDeduction: number;
  matchStatus: string;
  status: string;
  varianceNotes?: string | null;
  vendor?: { id: string; name: string; vendorNumber: string };
  purchaseOrder?: { id: string; poNumber: string };
  createdAt: string;
}

export interface ProcurementDashboardMetrics {
  committedCost: number;
  receivedCost: number;
  invoicedCost: number;
  paidCost: number;
  totalRetentionHeld: number;
  activeVendorCount: number;
  pendingPrCount: number;
  totalPoCount: number;
}
