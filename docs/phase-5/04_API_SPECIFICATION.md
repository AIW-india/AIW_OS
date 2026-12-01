# AIW OS — Phase 5: Procurement & Vendor Management
## Document 04: API Specification & Validation Schemas

### 1. Conventions & Error Codes
- **Base Route:** `/api/v1/procurement/`
- **Authentication:** Better Auth session cookie required for all endpoints.
- **Tenant Context:** `organisationId` extracted strictly from validated session context (`req.user.organisationId`).
- **Validation:** Zod schemas applied to `req.body`, `req.params`, and `req.query`.
- **Standard Error Responses:**
  - `400 Bad Request`: Validation failure or business constraint violation (e.g. attempting to approve a PO with pending lower tiers).
  - `401 Unauthorized`: Missing or invalid session.
  - `403 Forbidden`: User lacks required permission or project access.
  - `404 Not Found`: Entity not found within current organisation.
  - `409 Conflict`: Numbering conflict or concurrent update.

---

### 2. Endpoints Inventory

#### 2.1 Vendor Management
| Method | Endpoint | Permission Required | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/procurement/vendors` | `vendors.view` | List vendors with search, category, status, and rating filters. |
| `POST` | `/api/v1/procurement/vendors` | `vendors.create` | Register new vendor. |
| `GET` | `/api/v1/procurement/vendors/:id` | `vendors.view` | Get vendor details (masks sensitive bank info). |
| `PATCH` | `/api/v1/procurement/vendors/:id` | `vendors.edit` | Update vendor profile and terms. |
| `GET` | `/api/v1/procurement/vendors/:id/bank-details` | `vendors.manage_sensitive` | View unmasked bank account and IFSC details. |
| `POST` | `/api/v1/procurement/vendors/:id/bank-details` | `vendors.manage_sensitive` | Add or update vendor bank details. |
| `POST` | `/api/v1/procurement/vendors/:id/verify` | `vendors.verify` | Approve/verify vendor profile (enables PO dispatch). |
| `POST` | `/api/v1/procurement/vendors/:id/documents` | `vendors.edit` | Upload vendor document (GST, PAN, Cheque). |
| `GET` | `/api/v1/procurement/vendors/:id/rates` | `vendors.view` | List contracted material rates for this vendor. |
| `POST` | `/api/v1/procurement/vendors/:id/rates` | `vendors.edit` | Add/update contracted unit rate for a material. |
| `POST` | `/api/v1/procurement/vendors/:id/reviews` | `vendors.edit` | Record vendor performance rating and review. |

#### 2.2 Material Requisitions (PR)
| Method | Endpoint | Permission Required | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/procurement/requisitions` | `requisitions.view` | List requisitions by project, status, priority. |
| `POST` | `/api/v1/procurement/requisitions` | `requisitions.create` | Create requisition (validates against BOQ baseline). |
| `GET` | `/api/v1/procurement/requisitions/:id` | `requisitions.view` | Get requisition details with line items and approvals. |
| `PATCH` | `/api/v1/procurement/requisitions/:id` | `requisitions.edit` | Edit requisition items (only in `DRAFT` status). |
| `POST` | `/api/v1/procurement/requisitions/:id/submit` | `requisitions.create` | Submit requisition for review/approval. |
| `POST` | `/api/v1/procurement/requisitions/:id/approve` | `requisitions.approve` | Approve requisition (Tier PM / Commercial). |
| `POST` | `/api/v1/procurement/requisitions/:id/reject` | `requisitions.approve` | Reject requisition with mandatory comments. |

#### 2.3 RFQ & Comparative Analysis
| Method | Endpoint | Permission Required | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/procurement/rfqs` | `rfq.view` | List RFQs by status. |
| `POST` | `/api/v1/procurement/rfqs` | `rfq.create` | Create RFQ from approved PR items. |
| `GET` | `/api/v1/procurement/rfqs/:id` | `rfq.view` | Get RFQ details and participating vendors. |
| `POST` | `/api/v1/procurement/rfqs/:id/vendors` | `rfq.create` | Invite vendors to quote. |
| `POST` | `/api/v1/procurement/rfqs/:id/quotes` | `rfq.edit` | Log vendor quotation response (rates, freight, taxes). |
| `GET` | `/api/v1/procurement/rfqs/:id/comparative-statement` | `rfq.view` | Generate Comparative Statement with L1 highlights. |
| `POST` | `/api/v1/procurement/rfqs/:id/select-vendor` | `rfq.approve` | Finalize vendor selection with justification. |

#### 2.4 Purchase Orders (PO)
| Method | Endpoint | Permission Required | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/procurement/purchase-orders` | `purchase_orders.view` | List POs by project, vendor, status. |
| `POST` | `/api/v1/procurement/purchase-orders` | `purchase_orders.create` | Create draft PO (from RFQ, PR, or direct). |
| `GET` | `/api/v1/procurement/purchase-orders/:id` | `purchase_orders.view` | Get PO details, item lines, approvals, GRNs. |
| `PATCH` | `/api/v1/procurement/purchase-orders/:id` | `purchase_orders.edit` | Edit draft PO. |
| `POST` | `/api/v1/procurement/purchase-orders/:id/submit-approval` | `purchase_orders.create` | Route PO through multi-tier approval chain. |
| `POST` | `/api/v1/procurement/purchase-orders/:id/approve` | `purchase_orders.approve_tier1` / `tier2` / `tier3` | Approve PO at current tier. |
| `POST` | `/api/v1/procurement/purchase-orders/:id/dispatch` | `purchase_orders.create` | Dispatch approved PO to vendor (generates PDF & outbox event). |
| `POST` | `/api/v1/procurement/purchase-orders/:id/amend` | `purchase_orders.create` | Create formal change order / revision. |

#### 2.5 Goods Receipt Notes (GRN)
| Method | Endpoint | Permission Required | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/procurement/grns` | `grn.view` | List GRNs by PO, vendor, date. |
| `POST` | `/api/v1/procurement/grns` | `grn.create` | Create GRN from PO (site delivery recording). |
| `GET` | `/api/v1/procurement/grns/:id` | `grn.view` | Get GRN with item counts and inspection photos. |
| `POST` | `/api/v1/procurement/grns/:id/certify` | `grn.inspect` | Certify accepted vs rejected items (generates Gate Pass). |

#### 2.6 Vendor Invoices & 3-Way Matching
| Method | Endpoint | Permission Required | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/procurement/invoices` | `invoices.view` | List invoices by vendor, PO, match status. |
| `POST` | `/api/v1/procurement/invoices` | `invoices.create` | Record vendor tax invoice. |
| `GET` | `/api/v1/procurement/invoices/:id` | `invoices.view` | Get invoice breakdown with 3-way match audit. |
| `POST` | `/api/v1/procurement/invoices/:id/run-match` | `invoices.verify` | Execute automated 3-way matching engine. |
| `POST` | `/api/v1/procurement/invoices/:id/approve` | `invoices.verify` | Approve invoice for payment (overrides variances if authorized). |

#### 2.7 Vendor Payments
| Method | Endpoint | Permission Required | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/procurement/payments` | `payments.view` | List payment vouchers. |
| `POST` | `/api/v1/procurement/payments` | `payments.create` | Record payment disbursement (advance, progress, retention). |
| `GET` | `/api/v1/procurement/dashboard/metrics` | `procurement.analytics` | Aggregated metrics (committed vs received vs invoiced costs). |

---

### 3. Core Zod Schemas Example

```typescript
import { z } from 'zod';

export const CreateVendorSchema = z.object({
  name: z.string().min(2).max(255),
  tradeName: z.string().optional(),
  category: z.enum([
    'CIVIL_MATERIALS',
    'ELECTRICAL',
    'PLUMBING',
    'WOODWORK',
    'FINISHES',
    'SUBCONTRACTOR',
    'SERVICES'
  ]),
  panNumber: z.string().regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, 'Invalid PAN format').optional(),
  gstin: z.string().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format').optional(),
  msmeType: z.enum(['MICRO', 'SMALL', 'MEDIUM', 'NONE']).default('NONE'),
  msmeRegistrationNo: z.string().optional(),
  primaryEmail: z.string().email().optional(),
  primaryPhone: z.string().min(10).max(15),
  creditDays: z.number().int().min(0).default(30),
  standardPaymentTerm: z.string().optional(),
  registeredAddress: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  pincode: z.string().optional()
});

export const CreatePurchaseOrderSchema = z.object({
  projectId: z.string().uuid(),
  vendorId: z.string().uuid(),
  requisitionId: z.string().uuid().optional(),
  designVersionId: z.string().uuid().optional(),
  orderType: z.enum(['STANDARD_MATERIAL', 'CUSTOM_FABRICATION', 'SERVICE_SUBCONTRACT']).default('STANDARD_MATERIAL'),
  deliveryAddress: z.string().min(5),
  expectedDeliveryDate: z.string().datetime(),
  paymentTerms: z.string().min(2),
  shippingTerms: z.string().optional(),
  retentionPercentage: z.number().min(0).max(100).default(0),
  advancePercentage: z.number().min(0).max(100).default(0),
  items: z.array(z.object({
    materialId: z.string().uuid(),
    prItemId: z.string().uuid().optional(),
    description: z.string().optional(),
    quantity: z.number().positive(),
    unitRate: z.number().positive(),
    taxRate: z.number().min(0).max(100).default(18.0)
  })).min(1, 'PO must have at least one line item')
});
```
