# AIW OS — Phase 6: Finance, Accounts & Project Financial Management
## Document 06: Frontend Structure (`apps/web/src/modules/finance/`)

### 1. Navigation (`AppShell.tsx`)
Dedicated **Finance & Accounts** section with permission-gated links:
- **Finance Dashboard** (`/finance`)
- **Customer Invoices** (`/finance/invoices`)
- **Customer Payments** (`/finance/customer-payments`)
- **Expenses** (`/finance/expenses`)
- **Employee Payroll** (`/finance/payroll`)
- **Contractor Payments** (`/finance/contractors`)
- **Cash Flow** (`/finance/cash-flow`)
- **Financial Reports** (`/finance/reports`)
- **Financial Settings** (`/finance/settings`)

### 2. Project Financial Workspace
Embedded tab/page within Project Details (`/projects/:id/financials`) displaying Contract Value, Approved Variations, Customer Invoiced vs. Collected, Phase 5 Procurement Committed/Received/Invoiced Costs, Contractor Costs, Other Expenses, Gross Margin, and Profitability %.

### 3. UX Standards
All pages must implement loading spinners, empty states, inline validation, error banners, confirmation dialogs for irreversible actions (issuing invoices, approving payroll), and responsive tables.
