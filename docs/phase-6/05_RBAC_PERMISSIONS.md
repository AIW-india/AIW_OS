# AIW OS — Phase 6: Finance, Accounts & Project Financial Management
## Document 05: RBAC Permission Matrix

### 1. Granular Phase 6 Permissions
- `finance.dashboard.view` (`superAdminDefault: true`)
- `finance.config.view` (`superAdminDefault: true`), `finance.config.manage` (`superAdminDefault: true`)
- `finance.invoices.view` (`superAdminDefault: true`), `finance.invoices.create` (`superAdminDefault: true`), `finance.invoices.issue` (`superAdminDefault: false`)
- `finance.payments.view` (`superAdminDefault: true`), `finance.payments.create` (`superAdminDefault: true`)
- `finance.expenses.view` (`superAdminDefault: true`), `finance.expenses.create` (`superAdminDefault: true`), `finance.expenses.approve` (`superAdminDefault: false`), `finance.expenses.reimburse` (`superAdminDefault: false`)
- `finance.payroll.view` (`superAdminDefault: false`), `finance.payroll.manage` (`superAdminDefault: false`), `finance.payroll.approve` (`superAdminDefault: false`)
- `finance.contractors.view` (`superAdminDefault: true`), `finance.contractors.create` (`superAdminDefault: true`), `finance.contractors.certify` (`superAdminDefault: false`), `finance.contractors.approve` (`superAdminDefault: false`), `finance.contractors.pay` (`superAdminDefault: false`)
- `finance.reports.view` (`superAdminDefault: true`)

### 2. Separation of Duties Rules
- **Super Admin Restriction:** Organisation Super Admin does **not** automatically receive `finance.invoices.issue`, `finance.expenses.approve`, `finance.payroll.*`, or `finance.contractors.approve/pay`.
- **Self-Approval Block:** Users cannot approve their own `ExpenseClaim` or certify/approve their own `ContractorWorkCertificate`.
- **Salary Confidentiality:** `EmployeeSalaryStructure` and `Payslip` endpoints are strictly gated behind `finance.payroll.view` / `finance.payroll.manage` (or `userId === req.auth.userId` for personal payslips).
