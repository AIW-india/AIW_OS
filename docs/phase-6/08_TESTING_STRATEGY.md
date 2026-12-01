# AIW OS — Phase 6: Finance, Accounts & Project Financial Management
## Document 08: Testing Strategy

### 1. Unit Tests (Vitest)
- Decimal half-up rounding, GST CGST/SGST vs. IGST split, invoice totals, retention & advance recovery math, and project gross margin/profitability formulas.

### 2. API Integration & Security Tests (Supertest + Vitest)
- Customer invoice creation, issuance immutability, payment allocation, and unallocated advance tracking.
- Duplicate payment/invoice prevention.
- Expense submission, self-approval block (`403`), and reimbursement.
- Payroll run generation, salary structure confidentiality (`403` for unauthorized roles), and approval.
- Contractor work certificate certification -> approval -> payment flow.
- Cross-tenant organisation isolation (`404`) and audit log verification.

### 3. Browser-Based Manual QA
- Full end-to-end walkthrough across `/finance`, `/finance/invoices`, `/finance/customer-payments`, `/finance/expenses`, `/finance/payroll`, `/finance/contractors`, `/finance/cash-flow`, `/finance/reports`, and `/finance/settings` with zero console/network errors.
