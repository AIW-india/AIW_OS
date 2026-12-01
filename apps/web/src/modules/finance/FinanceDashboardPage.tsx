import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  IndianRupee,
  Receipt,
  CreditCard,
  TrendingUp,
  Users,
  Hammer,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';

export const FinanceDashboardPage: React.FC = () => {
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchMetrics();
  }, []);

  const fetchMetrics = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/finance/dashboard/metrics', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load finance dashboard metrics');
      setMetrics((await res.json()).data);
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setLoading(false);
    }
  };

  const fmt = (v: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(v || 0);

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            Finance & Accounts Hub
          </h1>
          <p className="text-sm text-gray-500">
            Customer receivables, project expenses, payroll, contractor billing, and cash flow.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/finance/invoices"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
          >
            <Receipt className="h-4 w-4" />
            Customer Invoices
          </Link>
          <Link
            to="/finance/cash-flow"
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50"
          >
            <TrendingUp className="h-4 w-4" />
            Cash Flow Forecast
          </Link>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-gray-500">Customer Invoiced</span>
            <Receipt className="h-5 w-5 text-indigo-600" />
          </div>
          <div className="mt-3 text-2xl font-bold text-gray-900">
            {fmt(metrics?.totalCustomerInvoiced)}
          </div>
          <p className="mt-1 text-xs text-gray-500">
            Collected: {fmt(metrics?.totalCustomerCollected)}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-gray-500">
              Outstanding Receivables
            </span>
            <IndianRupee className="h-5 w-5 text-amber-600" />
          </div>
          <div className="mt-3 text-2xl font-bold text-gray-900">
            {fmt(metrics?.outstandingReceivables)}
          </div>
          <p className="mt-1 text-xs text-red-600">
            {metrics?.overdueInvoicesCount || 0} overdue invoice(s)
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-gray-500">
              Procurement & Expenses
            </span>
            <CreditCard className="h-5 w-5 text-emerald-600" />
          </div>
          <div className="mt-3 text-2xl font-bold text-gray-900">
            {fmt((metrics?.procurementExpenditure || 0) + (metrics?.projectExpensesTotal || 0))}
          </div>
          <p className="mt-1 text-xs text-gray-500">
            Procurement: {fmt(metrics?.procurementExpenditure)}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-gray-500">
              Payroll & Contractors
            </span>
            <Users className="h-5 w-5 text-purple-600" />
          </div>
          <div className="mt-3 text-2xl font-bold text-gray-900">
            {fmt((metrics?.payrollObligations || 0) + (metrics?.contractorObligations || 0))}
          </div>
          <p className="mt-1 text-xs text-gray-500">
            Contractors: {fmt(metrics?.contractorObligations)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <Link
          to="/finance/customer-payments"
          className="group rounded-xl border border-gray-200 bg-white p-5 shadow-sm hover:border-indigo-300"
        >
          <h3 className="font-semibold text-gray-900 group-hover:text-indigo-600">
            Accounts Receivable
          </h3>
          <p className="mt-1 text-sm text-gray-600">
            Record customer receipts, allocate across invoices, and track unallocated advances.
          </p>
          <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-indigo-600">
            <span>Manage Receipts</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </Link>

        <Link
          to="/finance/expenses"
          className="group rounded-xl border border-gray-200 bg-white p-5 shadow-sm hover:border-indigo-300"
        >
          <h3 className="font-semibold text-gray-900 group-hover:text-indigo-600">
            Expense Claims
          </h3>
          <p className="mt-1 text-sm text-gray-600">
            Site, travel, and office expense submissions with approval & reimbursement tracking.
          </p>
          <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-indigo-600">
            <span>Review Expenses</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </Link>

        <Link
          to="/finance/contractors"
          className="group rounded-xl border border-gray-200 bg-white p-5 shadow-sm hover:border-indigo-300"
        >
          <div className="flex items-center gap-2">
            <Hammer className="h-4 w-4 text-indigo-600" />
            <h3 className="font-semibold text-gray-900 group-hover:text-indigo-600">
              Contractor Payments
            </h3>
          </div>
          <p className="mt-1 text-sm text-gray-600">
            Work-certified contractor billing with retention and advance recovery.
          </p>
          <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-indigo-600">
            <span>Manage Certificates</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </Link>
      </div>
    </div>
  );
};
