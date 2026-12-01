# AIW OS — Phase 6: Finance, Accounts & Project Financial Management
## Document 04: API Specification (`/api/v1/finance/*`)

### 1. Financial Configuration
- `GET /api/v1/finance/config` (`finance.config.view`) — Get organisation financial settings.
- `PATCH /api/v1/finance/config` (`finance.config.manage`) — Update FY, GST, numbering, and approval thresholds.

### 2. Customer Invoicing (AR)
- `GET /api/v1/finance/invoices` (`finance.invoices.view`) — List customer invoices (filter by project, customer, status, overdue).
- `POST /api/v1/finance/invoices` (`finance.invoices.create`) — Create draft customer invoice (project/milestone/advance/credit note).
- `GET /api/v1/finance/invoices/:id` (`finance.invoices.view`) — Get invoice details, line items, and payment allocations.
- `POST /api/v1/finance/invoices/:id/issue` (`finance.invoices.issue`) — Issue invoice (locks editing, generates immutable snapshot).
- `GET /api/v1/finance/invoices/:id/pdf` (`finance.invoices.view`) — Generate tax invoice PDF.

### 3. Accounts Receivable (Customer Payments)
- `GET /api/v1/finance/customer-payments` (`finance.payments.view`) — List customer receipts.
- `POST /api/v1/finance/customer-payments` (`finance.payments.create`) — Record customer payment & allocate to invoices.
- `POST /api/v1/finance/customer-payments/:id/allocate` (`finance.payments.create`) — Allocate unallocated advance to an invoice.

### 4. Expense Management
- `GET /api/v1/finance/expenses` (`finance.expenses.view`) — List expense claims.
- `POST /api/v1/finance/expenses` (`finance.expenses.create`) — Submit expense claim with receipt attachment.
- `POST /api/v1/finance/expenses/:id/approve` (`finance.expenses.approve`) — Approve expense claim.
- `POST /api/v1/finance/expenses/:id/reimburse` (`finance.expenses.reimburse`) — Record reimbursement.

### 5. Employee Payroll
- `GET /api/v1/finance/payroll/structures` (`finance.payroll.view`) — List employee salary structures (masked/restricted).
- `PUT /api/v1/finance/payroll/structures/:userId` (`finance.payroll.manage`) — Configure employee salary structure.
- `GET /api/v1/finance/payroll/runs` (`finance.payroll.view`) — List monthly payroll runs.
- `POST /api/v1/finance/payroll/runs` (`finance.payroll.manage`) — Generate monthly payroll run & payslips.
- `POST /api/v1/finance/payroll/runs/:id/approve` (`finance.payroll.approve`) — Approve payroll run.

### 6. Contractor Payments
- `GET /api/v1/finance/contractor-certificates` (`finance.contractors.view`) — List contractor work certificates.
- `POST /api/v1/finance/contractor-certificates` (`finance.contractors.create`) — Create work completion certificate.
- `POST /api/v1/finance/contractor-certificates/:id/certify` (`finance.contractors.certify`) — Certify completed work.
- `POST /api/v1/finance/contractor-certificates/:id/approve` (`finance.contractors.approve`) — Approve for payment.
- `POST /api/v1/finance/contractor-payments` (`finance.contractors.pay`) — Record contractor payment.

### 7. Project Financials, Cash Flow & Reports
- `GET /api/v1/finance/projects/:projectId/summary` (`projects.costs.view`) — Complete project P&L, margin, receivables, and committed/actual costs.
- `GET /api/v1/finance/cash-flow/forecast` (`finance.reports.view`) — Projected inflows vs. outflows.
- `GET /api/v1/finance/dashboard/metrics` (`finance.dashboard.view`) — Executive financial KPIs.
- `GET /api/v1/finance/reports/:reportType` (`finance.reports.view`) — Ageing, profitability, expense, payroll, and contractor reports.
