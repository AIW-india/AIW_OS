# AIW OS — Phase 6: Finance, Accounts & Project Financial Management
## Document 07: Financial Rules, Precision & Calculations

### 1. Decimal Precision & Rounding
- **Monetary Amounts:** `Decimal(18, 2)` (stored in PostgreSQL `NUMERIC(18, 2)`).
- **Quantities:** `Decimal(18, 4)`.
- **Percentages (GST, Retention):** `Decimal(5, 2)`.
- **Rounding Rule:** Standard half-up rounding to 2 decimal places (`ROUND_HALF_UP`) at line-item tax and document total boundaries.

### 2. Tax Calculation Order (GST)
1. `lineSubtotal = quantity * unitRate`
2. `lineDiscount = lineSubtotal * (discountPct / 100)` (if applicable)
3. `taxableValue = lineSubtotal - lineDiscount`
4. `taxAmount = taxableValue * (taxRate / 100)` (split into CGST + SGST or IGST based on `OrganisationFinancialConfig` state code vs. customer state code — exact GST treatment marked configurable/TBD).
5. `lineTotal = taxableValue + taxAmount`

### 3. Project Financial Metrics (Zero Double-Counting)
For any `Project`:
- **Contract Value:** `Project.budgetBaselineAmount`
- **Approved Variations:** $\sum(\text{Approved Variation Orders / Debit Notes})$
- **Total Revised Contract Value:** $\text{Contract Value} + \text{Approved Variations}$
- **Customer Invoiced:** $\sum(\text{Issued CustomerInvoice.totalAmount}) - \sum(\text{Credit Notes})$
- **Customer Collected:** $\sum(\text{CustomerPayment.amount})$
- **Outstanding Receivables:** $\text{Customer Invoiced} - \text{Customer Collected}$
- **Procurement Committed Cost:** $\sum(\text{Phase 5 Approved/Dispatched/Completed PO.totalAmount})$
- **Procurement Invoiced Cost:** $\sum(\text{Phase 5 Verified VendorInvoice.totalAmount})$
- **Other Project Expenses:** $\sum(\text{Approved ExpenseClaim.totalAmount where projectId = Project.id})$
- **Contractor Costs:** $\sum(\text{Certified ContractorWorkCertificate.grossAmount})$
- **Employee Labour Costs:** $\sum(\text{Allocated Payroll / Timesheet Cost})$ (if project-allocated)
- **Total Actual Project Cost:** $\text{Procurement Invoiced Cost} + \text{Other Project Expenses} + \text{Contractor Costs} + \text{Employee Labour Costs}$
- **Project Gross Margin:** $\text{Total Revised Contract Value} - \text{Total Actual Project Cost}$
- **Project Profitability (%):** $\left(\frac{\text{Project Gross Margin}}{\text{Total Revised Contract Value}}\right) \times 100$
