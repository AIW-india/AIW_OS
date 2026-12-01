import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  FileCheck2,
  Building2,
  ArrowRight,
  ShieldAlert,
  Coins,
  Receipt,
  Truck,
  Plus
} from 'lucide-react';
import { type ProcurementDashboardMetrics } from './procurement.types';

export const ProcurementDashboardPage: React.FC = () => {
  const [metrics, setMetrics] = useState<ProcurementDashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchMetrics();
  }, []);

  const fetchMetrics = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/procurement/dashboard/metrics', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load procurement dashboard metrics');
      const data = await res.json();
      setMetrics(data.data);
    } catch (err: any) {
      setError(err?.message || 'Error loading dashboard');
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Procurement & Vendor Hub</h1>
          <p className="text-sm text-gray-500">
            Real-time commercial commitments, 3-way matching status, and site deliveries.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/procurement/vendors/new"
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50"
          >
            <Building2 className="h-4 w-4" />
            New Vendor
          </Link>
          <Link
            to="/procurement/requisitions/new"
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50"
          >
            <Package className="h-4 w-4" />
            Raise PR
          </Link>
          <Link
            to="/procurement/purchase-orders/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Draft PO
          </Link>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {/* Committed Cost */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              Committed Cost
            </span>
            <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
              <Coins className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-gray-900">
              {formatCurrency(metrics?.committedCost || 0)}
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Across {metrics?.totalPoCount || 0} active purchase order(s)
            </p>
          </div>
        </div>

        {/* Received Cost */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              Received Cost
            </span>
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
              <Truck className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-gray-900">
              {formatCurrency(metrics?.receivedCost || 0)}
            </div>
            <p className="mt-1 text-xs text-gray-500">Valuation of accepted goods at site</p>
          </div>
        </div>

        {/* Invoiced Cost */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              Invoiced Cost
            </span>
            <div className="rounded-lg bg-amber-50 p-2 text-amber-600">
              <Receipt className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-gray-900">
              {formatCurrency(metrics?.invoicedCost || 0)}
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Paid: {formatCurrency(metrics?.paidCost || 0)}
            </p>
          </div>
        </div>

        {/* Retention Held */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              Retention Held
            </span>
            <div className="rounded-lg bg-purple-50 p-2 text-purple-600">
              <FileCheck2 className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-gray-900">
              {formatCurrency(metrics?.totalRetentionHeld || 0)}
            </div>
            <p className="mt-1 text-xs text-gray-500">Withheld until defect liability sign-off</p>
          </div>
        </div>
      </div>

      {/* Navigation Quick Shortcuts */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <Link
          to="/procurement/vendors"
          className="group flex flex-col justify-between rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow-md"
        >
          <div>
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
                <Building2 className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-900 group-hover:text-indigo-600">
                  Vendor Directory
                </h3>
                <p className="text-xs text-gray-500">
                  {metrics?.activeVendorCount || 0} Verified Active Vendors
                </p>
              </div>
            </div>
            <p className="mt-3 text-sm text-gray-600">
              Manage GST verification, bank account KYC, performance reviews, and contracted rates.
            </p>
          </div>
          <div className="mt-4 flex items-center gap-1 text-xs font-semibold text-indigo-600">
            <span>View All Vendors</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </Link>

        <Link
          to="/procurement/requisitions"
          className="group flex flex-col justify-between rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow-md"
        >
          <div>
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-orange-50 p-2.5 text-orange-600">
                <Package className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-900 group-hover:text-indigo-600">
                  Site Requisitions (PR)
                </h3>
                <p className="text-xs text-gray-500">
                  {metrics?.pendingPrCount || 0} Pending Approval
                </p>
              </div>
            </div>
            <p className="mt-3 text-sm text-gray-600">
              Site engineer material demands, BOQ consumption checks, and overrun approvals.
            </p>
          </div>
          <div className="mt-4 flex items-center gap-1 text-xs font-semibold text-indigo-600">
            <span>Review Requisitions</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </Link>

        <Link
          to="/procurement/purchase-orders"
          className="group flex flex-col justify-between rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow-md"
        >
          <div>
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-indigo-50 p-2.5 text-indigo-600">
                <FileCheck2 className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-900 group-hover:text-indigo-600">
                  Purchase Orders (PO)
                </h3>
                <p className="text-xs text-gray-500">Tiered Approvals & Dispatch</p>
              </div>
            </div>
            <p className="mt-3 text-sm text-gray-600">
              Multi-tier approval chains, Phase 4 drawing linkage for fabrication, and dispatch.
            </p>
          </div>
          <div className="mt-4 flex items-center gap-1 text-xs font-semibold text-indigo-600">
            <span>Manage Orders</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </Link>
      </div>
    </div>
  );
};
