# AIW OS — Phase 5: Procurement & Vendor Management
## Document 05: RBAC Permission Matrix & Role Template Mappings

### 1. Permission Catalog Additions

To maintain least-privilege security and multi-tenant isolation, Phase 5 registers granular permissions under the `procurement` resource family:

| Permission Code | Name | Description |
| :--- | :--- | :--- |
| `vendors.view` | View Vendors | View vendor directory, profiles, categories, and public performance ratings. |
| `vendors.create` | Register Vendor | Onboard and register new vendors in draft status. |
| `vendors.edit` | Edit Vendor Details | Update vendor profiles, contacts, and material contracted rates. |
| `vendors.manage_sensitive` | Manage Sensitive Info | Access unmasked bank account numbers, IFSC codes, and financial verification tools. |
| `vendors.verify` | Verify & Onboard Vendor | Formally verify vendor KYC and promote status to ACTIVE for procurement. |
| `requisitions.view` | View Requisitions | View material requisitions across permitted projects. |
| `requisitions.create` | Create Requisitions | Create material requisitions against projects and link to BOQ items. |
| `requisitions.edit` | Edit Requisitions | Modify draft requisitions before submission. |
| `requisitions.approve` | Approve Requisitions | PM / Commercial approval for requisitions and budget overrun sign-off. |
| `rfq.view` | View RFQs | View Requests for Quotation and comparative statements. |
| `rfq.create` | Create & Issue RFQ | Draft RFQs, select materials from PR, and invite vendors. |
| `rfq.edit` | Record Vendor Quotes | Log incoming quotation prices and lead times. |
| `rfq.approve` | Finalize Vendor Selection | Approve comparative statements and select winning vendors. |
| `purchase_orders.view` | View Purchase Orders | View PO list, detail records, and tracking history. |
| `purchase_orders.create` | Create & Draft PO | Generate draft POs and submit them into approval chains. |
| `purchase_orders.edit` | Edit Draft POs | Modify draft PO line items before approval. |
| `purchase_orders.approve_tier1` | Approve PO Tier 1 | Approve POs up to ₹50,000 (Project Manager). |
| `purchase_orders.approve_tier2` | Approve PO Tier 2 | Approve POs from ₹50,001 to ₹5,00,000 (Commercial Head / Ops Director). |
| `purchase_orders.approve_tier3` | Approve PO Tier 3 | Approve POs exceeding ₹5,00,000 or budget overruns (Managing Director). |
| `purchase_orders.dispatch` | Dispatch PO to Vendor | Issue official signed PO document to vendor. |
| `grn.view` | View Goods Receipts | View site deliveries and inspection notes. |
| `grn.create` | Receive Site Goods | Log delivery challans, physical counts, and vehicle gate entries. |
| `grn.inspect` | Perform QC & Certify GRN | Accept/reject items, record damage photographic evidence, certify GRN. |
| `invoices.view` | View Vendor Invoices | View vendor bills, 3-way match results, and variances. |
| `invoices.create` | Log Vendor Invoice | Enter incoming vendor tax invoices and link to POs. |
| `invoices.verify` | Run & Verify 3-Way Match | Validate invoice against PO and GRN, approve variance exceptions. |
| `payments.view` | View Vendor Payments | View vendor payment vouchers and settlement ledgers. |
| `payments.create` | Record Payments | Create payment vouchers (advance, progress, retention). |
| `procurement.analytics` | View Procurement Analytics | View project committed costs, cash outflow projections, and vendor metrics. |

---

### 2. Role Template Mappings

The table below defines how standard AIW OS role templates map to Phase 5 capabilities:

| Role Template | Key Permissions Assigned | Typical Operational Responsibilities |
| :--- | :--- | :--- |
| **Super Admin / MD** | **ALL** permissions including `vendors.manage_sensitive`, `purchase_orders.approve_tier3`, and financial overrides. | Final business sign-off on major capital orders and full administrative oversight. |
| **Commercial Head** | `vendors.*`, `requisitions.*`, `rfq.*`, `purchase_orders.view`, `purchase_orders.create`, `purchase_orders.approve_tier1`, `purchase_orders.approve_tier2`, `invoices.verify`, `procurement.analytics`. | Manages vendor relationships, comparative evaluations, and Tier 2 commercial PO approvals. |
| **Procurement Manager** | `vendors.view`, `vendors.create`, `vendors.edit`, `requisitions.view`, `rfq.*`, `purchase_orders.view`, `purchase_orders.create`, `purchase_orders.edit`, `purchase_orders.approve_tier1`, `purchase_orders.dispatch`. | Negotiates pricing, handles RFQs, generates POs, and executes vendor dispatch. |
| **Project Manager** | `requisitions.view`, `requisitions.create`, `requisitions.approve`, `purchase_orders.view`, `purchase_orders.approve_tier1`, `grn.view`, `grn.inspect`. | Approves site material requirements, signs off on small local POs (Tier 1), reviews site QC receipts. |
| **Site Engineer** | `requisitions.view`, `requisitions.create`, `grn.view`, `grn.create`, `grn.inspect`. | Raises material demands directly from the site, inspects incoming delivery trucks, records accepted/rejected counts. |
| **Finance & Accounts** | `vendors.view`, `vendors.manage_sensitive`, `invoices.*`, `payments.*`, `purchase_orders.view`, `grn.view`, `procurement.analytics`. | Verifies vendor bank KYC, executes 3-way matching, manages advances/retentions, records payment transactions. |
| **Architect / Designer** | `purchase_orders.view` (scoped to assigned projects), `design_version.link`. | Reviews custom fabrication POs linked to their technical drawings to ensure adherence to architectural intent. |
