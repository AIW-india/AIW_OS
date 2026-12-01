import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Send,
  CheckCircle,
  ArrowLeft,
  Palette,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import { type PurchaseOrder } from './procurement.types';

export const PurchaseOrderDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [po, setPo] = useState<PurchaseOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchPoDetails();
  }, [id]);

  const fetchPoDetails = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/procurement/purchase-orders/${id}`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to load purchase order details');
      const json = await res.json();
      setPo(json.data);
    } catch (err: any) {
      setError(err?.message || 'Error loading purchase order');
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (endpoint: string, payload = {}) => {
    setActionLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/procurement/purchase-orders/${id}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || `Failed to execute ${endpoint}`);
      await fetchPoDetails();
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setActionLoading(false);
    }
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(val || 0);
  };

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  if (!po) {
    return (
      <div className="p-8 text-center text-gray-500">
        <p>Purchase Order not found.</p>
        <Link to="/procurement/purchase-orders" className="mt-4 text-indigo-600 underline">
          Back to Purchase Orders
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Back button */}
      <div>
        <Link
          to="/procurement/purchase-orders"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Purchase Orders
        </Link>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Header Card */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold font-mono text-gray-900">{po.poNumber}</h1>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  po.status === 'COMPLETED'
                    ? 'bg-emerald-50 text-emerald-700'
                    : po.status === 'DISPATCHED'
                      ? 'bg-blue-50 text-blue-700'
                      : po.status === 'APPROVED'
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'bg-amber-50 text-amber-700'
                }`}
              >
                {po.status}
              </span>
            </div>
            <p className="mt-1 text-sm text-gray-500">
              Project: <span className="font-semibold text-gray-800">{po.project?.name}</span> ({po.project?.projectNumber})
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {po.status === 'DRAFT' && (
              <button
                onClick={() => handleAction('submit-approval')}
                disabled={actionLoading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Submit for Approval
              </button>
            )}

            {po.status === 'PENDING_APPROVAL' && (
              <button
                onClick={() => handleAction('approve', { comments: 'Approved' })}
                disabled={actionLoading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle className="h-4 w-4" />
                Sign Off Approval
              </button>
            )}

            {po.status === 'APPROVED' && (
              <button
                onClick={() => handleAction('dispatch')}
                disabled={actionLoading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Dispatch to Vendor
              </button>
            )}
          </div>
        </div>

        {/* Phase 4 Drawing Linkage Banner (if custom fabrication) */}
        {(po as any).designVersion && (
          <div className="mt-5 flex items-center justify-between rounded-lg border border-purple-200 bg-purple-50 p-4 text-purple-900">
            <div className="flex items-center gap-3">
              <Palette className="h-5 w-5 text-purple-600" />
              <div>
                <div className="text-sm font-semibold">Custom Fabrication Technical Drawing Linked</div>
                <div className="text-xs text-purple-700">
                  Version {(po as any).designVersion.versionNumber}: {(po as any).designVersion.title} (Approved for Execution)
                </div>
              </div>
            </div>
            <Link
              to={`/designs/${(po as any).designVersion.designPackageId}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-purple-700 hover:text-purple-900 underline"
            >
              <span>View Drawing Package</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </div>

      {/* PO Line Items */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 px-6 py-4">
          <h2 className="text-base font-semibold text-gray-900">Ordered Materials & Rates</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-6 py-3">Material</th>
                <th className="px-6 py-3">Ordered Qty</th>
                <th className="px-6 py-3">Unit Rate</th>
                <th className="px-6 py-3">Tax Rate</th>
                <th className="px-6 py-3">Received Qty</th>
                <th className="px-6 py-3 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {po.items?.map((item: any) => (
                <tr key={item.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4">
                    <div className="font-medium text-gray-900">{item.material?.name}</div>
                    <div className="text-xs font-mono text-gray-400">{item.material?.sku}</div>
                  </td>
                  <td className="px-6 py-4 text-gray-700">
                    {Number(item.quantity)} {item.material?.unit}
                  </td>
                  <td className="px-6 py-4 text-gray-700">
                    {formatCurrency(Number(item.unitRate))}
                  </td>
                  <td className="px-6 py-4 text-gray-500">{Number(item.taxRate)}%</td>
                  <td className="px-6 py-4">
                    <span
                      className={`font-semibold ${
                        Number(item.receivedQty) >= Number(item.quantity)
                          ? 'text-emerald-600'
                          : 'text-amber-600'
                      }`}
                    >
                      {Number(item.receivedQty)} / {Number(item.quantity)}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right font-medium text-gray-900">
                    {formatCurrency(Number(item.lineTotal))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Financial Summary Footer */}
        <div className="border-t border-gray-200 bg-gray-50 p-6">
          <div className="flex flex-col items-end gap-1.5 text-sm">
            <div className="flex justify-between w-64 text-gray-600">
              <span>Subtotal:</span>
              <span className="font-medium text-gray-900">{formatCurrency(Number(po.subtotalAmount))}</span>
            </div>
            <div className="flex justify-between w-64 text-gray-600">
              <span>Total Tax:</span>
              <span className="font-medium text-gray-900">{formatCurrency(Number(po.taxAmount))}</span>
            </div>
            {Number(po.freightAmount || 0) > 0 && (
              <div className="flex justify-between w-64 text-gray-600">
                <span>Freight Charges:</span>
                <span className="font-medium text-gray-900">{formatCurrency(Number(po.freightAmount))}</span>
              </div>
            )}
            <div className="mt-2 flex justify-between w-64 border-t border-gray-300 pt-2 text-base font-bold text-gray-900">
              <span>Grand Total:</span>
              <span className="text-indigo-600">{formatCurrency(Number(po.totalAmount))}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
