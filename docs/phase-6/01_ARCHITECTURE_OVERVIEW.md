# AIW OS — Phase 6: Finance, Accounts & Project Financial Management
## Document 01: Architecture Overview & Financial Data Ownership

### 1. Executive Summary
Phase 6 introduces **Finance, Accounts & Project Financial Management** to AIW OS, unifying customer billing (Accounts Receivable), project/office expense management, employee payroll, contractor work-certified payments, real-time project profitability, and cash flow forecasting.

### 2. Core Architectural Principles
1. **Single Source of Truth (Zero Duplication):**
   - **Procurement Costs:** Reuses Phase 5 `PurchaseOrder` (Committed Cost), `GoodsReceiptNote` (Received Cost), `VendorInvoice` (Invoiced Cost), and `VendorPayment` (Paid Cost). Phase 6 **never** duplicates vendor bills or vendor payments.
   - **Projects & Commercial Baselines:** Reuses Phase 3 `Project` (`budgetBaselineAmount`, `sourceQuotationId`) and `ProjectMilestone` for milestone-linked customer invoicing.
   - **Customers & Workforce:** Reuses Phase 1 `Customer` and Phase 0 `User` / `Department` / `Designation`.
   - **RBAC & Audit:** Reuses Phase 0 `Permission`, `Role`, and `recordAuditEvent`.
2. **Payment Recording vs. Bank Settlement:**
   - Recording a customer receipt or employee/contractor payment in AIW OS updates operational ledgers and queues an asynchronous outbox event for external accounting/banking (e.g., Odoo/Tally). AIW OS **never** claims a bank transfer occurred merely because a payment record was created.
3. **Strict Decimal Precision:**
   - All monetary fields use `Decimal(18, 2)`, quantities use `Decimal(18, 4)`, and tax/retention percentages use `Decimal(5, 2)`. JavaScript floating-point arithmetic is prohibited for financial calculations.
4. **Immutable Financial Audit Trail:**
   - Issued customer invoices, credit/debit notes, approved payroll runs, and recorded payments cannot be deleted or silently edited. Corrections require formal revisions, credit/debit notes, or reversal entries.

---

### 3. Financial Data Ownership Matrix

| Domain | Source of Truth Model | Phase | Phase 6 Relationship |
| :--- | :--- | :--- | :--- |
| **Contract Value & Baseline** | `Project.budgetBaselineAmount`, `Quotation` | Phase 2–3 | Read-only commercial baseline for project profitability. |
| **Customer Master** | `Customer`, `CustomerAddress` | Phase 1 | `CustomerInvoice` & `CustomerPayment` link to `customerId`. |
| **Procurement Commitments & AP** | `PurchaseOrder`, `VendorInvoice`, `VendorPayment` | Phase 5 | Aggregated into Project Financial Management & Cash Flow; **not** duplicated. |
| **Customer Billing (AR)** | `CustomerInvoice`, `CustomerPayment`, `PaymentAllocation` | Phase 6 | Owned by Phase 6; linked to `Project`, `ProjectMilestone`, `Customer`. |
| **Project & Office Expenses** | `ExpenseClaim`, `ExpenseItem`, `ExpenseCategory` | Phase 6 | Captures site/office/travel expenses **not** billed via Phase 5 `VendorInvoice`. |
| **Employee Payroll** | `EmployeeSalaryStructure`, `PayrollRun`, `Payslip` | Phase 6 | Links to `User`; tracks gross, allowances, deductions, and net payable. |
| **Contractor Payments** | `ContractorWorkCertificate`, `ContractorPayment` | Phase 6 | Work-completion certified billing (linked to `Project`, `ProjectMilestone`, and optionally `Vendor`). |
