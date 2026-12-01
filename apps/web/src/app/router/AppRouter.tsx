import { BrowserRouter, Routes, Route, Link, Navigate } from 'react-router-dom';
import { AppShell } from '@/app/layouts/AppShell';
import { OverviewPage } from '@/modules/overview/OverviewPage';
import { SystemHealthPage } from '@/modules/health/SystemHealthPage';
import { LoginPage } from '@/modules/auth/LoginPage';
import { OrganisationPage } from '@/modules/organisation/OrganisationPage';
import { UsersPage } from '@/modules/users/UsersPage';
import { DepartmentsPage } from '@/modules/departments/DepartmentsPage';
import { DesignationsPage } from '@/modules/designations/DesignationsPage';
import { RolesPage } from '@/modules/roles/RolesPage';
import { AuditLogsPage } from '@/modules/audit/AuditLogsPage';
import { CrmOverviewPage } from '@/modules/crm/CrmOverviewPage';
import { LeadsListPage } from '@/modules/crm/LeadsListPage';
import { CreateLeadPage } from '@/modules/crm/CreateLeadPage';
import { LeadDetailsPage } from '@/modules/crm/LeadDetailsPage';
import { PipelineKanbanPage } from '@/modules/crm/PipelineKanbanPage';
import { CustomersListPage } from '@/modules/crm/CustomersListPage';
import { CustomerDetailsPage } from '@/modules/crm/CustomerDetailsPage';
import { FollowUpsPage } from '@/modules/crm/FollowUpsPage';
import { SiteVisitsPage } from '@/modules/crm/SiteVisitsPage';
import { LostLeadsPage } from '@/modules/crm/LostLeadsPage';
import { EstimationDashboardPage } from '@/modules/estimation/EstimationDashboardPage';
import { EstimatesListPage } from '@/modules/estimation/EstimatesListPage';
import { CreateEstimatePage } from '@/modules/estimation/CreateEstimatePage';
import { EstimateDetailsPage } from '@/modules/estimation/EstimateDetailsPage';
import { MaterialLibraryPage } from '@/modules/estimation/MaterialLibraryPage';
import { LabourRateLibraryPage } from '@/modules/estimation/LabourRateLibraryPage';
import { BoqTemplatesPage } from '@/modules/estimation/BoqTemplatesPage';
import { QuotationsListPage } from '@/modules/estimation/QuotationsListPage';
import { QuotationDetailsPage } from '@/modules/estimation/QuotationDetailsPage';
import { ProjectsDashboardPage } from '@/modules/projects/ProjectsDashboardPage';
import { ProjectsListPage } from '@/modules/projects/ProjectsListPage';
import { CreateProjectPage } from '@/modules/projects/CreateProjectPage';
import { ProjectDetailsPage } from '@/modules/projects/ProjectDetailsPage';
import { MilestoneTemplatesPage } from '@/modules/projects/MilestoneTemplatesPage';
import { DesignsDashboardPage } from '@/modules/designs/DesignsDashboardPage';
import { DesignsListPage } from '@/modules/designs/DesignsListPage';
import { CreateDesignPackagePage } from '@/modules/designs/CreateDesignPackagePage';
import { DesignDetailsPage } from '@/modules/designs/DesignDetailsPage';
import { ReviewQueuePage } from '@/modules/designs/ReviewQueuePage';
import { ProcurementDashboardPage } from '@/modules/procurement/ProcurementDashboardPage';
import { VendorsListPage } from '@/modules/procurement/VendorsListPage';
import { CreateVendorPage } from '@/modules/procurement/CreateVendorPage';
import { VendorDetailsPage } from '@/modules/procurement/VendorDetailsPage';
import { RequisitionsListPage } from '@/modules/procurement/RequisitionsListPage';
import { CreateRequisitionPage } from '@/modules/procurement/CreateRequisitionPage';
import { RequisitionDetailsPage } from '@/modules/procurement/RequisitionDetailsPage';
import { PurchaseOrdersListPage } from '@/modules/procurement/PurchaseOrdersListPage';
import { PurchaseOrderDetailsPage } from '@/modules/procurement/PurchaseOrderDetailsPage';
import { CreatePurchaseOrderPage } from '@/modules/procurement/CreatePurchaseOrderPage';
import { RfqsListPage } from '@/modules/procurement/RfqsListPage';
import { CreateRfqPage } from '@/modules/procurement/CreateRfqPage';
import { RfqDetailsPage } from '@/modules/procurement/RfqDetailsPage';
import { GrnsListPage } from '@/modules/procurement/GrnsListPage';
import { CreateGrnPage } from '@/modules/procurement/CreateGrnPage';
import { GrnDetailsPage } from '@/modules/procurement/GrnDetailsPage';
import { InvoicesListPage } from '@/modules/procurement/InvoicesListPage';
import { CreateInvoicePage } from '@/modules/procurement/CreateInvoicePage';
import { InvoiceDetailsPage } from '@/modules/procurement/InvoiceDetailsPage';
import { PaymentsListPage } from '@/modules/procurement/PaymentsListPage';
import { CreatePaymentPage } from '@/modules/procurement/CreatePaymentPage';
import { FinanceDashboardPage } from '@/modules/finance/FinanceDashboardPage';
import { CustomerInvoicesPage } from '@/modules/finance/CustomerInvoicesPage';
import { CustomerPaymentsPage } from '@/modules/finance/CustomerPaymentsPage';
import { ExpensesPage } from '@/modules/finance/ExpensesPage';
import { PayrollPage } from '@/modules/finance/PayrollPage';
import { ContractorsPage } from '@/modules/finance/ContractorsPage';
import { CashFlowPage } from '@/modules/finance/CashFlowPage';
import { FinanceSettingsPage } from '@/modules/finance/FinanceSettingsPage';
import { MyAttendancePage } from '@/modules/workforce/MyAttendancePage';
import { TeamAttendancePage } from '@/modules/workforce/TeamAttendancePage';
import { LeavesPage } from '@/modules/workforce/LeavesPage';
import { WorkforceDirectoryPage } from '@/modules/workforce/WorkforceDirectoryPage';
import { useAuth } from '@/lib/auth/AuthContext';
import { LoadingSpinner } from '@/components/feedback/LoadingSpinner';
import { AccessDeniedPage } from '@/components/feedback/AccessDeniedPage';

interface ProtectedRouteProps {
  children: JSX.Element;
  permission?: string;
  anyPermissions?: string[];
  moduleName?: string;
}

export function ProtectedRoute({
  children,
  permission,
  anyPermissions,
  moduleName,
}: ProtectedRouteProps) {
  const { user, loading, hasPermission } = useAuth();

  if (loading) return <LoadingSpinner label="Verifying session and permissions..." />;
  if (!user) return <Navigate to="/login" replace />;

  if (user.status !== 'ACTIVE') {
    return <AccessDeniedPage moduleName="Active Account" requiredPermission="Account is deactivated" />;
  }

  if (permission && !hasPermission(permission)) {
    return <AccessDeniedPage requiredPermission={permission} moduleName={moduleName} />;
  }

  if (anyPermissions && anyPermissions.length > 0) {
    const hasAny = anyPermissions.some((p) => hasPermission(p));
    if (!hasAny) {
      return (
        <AccessDeniedPage
          requiredPermission={anyPermissions.join(' or ')}
          moduleName={moduleName}
        />
      );
    }
  }

  return children;
}

function NotFoundPage() {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <h1 className="text-3xl font-bold text-slate-900">404</h1>
      <p className="mt-2 text-sm text-slate-500">The requested page could not be found.</p>
      <Link
        to="/"
        className="mt-4 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
      >
        Return to Overview
      </Link>
    </div>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<AppShell />}>
          <Route path="/health" element={<SystemHealthPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <OverviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/users"
            element={
              <ProtectedRoute permission="users.view" moduleName="Users">
                <UsersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/departments"
            element={
              <ProtectedRoute permission="departments.view" moduleName="Departments">
                <DepartmentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/designations"
            element={
              <ProtectedRoute permission="designations.view" moduleName="Designations">
                <DesignationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/roles"
            element={
              <ProtectedRoute permission="roles.view" moduleName="Roles & Permissions">
                <RolesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/organisation"
            element={
              <ProtectedRoute permission="organisation.view" moduleName="Organisation">
                <OrganisationPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/audit-logs"
            element={
              <ProtectedRoute permission="audit.view" moduleName="Audit Logs">
                <AuditLogsPage />
              </ProtectedRoute>
            }
          />

          {/* CRM Module Routes */}
          <Route
            path="/crm"
            element={
              <ProtectedRoute
                anyPermissions={['crm.leads.view', 'crm.reports.view']}
                moduleName="CRM Overview"
              >
                <CrmOverviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/leads"
            element={
              <ProtectedRoute permission="crm.leads.view" moduleName="Leads">
                <LeadsListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/leads/create"
            element={
              <ProtectedRoute permission="crm.leads.create" moduleName="Create Lead">
                <CreateLeadPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/leads/:id"
            element={
              <ProtectedRoute permission="crm.leads.view" moduleName="Lead Details">
                <LeadDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/pipeline"
            element={
              <ProtectedRoute permission="crm.leads.view" moduleName="Pipeline Kanban">
                <PipelineKanbanPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/customers"
            element={
              <ProtectedRoute permission="crm.customers.view" moduleName="Customers">
                <CustomersListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/customers/:id"
            element={
              <ProtectedRoute permission="crm.customers.view" moduleName="Customer Details">
                <CustomerDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/follow-ups"
            element={
              <ProtectedRoute permission="crm.followups.manage" moduleName="Follow-ups">
                <FollowUpsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/site-visits"
            element={
              <ProtectedRoute permission="crm.site_visits.manage" moduleName="Site Visits">
                <SiteVisitsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/lost-leads"
            element={
              <ProtectedRoute permission="crm.leads.view" moduleName="Lost Leads Report">
                <LostLeadsPage />
              </ProtectedRoute>
            }
          />

          {/* Estimation & BOQ Module Routes */}
          <Route
            path="/estimation"
            element={
              <ProtectedRoute
                anyPermissions={['estimation.estimates.view', 'estimation.quotations.view', 'estimation.rates.view']}
                moduleName="Estimation Hub"
              >
                <EstimationDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/estimation/estimates"
            element={
              <ProtectedRoute permission="estimation.estimates.view" moduleName="Estimates & BOQ">
                <EstimatesListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/estimation/estimates/create"
            element={
              <ProtectedRoute permission="estimation.estimates.create" moduleName="Create Estimate">
                <CreateEstimatePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/estimation/estimates/:id"
            element={
              <ProtectedRoute permission="estimation.estimates.view" moduleName="BOQ Builder & Estimate">
                <EstimateDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/estimation/materials"
            element={
              <ProtectedRoute permission="estimation.rates.view" moduleName="Material Library">
                <MaterialLibraryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/estimation/labour"
            element={
              <ProtectedRoute permission="estimation.rates.view" moduleName="Labour Rates">
                <LabourRateLibraryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/estimation/templates"
            element={
              <ProtectedRoute permission="estimation.estimates.view" moduleName="BOQ Templates">
                <BoqTemplatesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/estimation/quotations"
            element={
              <ProtectedRoute permission="estimation.quotations.view" moduleName="Quotations">
                <QuotationsListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/estimation/quotations/:id"
            element={
              <ProtectedRoute permission="estimation.quotations.view" moduleName="Quotation Details">
                <QuotationDetailsPage />
              </ProtectedRoute>
            }
          />

          {/* Phase 3 - Projects & Execution */}
          <Route
            path="/projects"
            element={
              <ProtectedRoute permission="projects.view" moduleName="Projects Dashboard">
                <ProjectsDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/projects/list"
            element={
              <ProtectedRoute permission="projects.view" moduleName="Projects & Execution">
                <ProjectsListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/projects/create"
            element={
              <ProtectedRoute permission="projects.create" moduleName="Create Project">
                <CreateProjectPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/projects/templates"
            element={
              <ProtectedRoute permission="projects.milestones.manage" moduleName="Milestone Templates">
                <MilestoneTemplatesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/projects/:id"
            element={
              <ProtectedRoute permission="projects.view" moduleName="Project Workspace">
                <ProjectDetailsPage />
              </ProtectedRoute>
            }
          />

          {/* Phase 4: Design Management Routes */}
          <Route
            path="/designs"
            element={
              <ProtectedRoute permission="designs.view" moduleName="Design Management">
                <DesignsDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/designs/list"
            element={
              <ProtectedRoute permission="designs.view" moduleName="Design Packages">
                <DesignsListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/designs/create"
            element={
              <ProtectedRoute permission="designs.create" moduleName="Create Design Package">
                <CreateDesignPackagePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/designs/review-queue"
            element={
              <ProtectedRoute permission="designs.view" moduleName="Internal Review Queue">
                <ReviewQueuePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/designs/:id"
            element={
              <ProtectedRoute permission="designs.view" moduleName="Design Package Details">
                <DesignDetailsPage />
              </ProtectedRoute>
            }
          />

          {/* Phase 5: Procurement & Vendor Management */}
          <Route
            path="/procurement"
            element={
              <ProtectedRoute
                anyPermissions={['procurement.requests.view', 'vendors.view', 'purchase_orders.view']}
                moduleName="Procurement Overview"
              >
                <ProcurementDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/vendors"
            element={
              <ProtectedRoute permission="vendors.view" moduleName="Vendor Directory">
                <VendorsListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/vendors/new"
            element={
              <ProtectedRoute permission="vendors.create" moduleName="Onboard Vendor">
                <CreateVendorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/vendors/:id"
            element={
              <ProtectedRoute permission="vendors.view" moduleName="Vendor Details">
                <VendorDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/requisitions"
            element={
              <ProtectedRoute permission="requisitions.view" moduleName="Material Requisitions">
                <RequisitionsListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/requisitions/new"
            element={
              <ProtectedRoute permission="requisitions.create" moduleName="Raise Requisition">
                <CreateRequisitionPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/requisitions/:id"
            element={
              <ProtectedRoute permission="requisitions.view" moduleName="Requisition Details">
                <RequisitionDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/purchase-orders"
            element={
              <ProtectedRoute permission="purchase_orders.view" moduleName="Purchase Orders">
                <PurchaseOrdersListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/purchase-orders/new"
            element={
              <ProtectedRoute permission="purchase_orders.create" moduleName="Create Purchase Order">
                <CreatePurchaseOrderPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/purchase-orders/:id"
            element={
              <ProtectedRoute permission="purchase_orders.view" moduleName="Purchase Order Details">
                <PurchaseOrderDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/rfqs"
            element={
              <ProtectedRoute permission="rfq.view" moduleName="RFQs & Comparative">
                <RfqsListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/rfqs/new"
            element={
              <ProtectedRoute permission="rfq.create" moduleName="Create RFQ">
                <CreateRfqPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/rfqs/:id"
            element={
              <ProtectedRoute permission="rfq.view" moduleName="RFQ Details">
                <RfqDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/grns"
            element={
              <ProtectedRoute permission="grn.view" moduleName="Goods Receipts (GRN)">
                <GrnsListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/grns/new"
            element={
              <ProtectedRoute permission="grn.create" moduleName="Record Site Delivery">
                <CreateGrnPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/grns/:id"
            element={
              <ProtectedRoute permission="grn.view" moduleName="GRN Details">
                <GrnDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/invoices"
            element={
              <ProtectedRoute permission="invoices.view" moduleName="Vendor Invoices">
                <InvoicesListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/invoices/new"
            element={
              <ProtectedRoute permission="invoices.create" moduleName="Record Vendor Invoice">
                <CreateInvoicePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/invoices/:id"
            element={
              <ProtectedRoute permission="invoices.view" moduleName="Invoice Details">
                <InvoiceDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/payments"
            element={
              <ProtectedRoute permission="payments.view" moduleName="Vendor Payments">
                <PaymentsListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/payments/new"
            element={
              <ProtectedRoute permission="payments.create" moduleName="Record Payment">
                <CreatePaymentPage />
              </ProtectedRoute>
            }
          />

          {/* Phase 6: Finance, Accounts & Project Financial Management */}
          <Route
            path="/finance"
            element={
              <ProtectedRoute permission="finance.dashboard.view" moduleName="Finance Hub">
                <FinanceDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/finance/invoices"
            element={
              <ProtectedRoute permission="finance.invoices.view" moduleName="Customer Invoices">
                <CustomerInvoicesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/finance/customer-payments"
            element={
              <ProtectedRoute permission="finance.payments.view" moduleName="Customer Payments">
                <CustomerPaymentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/finance/expenses"
            element={
              <ProtectedRoute permission="finance.expenses.view" moduleName="Expense Claims">
                <ExpensesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/finance/payroll"
            element={
              <ProtectedRoute permission="finance.payroll.view" moduleName="Employee Payroll">
                <PayrollPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/finance/contractors"
            element={
              <ProtectedRoute permission="finance.contractors.view" moduleName="Contractor Billing">
                <ContractorsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/finance/cash-flow"
            element={
              <ProtectedRoute permission="finance.reports.view" moduleName="Cash Flow Forecast">
                <CashFlowPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/finance/settings"
            element={
              <ProtectedRoute permission="finance.config.view" moduleName="Financial Settings">
                <FinanceSettingsPage />
              </ProtectedRoute>
            }
          />

          {/* Phase 7: Workforce, Site Attendance & Leave Management */}
          <Route
            path="/attendance"
            element={
              <ProtectedRoute permission="attendance.view_own" moduleName="My Attendance">
                <MyAttendancePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/attendance/team"
            element={
              <ProtectedRoute permission="attendance.view_team" moduleName="Team Attendance">
                <TeamAttendancePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/attendance/leaves"
            element={
              <ProtectedRoute permission="attendance.view_own" moduleName="Leave Requests">
                <LeavesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/workforce"
            element={
              <ProtectedRoute permission="workforce.view" moduleName="Workforce Directory">
                <WorkforceDirectoryPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
