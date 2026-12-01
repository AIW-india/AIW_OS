# AIW OS — Phase 5: Procurement & Vendor Management
## Document 02: Business Workflow Specifications

### 1. End-to-End Procurement Lifecycle

The end-to-end flow from project site requirement to final vendor settlement is illustrated below:

```
[ Site Engineer / PM ]
        |
        v
1. Material Requisition (PR) ---> [ Budget & Spec Check ]
                                             |
                                  Approved by PM / Commercial
                                             |
                                             v
2. Request for Quotation (RFQ) <--- [ Vendor Catalog & Shortlist ]
        |
        v
3. Quotation Comparison Statement (CS) ---> [ Vendor Selection ]
                                                    |
                                                    v
4. Purchase Order (PO) Drafting -------------> [ Multi-Level Approval ]
                                                    | (Tier 1 / 2 / 3)
                                                    v
5. PO Dispatch to Vendor <------------------- PO Approved
        |
        v
6. Site Delivery & Goods Receipt (GRN) -------> [ QC Inspection & Gate Pass ]
        |                                           |
        | Accept / Reject                           v
        +-----------------------------------> [ GRN Certified ]
                                                    |
                                                    v
7. Vendor Invoice Submission ---------------> [ 3-Way Matching Check ]
                                              (PO vs. GRN vs. Invoice)
                                                    |
                                                    v
8. Payment Certificate & Retention ---------> [ Payment Execution ]
                                              (Advance / Milestone / Final)
```

---

### 2. Workflow Breakdown

#### 2.1 Vendor Registration & Onboarding Lifecycle
- **States:** `DRAFT` -> `UNDER_VERIFICATION` -> `APPROVED` -> `ACTIVE` | `SUSPENDED` | `BLACKLISTED`
- **Verification Criteria:**
  - Valid GSTIN format and state code verification.
  - PAN document and corporate identification.
  - Bank Account verification (Cancelled Cheque / Bank Letter).
  - MSME / Udyam registration status (for 45-day MSME statutory compliance tracking).
- **Security Control:** Bank details (Account Number, IFSC, Beneficiary Name) are masked in standard UI and accessible only to users with `vendors.manage_sensitive` permission (Finance & Super Admin).

#### 2.2 Material Requisition (PR) Workflow
- **Initiator:** Site Engineer, Project Manager, or Estimation Engineer.
- **Payload:** Target Project, Delivery Location, Expected Date, Line Items referencing `Material` (SKU, Qty, Required Date, Specifications, and optional `BoqItem` link).
- **Validation:**
  - Requisition items check against project baseline BOQ quantities if linked.
  - If requested quantity exceeds BOQ budget, the PR is automatically flagged as `BUDGET_OVERRUN` and requires an elevated approval tier (Director / Head of Execution).
- **States:** `DRAFT` -> `SUBMITTED` -> `UNDER_REVIEW` -> `APPROVED` | `REJECTED` | `CANCELLED`

#### 2.3 RFQ & Comparative Statement (CS) Analysis
- **RFQ Generation:** Procurement team generates RFQs for approved PR line items and invites 1 to N registered vendors.
- **Quotation Submission:** Vendor quotes (unit rate, freight, GST %, lead time, payment terms, validity) are logged.
- **Comparative Statement Generation:**
  - Automated comparison matrix calculating: Landed Cost per unit = `Rate + Freight + Unloading + (Rate * GST%)`.
  - Highlights lowest compliant bidder (L1).
  - If selecting a vendor other than L1, the procurement officer must record mandatory justification comments.

#### 2.4 Purchase Order (PO) Drafting & Multi-Tier Approvals
- **PO Types:**
  - `STANDARD_MATERIAL`: Standard building/interior materials (plywood, tiles, paint, sanitaryware).
  - `CUSTOM_FABRICATION`: Bespoke items (kitchen millwork, vanity, metal screens) linked to an approved `DesignVersion`.
  - `SERVICE_SUBCONTRACT`: Subcontractor work orders linked to `LabourRate`.
- **Configurable Multi-Tier Approval Matrix (INR Thresholds):**
  - **Tier 1 (Up to ₹50,000):** Approved by Project Manager or Procurement Manager.
  - **Tier 2 (₹50,001 to ₹5,00,000):** Approved by Commercial Head / Operations Director.
  - **Tier 3 (Above ₹5,00,000 or Budget Overrun):** Approved by Managing Director / Super Admin.
- **Amendment & Revision Rule:**
  - Once a PO is `APPROVED` and `DISPATCHED`, it is immutable. Any price or quantity variation requires a formal **PO Amendment / Change Order** (`RevisionNumber` increment), which captures the delta and re-triggers required approval tiers.

#### 2.5 Goods Receipt Note (GRN) & Site Quality Inspection
- **Site Reception:** When a shipment arrives at the project site, the Site Engineer logs a GRN against an active PO.
- **Physical Inspection Details:**
  - Delivery Challan Number and Date.
  - Vehicle Number and Transporter details.
  - Line-by-line inspection: `Ordered Qty`, `Challan Qty`, `Received Qty`, `Accepted Qty`, `Damaged/Rejected Qty`.
  - Photographic evidence of damaged items or quality defects.
  - Physical Gate Pass issuance.
- **Stock & Financial Impact:**
  - `Received Cost` is calculated on `Accepted Qty`.
  - Rejected quantities generate a **Debit Note Requirement** or supplier return challan.

#### 2.6 Three-Way Matching (PO vs. GRN vs. Invoice)
- Vendor submits Tax Invoice referencing PO Number and Challan/GRN numbers.
- Automated tolerance validation is performed:
  1. **Quantity Match:** `Invoice Qty` must not exceed cumulative `Accepted Qty` on linked GRNs.
  2. **Price Match:** `Invoice Unit Rate` must equal agreed `PO Unit Rate`.
  3. **Tolerance Limits:** Configurable tolerance (default: 0% price deviation, max 1% rounding variation).
- **Match Status:**
  - `PERFECT_MATCH`: Automated verification; advances to payment queue.
  - `VARIANCE_DETECTED`: Invoice flagged with discrepancy highlights (e.g., rate mismatch, excess quantity billed). Requires Finance Manager exception approval.

#### 2.7 Vendor Payments, Retentions & Advance Tracking
- **Payment Types:**
  - `ADVANCE`: Mobilization advance against PO (deducted proportionally from subsequent invoices).
  - `PROGRESS_PAYMENT`: Payment against verified GRN / 3-way matched invoice.
  - `RETENTION_RELEASE`: Release of held retention percentage (typically 5%–10%) after defect liability period.
- **Project Financial Metrics Formulae:**
  - **Committed Cost:** $\sum(\text{Active Approved PO Total})$.
  - **Received Cost:** $\sum(\text{Accepted GRN Line Qty} \times \text{PO Unit Rate})$.
  - **Invoiced Cost:** $\sum(\text{Verified Vendor Invoices})$.
  - **Paid Cost:** $\sum(\text{Executed Payments})$.
  - **Cost to Complete (Estimate):** $\max(0, \text{Project Budget Baseline} - \text{Committed Cost})$.
