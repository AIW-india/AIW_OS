# AIW OS — Phase 6: Finance, Accounts & Project Financial Management
## Document 02: Business Workflow Specifications

### 1. Customer Invoicing (Accounts Receivable)
- **Invoice Types:** `ADVANCE`, `MILESTONE`, `PARTIAL`, `FINAL`, `CREDIT_NOTE`, `DEBIT_NOTE`.
- **Lifecycle:** `DRAFT` -> `ISSUED` -> `PARTIALLY_PAID` -> `PAID` | `OVERDUE` | `CANCELLED`.
- **Rules:**
  - `DRAFT` invoices can be edited. Once `ISSUED`, the invoice is immutable; adjustments require a `CREDIT_NOTE`, `DEBIT_NOTE`, or formal `revisionNumber` increment.
  - Milestone-linked invoices reference `ProjectMilestone.id` and validate that cumulative invoiced percentage/amount does not exceed contract value + approved variations.

### 2. Customer Payment Recording & Allocation
- **Payment Types:** `ADVANCE`, `MILESTONE`, `PROGRESS`, `FINAL`.
- **Allocation:** A `CustomerPayment` can be allocated across 1..N `CustomerInvoice` records via `CustomerPaymentAllocation`. Any unallocated remainder is tracked as **Unallocated Customer Advance** (`unallocatedAmount`), which can be applied to future invoices.
- **Settlement Distinction:** Payments are recorded with `settlementStatus = 'RECORDED'` (operational receipt) and optionally reconciled to `'BANK_RECONCILED'` once bank statement confirmation arrives.

### 3. Expense Management
- **Categories:** `SITE_EXPENSE`, `TRAVEL`, `OFFICE_EXPENSE`, `UTILITIES`, `MISCELLANEOUS`.
- **Lifecycle:** `DRAFT` -> `SUBMITTED` -> `APPROVED` -> `REIMBURSED` | `REJECTED`.
- **Anti-Duplication Rule:** Expenses are strictly for non-PO/non-vendor-invoice operational outlays (petty cash, travel, site incidentals). UI and API enforce a declaration that the expense is not already captured in Phase 5 `VendorInvoice`.

### 4. Employee Payroll
- **Salary Structure:** Per-employee `EmployeeSalaryStructure` (Basic, HRA, Special Allowance, Conveyance, PF/ESI/PT/TDS placeholders) linked to `User.id`.
- **Monthly Payroll Run:** `DRAFT` -> `PROCESSED` -> `APPROVED` -> `PAID`.
- **Payslip Generation:** Generates immutable `Payslip` snapshots per employee for the payroll period, deducting active salary advances/recoveries.

### 5. Contractor Payments (Work-Certified)
- **Basis:** Contractors are paid based on **approved completed work** (`ContractorWorkCertificate` referencing `Project`, `ProjectMilestone`, approved quantity, and contract rate), **not** attendance.
- **Deductions:** Supports configurable **Retention Deduction (%)** and **Advance Recovery** before computing `netPayableAmount`.
- **Lifecycle:** `DRAFT` -> `SUBMITTED` -> `CERTIFIED` (by PM/QS) -> `APPROVED` (by Finance) -> `PAID`.

### 6. Cash Flow Management
- **Inflows:** Expected customer receipts from `ISSUED` / `PARTIALLY_PAID` invoices and upcoming `ProjectMilestone` schedules.
- **Outflows:** Unpaid Phase 5 `VendorInvoice` balances, approved `ExpenseClaim` reimbursements, `PayrollRun` obligations, and certified `ContractorWorkCertificate` payables.
- **Disclaimer:** Cash flow forecasts are explicitly labeled as projections, never actual bank balances.
