import { prisma } from '../../database/prisma.js';

export interface PermissionDef {
  code: string;
  module: string;
  action: string;
  description: string;
  superAdminDefault: boolean;
}

export const BASELINE_PERMISSIONS: PermissionDef[] = [
  // Organisation
  { code: 'organisation.view', module: 'organisation', action: 'view', description: 'View organisation details', superAdminDefault: true },
  { code: 'organisation.manage', module: 'organisation', action: 'manage', description: 'Update organisation settings and status', superAdminDefault: true },

  // Users
  { code: 'users.view', module: 'users', action: 'view', description: 'View organisation users', superAdminDefault: true },
  { code: 'users.create', module: 'users', action: 'create', description: 'Create and invite users', superAdminDefault: true },
  { code: 'users.update', module: 'users', action: 'update', description: 'Update user details, department, designation', superAdminDefault: true },
  { code: 'users.deactivate', module: 'users', action: 'deactivate', description: 'Deactivate and reactivate user accounts', superAdminDefault: true },

  // Departments
  { code: 'departments.view', module: 'departments', action: 'view', description: 'View departments', superAdminDefault: true },
  { code: 'departments.manage', module: 'departments', action: 'manage', description: 'Create, update, and archive departments', superAdminDefault: true },

  // Designations
  { code: 'designations.view', module: 'designations', action: 'view', description: 'View designations', superAdminDefault: true },
  { code: 'designations.manage', module: 'designations', action: 'manage', description: 'Create, update, and archive designations', superAdminDefault: true },

  // Roles & Permissions
  { code: 'roles.view', module: 'roles', action: 'view', description: 'View roles and permissions', superAdminDefault: true },
  { code: 'roles.create', module: 'roles', action: 'create', description: 'Create custom roles', superAdminDefault: true },
  { code: 'roles.manage', module: 'roles', action: 'manage', description: 'Update roles, configure permissions, and assign user roles', superAdminDefault: true },

  // Projects & Execution
  { code: 'projects.view', module: 'projects', action: 'view', description: 'View assigned or permitted projects', superAdminDefault: true },
  { code: 'projects.view_all', module: 'projects', action: 'view_all', description: 'View all organisation projects regardless of assignment', superAdminDefault: true },
  { code: 'projects.create', module: 'projects', action: 'create', description: 'Create new projects from accepted quotations or proposals', superAdminDefault: true },
  { code: 'projects.update', module: 'projects', action: 'update', description: 'Update project details, schedule, and settings', superAdminDefault: true },
  { code: 'projects.delete', module: 'projects', action: 'delete', description: 'Archive or delete projects', superAdminDefault: true },
  { code: 'projects.assign', module: 'projects', action: 'assign', description: 'Assign project manager and team members', superAdminDefault: true },
  { code: 'projects.membership.manage', module: 'projects', action: 'manage_membership', description: 'Manage user project memberships and roles', superAdminDefault: true },
  { code: 'projects.milestones.manage', module: 'projects', action: 'manage_milestones', description: 'Create, update, and sequence project milestones', superAdminDefault: true },
  { code: 'projects.tasks.create', module: 'projects', action: 'create_tasks', description: 'Create project tasks', superAdminDefault: true },
  { code: 'projects.tasks.assign', module: 'projects', action: 'assign_tasks', description: 'Assign tasks to team members', superAdminDefault: true },
  { code: 'projects.tasks.update', module: 'projects', action: 'update_tasks', description: 'Update task status, priority, and completion', superAdminDefault: true },
  { code: 'projects.documents.view', module: 'projects', action: 'view_documents', description: 'View and download project documents', superAdminDefault: true },
  { code: 'projects.documents.upload', module: 'projects', action: 'upload_documents', description: 'Upload project drawings, contracts, and documents', superAdminDefault: true },
  { code: 'projects.documents.delete', module: 'projects', action: 'delete_documents', description: 'Delete project documents', superAdminDefault: true },
  { code: 'projects.budget.view', module: 'projects', action: 'view_budget', description: 'View commercial baseline and project budget', superAdminDefault: true },
  { code: 'projects.costs.view', module: 'projects', action: 'view_costs', description: 'View project financial costs and budget utilisation', superAdminDefault: true },

  // Designs & Approvals (Phase 4)
  { code: 'designs.view', module: 'designs', action: 'view', description: 'View design packages, drawings, renders, and revisions', superAdminDefault: true },
  { code: 'designs.create', module: 'designs', action: 'create', description: 'Create design packages and draft versions', superAdminDefault: true },
  { code: 'designs.update', module: 'designs', action: 'update', description: 'Update design package details and descriptions', superAdminDefault: true },
  { code: 'designs.delete', module: 'designs', action: 'delete', description: 'Delete or archive design packages', superAdminDefault: true },
  { code: 'designs.assign', module: 'designs', action: 'assign', description: 'Assign designers to design packages', superAdminDefault: true },
  { code: 'designs.submit', module: 'designs', action: 'submit', description: 'Submit design versions for internal review', superAdminDefault: true },
  { code: 'designs.review', module: 'designs', action: 'review', description: 'Review designs and provide internal feedback', superAdminDefault: true },
  { code: 'designs.approve_internal', module: 'designs', action: 'approve_internal', description: 'Perform final internal owner/super-admin approval', superAdminDefault: true },
  { code: 'designs.manage_versions', module: 'designs', action: 'manage_versions', description: 'Create and manage design version revisions', superAdminDefault: true },
  { code: 'designs.upload', module: 'designs', action: 'upload', description: 'Upload drawings, renders, and design specifications', superAdminDefault: true },
  { code: 'designs.client_approval.view', module: 'designs', action: 'view_client_approval', description: 'View client approval records and history', superAdminDefault: true },
  { code: 'designs.client_approval.record', module: 'designs', action: 'record_client_approval', description: 'Record client sign-off, approval, or revision decisions', superAdminDefault: true },
  { code: 'designs.comments.create', module: 'designs', action: 'create_comments', description: 'Post design and version review comments', superAdminDefault: true },
  { code: 'designs.approve_client', module: 'designs', action: 'approve_client', description: 'Client approval status recording (legacy alias)', superAdminDefault: true },

  // Site Operations & DPR
  { code: 'site.dpr.create', module: 'site', action: 'create_dpr', description: 'Create and submit daily progress reports', superAdminDefault: true },
  { code: 'site.dpr.review', module: 'site', action: 'review_dpr', description: 'Review and sign-off daily progress reports', superAdminDefault: true },
  { code: 'site.photos.upload', module: 'site', action: 'upload_photos', description: 'Upload site photographs and progress evidence', superAdminDefault: true },
  { code: 'site.materials.request', module: 'site', action: 'request_materials', description: 'Raise site material requirement requests', superAdminDefault: true },
  { code: 'site.inspections.manage', module: 'site', action: 'manage_inspections', description: 'Schedule and perform site quality inspections', superAdminDefault: true },

  // Procurement (Phase 5 Granular Permissions)
  { code: 'vendors.view', module: 'procurement', action: 'view_vendors', description: 'View vendor directory, profiles, categories, and public performance ratings', superAdminDefault: true },
  { code: 'vendors.create', module: 'procurement', action: 'create_vendors', description: 'Register new vendor', superAdminDefault: true },
  { code: 'vendors.edit', module: 'procurement', action: 'edit_vendors', description: 'Update vendor profile, contacts, documents, and contracted material rates', superAdminDefault: true },
  { code: 'vendors.manage_sensitive', module: 'procurement', action: 'manage_sensitive_vendors', description: 'Access unmasked bank account numbers, IFSC codes, and financial details', superAdminDefault: false },
  { code: 'vendors.verify', module: 'procurement', action: 'verify_vendors', description: 'Formally verify vendor KYC and promote status to ACTIVE', superAdminDefault: false },
  { code: 'requisitions.view', module: 'procurement', action: 'view_requisitions', description: 'View material requisitions across permitted projects', superAdminDefault: true },
  { code: 'requisitions.create', module: 'procurement', action: 'create_requisitions', description: 'Create material requisitions and link to BOQ items', superAdminDefault: true },
  { code: 'requisitions.edit', module: 'procurement', action: 'edit_requisitions', description: 'Modify draft requisitions before submission', superAdminDefault: true },
  { code: 'requisitions.approve', module: 'procurement', action: 'approve_requisitions', description: 'PM / Commercial approval for requisitions and budget overrun sign-off', superAdminDefault: false },
  { code: 'rfq.view', module: 'procurement', action: 'view_rfqs', description: 'View Requests for Quotation and comparative statements', superAdminDefault: true },
  { code: 'rfq.create', module: 'procurement', action: 'create_rfqs', description: 'Draft RFQs, select materials from PR, and invite vendors', superAdminDefault: true },
  { code: 'rfq.edit', module: 'procurement', action: 'edit_rfqs', description: 'Log vendor quotation response rates and terms', superAdminDefault: true },
  { code: 'rfq.approve', module: 'procurement', action: 'approve_rfqs', description: 'Finalize vendor selection and approve comparative statements', superAdminDefault: false },
  { code: 'purchase_orders.view', module: 'procurement', action: 'view_purchase_orders', description: 'View PO list, details, and tracking history', superAdminDefault: true },
  { code: 'purchase_orders.create', module: 'procurement', action: 'create_purchase_orders', description: 'Create draft POs and submit into approval chains', superAdminDefault: true },
  { code: 'purchase_orders.edit', module: 'procurement', action: 'edit_purchase_orders', description: 'Modify draft PO line items before approval', superAdminDefault: true },
  { code: 'purchase_orders.approve_tier1', module: 'procurement', action: 'approve_po_tier1', description: 'Approve POs up to Tier 1 threshold (Project Manager)', superAdminDefault: false },
  { code: 'purchase_orders.approve_tier2', module: 'procurement', action: 'approve_po_tier2', description: 'Approve POs up to Tier 2 threshold (Commercial Head)', superAdminDefault: false },
  { code: 'purchase_orders.approve_tier3', module: 'procurement', action: 'approve_po_tier3', description: 'Approve POs exceeding Tier 2 threshold or budget overruns (MD)', superAdminDefault: false },
  { code: 'purchase_orders.dispatch', module: 'procurement', action: 'dispatch_purchase_orders', description: 'Dispatch approved PO to vendor', superAdminDefault: true },
  { code: 'grn.view', module: 'procurement', action: 'view_grn', description: 'View site deliveries and inspection notes', superAdminDefault: true },
  { code: 'grn.create', module: 'procurement', action: 'create_grn', description: 'Log delivery challans, physical counts, and vehicle gate entries', superAdminDefault: true },
  { code: 'grn.inspect', module: 'procurement', action: 'inspect_grn', description: 'Accept/reject items, record damage photos, certify GRN', superAdminDefault: true },
  { code: 'invoices.view', module: 'procurement', action: 'view_invoices', description: 'View vendor bills, 3-way match results, and variances', superAdminDefault: true },
  { code: 'invoices.create', module: 'procurement', action: 'create_invoices', description: 'Enter incoming vendor tax invoices and link to POs', superAdminDefault: true },
  { code: 'invoices.verify', module: 'procurement', action: 'verify_invoices', description: 'Validate invoice against PO and GRN, approve variance exceptions', superAdminDefault: false },
  { code: 'payments.view', module: 'procurement', action: 'view_payments', description: 'View vendor payment vouchers and settlement ledgers', superAdminDefault: true },
  { code: 'payments.create', module: 'procurement', action: 'create_payments', description: 'Record payment disbursements (advance, progress, retention)', superAdminDefault: true },
  { code: 'procurement.analytics', module: 'procurement', action: 'analytics', description: 'View project committed costs, cash outflow projections, and vendor metrics', superAdminDefault: true },
  { code: 'procurement.config.manage', module: 'procurement', action: 'manage_config', description: 'Configure procurement approval thresholds and tolerance limits', superAdminDefault: true },

  // Legacy Procurement Permissions (maintained for backward compatibility)
  { code: 'procurement.requests.view', module: 'procurement', action: 'view_requests', description: 'View procurement and material requests', superAdminDefault: true },
  { code: 'procurement.requests.create', module: 'procurement', action: 'create_requests', description: 'Raise procurement material requests', superAdminDefault: true },
  { code: 'procurement.vendors.manage', module: 'procurement', action: 'manage_vendors', description: 'Manage vendor directory and qualifications', superAdminDefault: true },
  { code: 'procurement.quotations.compare', module: 'procurement', action: 'compare_quotations', description: 'Compare vendor quotations and rates', superAdminDefault: true },
  { code: 'procurement.orders.create', module: 'procurement', action: 'create_orders', description: 'Draft and prepare purchase orders', superAdminDefault: true },
  { code: 'procurement.deliveries.manage', module: 'procurement', action: 'manage_deliveries', description: 'Record material receipts and delivery info', superAdminDefault: true },
  { code: 'procurement.inventory.view', module: 'procurement', action: 'view_inventory', description: 'View stock and inventory levels', superAdminDefault: true },
  { code: 'procurement.approve', module: 'procurement', action: 'approve', description: 'Approve standard procurement purchase orders', superAdminDefault: true },
  { code: 'procurement.approve_high_value', module: 'procurement', action: 'approve_high_value', description: 'Approve high-value purchase orders (Restricted)', superAdminDefault: false },

  // Finance & Accounts (Phase 6 Granular Permissions)
  { code: 'finance.dashboard.view', module: 'finance', action: 'view_dashboard', description: 'View financial dashboard and executive KPIs', superAdminDefault: true },
  { code: 'finance.config.view', module: 'finance', action: 'view_config', description: 'View organisation financial settings', superAdminDefault: true },
  { code: 'finance.config.manage', module: 'finance', action: 'manage_config', description: 'Configure FY, GST, numbering, and approval thresholds', superAdminDefault: true },
  { code: 'finance.invoices.view', module: 'finance', action: 'view_invoices', description: 'View customer invoices', superAdminDefault: true },
  { code: 'finance.invoices.create', module: 'finance', action: 'create_invoices', description: 'Create draft customer invoices and credit/debit notes', superAdminDefault: true },
  { code: 'finance.invoices.issue', module: 'finance', action: 'issue_invoices', description: 'Issue customer invoices (Restricted)', superAdminDefault: false },
  { code: 'finance.payments.view', module: 'finance', action: 'view_payments', description: 'View customer payment receipts and allocations', superAdminDefault: true },
  { code: 'finance.payments.create', module: 'finance', action: 'create_payments', description: 'Record customer payments and allocate to invoices', superAdminDefault: true },
  { code: 'finance.expenses.reimburse', module: 'finance', action: 'reimburse_expenses', description: 'Reimburse approved expense claims (Restricted)', superAdminDefault: false },
  { code: 'finance.payroll.view', module: 'finance', action: 'view_payroll', description: 'View employee salary structures and payroll runs (Restricted)', superAdminDefault: false },
  { code: 'finance.payroll.manage', module: 'finance', action: 'manage_payroll', description: 'Configure salary structures and generate payroll runs (Restricted)', superAdminDefault: false },
  { code: 'finance.payroll.approve', module: 'finance', action: 'approve_payroll', description: 'Approve monthly payroll runs (Restricted)', superAdminDefault: false },
  { code: 'finance.contractors.view', module: 'finance', action: 'view_contractors', description: 'View contractor work certificates and payments', superAdminDefault: true },
  { code: 'finance.contractors.create', module: 'finance', action: 'create_contractors', description: 'Create contractor work certificates', superAdminDefault: true },
  { code: 'finance.contractors.certify', module: 'finance', action: 'certify_contractors', description: 'Certify completed contractor work (Restricted)', superAdminDefault: false },
  { code: 'finance.contractors.approve', module: 'finance', action: 'approve_contractors', description: 'Approve contractor work certificates for payment (Restricted)', superAdminDefault: false },
  { code: 'finance.contractors.pay', module: 'finance', action: 'pay_contractors', description: 'Record contractor payments (Restricted)', superAdminDefault: false },
  { code: 'finance.reports.view', module: 'finance', action: 'view_reports', description: 'View financial reports and cash flow forecasts', superAdminDefault: true },

  // Finance & Accounts (Legacy)
  { code: 'finance.records.view', module: 'finance', action: 'view_records', description: 'View financial ledgers, bills and budgets', superAdminDefault: true },
  { code: 'finance.expenses.view', module: 'finance', action: 'view_expenses', description: 'View company expense submissions', superAdminDefault: true },
  { code: 'finance.expenses.create', module: 'finance', action: 'create_expenses', description: 'Record expense entries and claims', superAdminDefault: true },
  { code: 'finance.expenses.approve', module: 'finance', action: 'approve_expenses', description: 'Approve business expenses and reimbursements', superAdminDefault: false },
  { code: 'finance.receipts.manage', module: 'finance', action: 'manage_receipts', description: 'Record client receipts and payments', superAdminDefault: true },
  { code: 'finance.payments.manage', module: 'finance', action: 'manage_payments', description: 'Prepare vendor and sub-contractor payments', superAdminDefault: true },
  { code: 'finance.payments.approve', module: 'finance', action: 'approve_payments', description: 'Approve vendor payments and disbursements (Restricted)', superAdminDefault: false },

  // Attendance & Workforce
  { code: 'attendance.check_in', module: 'attendance', action: 'check_in', description: 'Worker check-in with GPS and selfie verification', superAdminDefault: true },
  { code: 'attendance.check_out', module: 'attendance', action: 'check_out', description: 'Worker check-out with GPS verification', superAdminDefault: true },
  { code: 'attendance.view_own', module: 'attendance', action: 'view_own', description: 'View personal attendance logs and history', superAdminDefault: true },
  { code: 'attendance.view_team', module: 'attendance', action: 'view_team', description: 'View team and site worker attendance', superAdminDefault: true },
  { code: 'attendance.manage', module: 'attendance', action: 'manage', description: 'Manage and correct workforce attendance records', superAdminDefault: true },
  { code: 'attendance.leave.apply', module: 'attendance', action: 'apply_leave', description: 'Submit personal leave requests', superAdminDefault: true },
  { code: 'attendance.leave.approve', module: 'attendance', action: 'approve_leave', description: 'Approve or reject team leave requests (Restricted)', superAdminDefault: false },
  { code: 'attendance.config.manage', module: 'attendance', action: 'manage_config', description: 'Configure attendance shifts, geofence, and retention settings', superAdminDefault: true },
  { code: 'workforce.view', module: 'workforce', action: 'view', description: 'View workforce and contractor rosters', superAdminDefault: true },
  { code: 'workforce.create', module: 'workforce', action: 'create', description: 'Onboard and register new workforce members', superAdminDefault: true },
  { code: 'workforce.update', module: 'workforce', action: 'update', description: 'Update workforce profiles and skill credentials', superAdminDefault: true },

  // Audit Logs
  { code: 'audit.view', module: 'audit', action: 'view', description: 'Review organisation audit logs', superAdminDefault: true },

  // CRM — Leads
  { code: 'crm.leads.view', module: 'crm', action: 'view', description: 'View CRM leads', superAdminDefault: true },
  { code: 'crm.leads.create', module: 'crm', action: 'create', description: 'Create CRM leads', superAdminDefault: true },
  { code: 'crm.leads.update', module: 'crm', action: 'update', description: 'Update CRM lead details', superAdminDefault: true },
  { code: 'crm.leads.assign', module: 'crm', action: 'assign', description: 'Assign and reassign CRM leads', superAdminDefault: true },
  { code: 'crm.leads.delete', module: 'crm', action: 'delete', description: 'Archive and restore CRM leads', superAdminDefault: true },
  { code: 'crm.leads.convert', module: 'crm', action: 'convert', description: 'Convert leads to customers', superAdminDefault: true },

  // CRM — Customers
  { code: 'crm.customers.view', module: 'crm', action: 'view', description: 'View CRM customers', superAdminDefault: true },
  { code: 'crm.customers.manage', module: 'crm', action: 'manage', description: 'Create and manage CRM customers', superAdminDefault: true },

  // CRM — Follow-ups & Site Visits
  { code: 'crm.followups.manage', module: 'crm', action: 'manage', description: 'Manage follow-ups', superAdminDefault: true },
  { code: 'crm.site_visits.manage', module: 'crm', action: 'manage', description: 'Manage site visits', superAdminDefault: true },

  // CRM — Reports & Pipeline Config
  { code: 'crm.reports.view', module: 'crm', action: 'view', description: 'View CRM reports and dashboard', superAdminDefault: true },
  { code: 'crm.pipeline.manage', module: 'crm', action: 'manage', description: 'Configure pipeline stages, lead sources, lost reasons', superAdminDefault: true },

  // Estimation & BOQ (Phase 2)
  { code: 'estimation.rates.view', module: 'estimation', action: 'view_rates', description: 'View material and labour rate libraries', superAdminDefault: true },
  { code: 'estimation.rates.manage', module: 'estimation', action: 'manage_rates', description: 'Create, update, and import/export material and labour rates', superAdminDefault: true },
  { code: 'estimation.estimates.view', module: 'estimation', action: 'view_estimates', description: 'View estimates and BOQs', superAdminDefault: true },
  { code: 'estimation.estimates.create', module: 'estimation', action: 'create_estimates', description: 'Create draft estimates and BOQs', superAdminDefault: true },
  { code: 'estimation.estimates.update', module: 'estimation', action: 'update_estimates', description: 'Edit BOQ items, margins, wastage, and revision estimates', superAdminDefault: true },
  { code: 'estimation.templates.manage', module: 'estimation', action: 'manage_templates', description: 'Manage reusable BOQ templates', superAdminDefault: true },

  // Quotation Management (Phase 2)
  { code: 'estimation.quotations.view', module: 'estimation', action: 'view_quotations', description: 'View quotations and revision history', superAdminDefault: true },
  { code: 'estimation.quotations.create', module: 'estimation', action: 'create_quotations', description: 'Generate quotation from an estimate', superAdminDefault: true },
  { code: 'estimation.quotations.update', module: 'estimation', action: 'update_quotations', description: 'Update terms, payment schedules, and create revisions', superAdminDefault: true },
  { code: 'estimation.quotations.dispatch', module: 'estimation', action: 'dispatch_quotations', description: 'Dispatch approved quotation to client (Requires approval)', superAdminDefault: true },
  { code: 'quotations.approve', module: 'quotations', action: 'approve', description: 'Approve client commercial quotations and discounts (Restricted)', superAdminDefault: false },
];

export interface PredefinedRoleTemplate {
  code: string;
  name: string;
  description: string;
  defaultPermissions: string[];
}

export const PREDEFINED_ROLE_TEMPLATES: PredefinedRoleTemplate[] = [
  {
    code: 'ORGANISATION_SUPER_ADMIN',
    name: 'Organisation Super Admin',
    description: 'General organisation administrator with complete IAM and operational access. Excludes commercial/financial approval authority.',
    defaultPermissions: BASELINE_PERMISSIONS.filter((p) => p.superAdminDefault).map((p) => p.code),
  },
  {
    code: 'ADMIN',
    name: 'Admin',
    description: 'General operational administrator. Manages users, workforce, and operational modules without financial or high-value purchase approval authority.',
    defaultPermissions: [
      'organisation.view',
      'users.view', 'users.create', 'users.update',
      'departments.view', 'departments.manage',
      'designations.view', 'designations.manage',
      'roles.view',
      'projects.view', 'projects.view_all', 'projects.create', 'projects.update', 'projects.assign', 'projects.membership.manage',
      'projects.milestones.manage', 'projects.tasks.create', 'projects.tasks.assign', 'projects.tasks.update',
      'projects.documents.view', 'projects.documents.upload', 'projects.documents.delete', 'projects.budget.view', 'projects.costs.view',
      'designs.view', 'designs.create', 'designs.update', 'designs.delete', 'designs.assign', 'designs.submit', 'designs.review', 'designs.manage_versions', 'designs.upload', 'designs.client_approval.view', 'designs.client_approval.record', 'designs.comments.create',
      'workforce.view', 'workforce.create', 'workforce.update',
      'attendance.view_team', 'attendance.manage',
      'crm.leads.view', 'crm.leads.create', 'crm.leads.update', 'crm.leads.assign', 'crm.leads.convert',
      'crm.customers.view', 'crm.customers.manage',
      'crm.followups.manage', 'crm.site_visits.manage', 'crm.reports.view',
      'estimation.rates.view', 'estimation.rates.manage',
      'estimation.estimates.view', 'estimation.estimates.create', 'estimation.estimates.update', 'estimation.templates.manage',
      'estimation.quotations.view', 'estimation.quotations.create', 'estimation.quotations.update',
      'procurement.requests.view', 'procurement.inventory.view',
      'audit.view',
    ],
  },
  {
    code: 'PROJECT_MANAGER',
    name: 'Project Manager',
    description: 'Manages assigned projects, milestones, designs, site DPR review, inspections, and material requests within permitted scope. Cannot approve high-value procurement or commercial quotations.',
    defaultPermissions: [
      'projects.view', 'projects.update', 'projects.assign', 'projects.membership.manage',
      'projects.milestones.manage', 'projects.tasks.create', 'projects.tasks.assign', 'projects.tasks.update',
      'projects.documents.view', 'projects.documents.upload', 'projects.budget.view', 'projects.costs.view',
      'designs.view', 'designs.create', 'designs.update', 'designs.delete', 'designs.assign', 'designs.review', 'designs.approve_internal', 'designs.manage_versions', 'designs.upload', 'designs.client_approval.view', 'designs.client_approval.record', 'designs.comments.create',
      'site.dpr.review', 'site.photos.upload', 'site.inspections.manage',
      'requisitions.view', 'requisitions.create', 'requisitions.approve',
      'purchase_orders.view', 'purchase_orders.approve_tier1',
      'grn.view', 'grn.inspect',
      'procurement.requests.create', 'procurement.requests.view',
      'estimation.rates.view', 'estimation.estimates.view', 'estimation.estimates.create', 'estimation.estimates.update',
      'estimation.templates.manage', 'estimation.quotations.view',
      'attendance.view_team',
      'crm.site_visits.manage',
    ],
  },
  {
    code: 'SITE_ENGINEER',
    name: 'Site Engineer / Supervisor',
    description: 'Field engineer responsible for site execution, daily progress reports (DPR), site attendance, photos, quality inspections, and material requests. No financial or company-wide administrative access.',
    defaultPermissions: [
      'projects.view', 'projects.tasks.update', 'projects.documents.view', 'projects.documents.upload',
      'designs.view', 'designs.comments.create',
      'site.dpr.create', 'site.photos.upload', 'site.materials.request', 'site.inspections.manage',
      'requisitions.view', 'requisitions.create',
      'grn.view', 'grn.create', 'grn.inspect',
      'estimation.rates.view', 'estimation.estimates.view',
      'attendance.view_team', 'attendance.check_in', 'attendance.check_out', 'attendance.view_own',
      'crm.site_visits.manage',
    ],
  },
  {
    code: 'ARCHITECT_INTERIOR_DESIGNER',
    name: 'Architect / Interior Designer',
    description: 'Designs blueprints, 3D renders, and revisions. Submits designs for internal and client reviews. Cannot act as final independent commercial/financial approver.',
    defaultPermissions: [
      'projects.view', 'projects.documents.view', 'projects.documents.upload',
      'designs.view', 'designs.create', 'designs.update', 'designs.submit', 'designs.manage_versions', 'designs.upload', 'designs.client_approval.view', 'designs.comments.create', 'designs.approve_client',
      'estimation.estimates.view', 'estimation.rates.view',
      'attendance.check_in', 'attendance.check_out', 'attendance.view_own',
    ],
  },
  {
    code: 'ACCOUNTS',
    name: 'Accounts',
    description: 'Manages financial records, client receipts, expense entries, vendor payment vouchers, and approved quotations. Separate approval required for payment release.',
    defaultPermissions: [
      'projects.view', 'projects.budget.view', 'projects.costs.view',
      'finance.records.view', 'finance.expenses.view', 'finance.expenses.create', 'finance.expenses.approve', 'finance.expenses.reimburse',
      'finance.receipts.manage', 'finance.payments.manage',
      'finance.dashboard.view', 'finance.config.view', 'finance.config.manage',
      'finance.invoices.view', 'finance.invoices.create', 'finance.invoices.issue',
      'finance.payments.view', 'finance.payments.create',
      'finance.payroll.view', 'finance.payroll.manage', 'finance.payroll.approve',
      'finance.contractors.view', 'finance.contractors.approve', 'finance.contractors.pay',
      'finance.reports.view',
      'vendors.view', 'vendors.manage_sensitive', 'vendors.verify',
      'invoices.view', 'invoices.create', 'invoices.verify',
      'payments.view', 'payments.create',
      'procurement.analytics',
      'purchase_orders.view', 'grn.view',
      'estimation.estimates.view', 'estimation.quotations.view', 'estimation.rates.view',
      'procurement.orders.create', 'procurement.deliveries.manage', 'procurement.inventory.view',
      'attendance.check_in', 'attendance.check_out', 'attendance.view_own',
    ],
  },
  {
    code: 'PROCUREMENT',
    name: 'Procurement',
    description: 'Manages vendors, prepares purchase orders, compares quotations, tracks inventory and deliveries. Does not receive high-value purchase authority.',
    defaultPermissions: [
      'vendors.view', 'vendors.create', 'vendors.edit',
      'requisitions.view',
      'rfq.view', 'rfq.create', 'rfq.edit', 'rfq.approve',
      'purchase_orders.view', 'purchase_orders.create', 'purchase_orders.edit', 'purchase_orders.dispatch',
      'grn.view',
      'invoices.view',
      'procurement.analytics',
      'procurement.requests.view', 'procurement.vendors.manage',
      'procurement.quotations.compare', 'procurement.orders.create',
      'procurement.deliveries.manage', 'procurement.inventory.view',
      'procurement.approve',
      'estimation.rates.view', 'estimation.rates.manage',
      'projects.view',
      'attendance.check_in', 'attendance.check_out', 'attendance.view_own',
    ],
  },
  {
    code: 'HR_OFFICE_ADMIN',
    name: 'HR / Office Admin',
    description: 'Manages employee records, departments, designations, workforce onboarding, and attendance records. No commercial or financial approval access.',
    defaultPermissions: [
      'users.view', 'users.create', 'users.update',
      'departments.view', 'departments.manage',
      'designations.view', 'designations.manage',
      'workforce.view', 'workforce.create', 'workforce.update',
      'attendance.view_team', 'attendance.manage', 'attendance.view_own',
      'attendance.check_in', 'attendance.check_out',
    ],
  },
  {
    code: 'WORKER_CONTRACTOR',
    name: 'Worker / Contractor',
    description: 'Field workforce member. Access restricted strictly to personal attendance check-in, check-out, and attendance history.',
    defaultPermissions: [
      'attendance.check_in',
      'attendance.check_out',
      'attendance.view_own',
      'attendance.leave.apply',
    ],
  },
];

/**
 * Ensures all baseline permissions exist in the global permissions table.
 * Uses a single query to find missing ones, then batch-inserts only what's new.
 */
let baselinePermissionsEnsured = false;

export async function ensureBaselinePermissions(): Promise<void> {
  if (baselinePermissionsEnsured) return;

  const existingCodes = new Set(
    (await prisma.permission.findMany({ select: { code: true } })).map((p) => p.code),
  );

  const toCreate = BASELINE_PERMISSIONS.filter((p) => !existingCodes.has(p.code));

  if (toCreate.length > 0) {
    await prisma.permission.createMany({
      data: toCreate.map((p) => ({
        code: p.code,
        module: p.module,
        action: p.action,
        description: p.description,
      })),
      skipDuplicates: true,
    });
  }

  baselinePermissionsEnsured = true;
}

/**
 * Seeds or synchronizes the 9 predefined role templates for an organisation.
 * If a role already exists, it is NOT overwritten (custom permissions are preserved).
 * Missing roles are created with their default template permissions.
 * Uses batch operations to minimise round-trips.
 */
export async function seedOrganisationRoleTemplates(organisationId: string): Promise<void> {
  await ensureBaselinePermissions();

  const allPerms = await prisma.permission.findMany({ select: { id: true, code: true } });
  const permMap = new Map(allPerms.map((p) => [p.code, p.id]));

  // Fetch all existing roles in one query
  const existingRoles = await prisma.role.findMany({
    where: { organisationId },
    select: { code: true },
  });
  const existingCodes = new Set(existingRoles.map((r) => r.code));

  const missingTemplates = PREDEFINED_ROLE_TEMPLATES.filter(
    (t) => !existingCodes.has(t.code),
  );

  if (missingTemplates.length === 0) return;

  // Batch-create all missing roles in a transaction, then batch-create their permissions
  await prisma.$transaction(async (tx) => {
    for (const template of missingTemplates) {
      const role = await tx.role.create({
        data: {
          organisationId,
          name: template.name,
          code: template.code,
          description: template.description,
          isSystemRole: true,
          status: 'ACTIVE',
        },
      });

      const permIdsToAssign = template.defaultPermissions
        .map((code) => permMap.get(code))
        .filter((id): id is string => Boolean(id));

      if (permIdsToAssign.length > 0) {
        await tx.rolePermission.createMany({
          data: permIdsToAssign.map((permId) => ({
            organisationId,
            roleId: role.id,
            permissionId: permId,
            scopeType: 'ORGANISATION',
            effect: 'ALLOW',
          })),
          skipDuplicates: true,
        });
      }
    }
  });
}

/**
 * Restores a predefined role's permissions to its original factory template defaults.
 */
export async function resetRoleToTemplateDefaults(
  organisationId: string,
  roleId: string,
): Promise<{ role: any; restoredPermissions: string[] }> {
  await ensureBaselinePermissions();

  const role = await prisma.role.findFirst({
    where: { id: roleId, organisationId },
  });

  if (!role) {
    throw new Error('ROLE_NOT_FOUND');
  }

  const template = PREDEFINED_ROLE_TEMPLATES.find((t) => t.code === role.code);
  if (!template) {
    throw new Error('ROLE_NOT_A_PREDEFINED_TEMPLATE');
  }

  const allPerms = await prisma.permission.findMany({
    where: { code: { in: template.defaultPermissions } },
  });

  await prisma.$transaction(async (tx) => {
    // Delete existing mappings
    await tx.rolePermission.deleteMany({
      where: { roleId: role.id, organisationId },
    });

    // Re-create default mappings in a single batch
    await tx.rolePermission.createMany({
      data: allPerms.map((perm) => ({
        organisationId,
        roleId: role.id,
        permissionId: perm.id,
        scopeType: 'ORGANISATION',
        effect: 'ALLOW',
      })),
      skipDuplicates: true,
    });
  });

  return { role, restoredPermissions: template.defaultPermissions };
}

/**
 * Backward compatibility helper for bootstrap flow.
 * Provisions all 9 predefined role templates and returns the ORGANISATION_SUPER_ADMIN role.
 */
export async function provisionOrganisationSuperAdminRole(organisationId: string) {
  await seedOrganisationRoleTemplates(organisationId);

  const superAdminRole = await prisma.role.findUniqueOrThrow({
    where: {
      organisationId_code: {
        organisationId,
        code: 'ORGANISATION_SUPER_ADMIN',
      },
    },
  });

  return superAdminRole;
}

/**
 * Ensures all existing ORGANISATION_SUPER_ADMIN roles have all permissions
 * marked with `superAdminDefault: true` in BASELINE_PERMISSIONS.
 * Safe to run on startup: only adds missing permissions (skipDuplicates: true)
 * and never modifies other roles or removes existing permissions.
 */
export async function syncSuperAdminPermissions(): Promise<void> {
  await ensureBaselinePermissions();

  const superAdminPermCodes = BASELINE_PERMISSIONS.filter((p) => p.superAdminDefault).map(
    (p) => p.code,
  );
  if (superAdminPermCodes.length === 0) return;

  const perms = await prisma.permission.findMany({
    where: { code: { in: superAdminPermCodes } },
    select: { id: true },
  });
  if (perms.length === 0) return;

  const superAdminRoles = await prisma.role.findMany({
    where: { code: 'ORGANISATION_SUPER_ADMIN' },
    select: { id: true, organisationId: true },
  });

  for (const role of superAdminRoles) {
    await prisma.rolePermission.createMany({
      data: perms.map((perm) => ({
        organisationId: role.organisationId,
        roleId: role.id,
        permissionId: perm.id,
        scopeType: 'ORGANISATION',
        effect: 'ALLOW',
      })),
      skipDuplicates: true,
    });
  }
}
