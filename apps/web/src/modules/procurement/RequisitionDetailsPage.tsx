import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Send, CheckCircle, XCircle, ShieldAlert } from 'lucide-react';
import { type PurchaseRequisition } from './procurement.types';

export const RequisitionDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [pr, setPr] = useState<PurchaseRequisition | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchPr();
  }, [id]);

  const fetchPr = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/procurement/requisitions/${id}`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to load requisition details');
      const json = await res.json();
      setPr(json.data);
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (endpoint: string, payload = {}) => {
    setActionLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/procurement/requisitions/${id}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || `Failed to ${endpoint}`);
      await fetchPr();
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  if (!pr) {
    return (
      <div className="p-8 text-center text-gray-500">
        <p>Requisition not found.</p>
        <Link to="/procurement/requisitions" className="mt-4 text-indigo-600 underline">
          Back to Requisitions
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/procurement/requisitions"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Requisitions
        </Link>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold font-mono text-gray-900">{pr.requisitionNumber}</h1>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  pr.status === 'APPROVED'
                    ? 'bg-emerald-50 text-emerald-700'
                    : pr.status === 'SUBMITTED'
                      ? 'bg-amber-50 text-amber-700'
                      : pr.status === 'REJECTED'
                        ? 'bg-red-50 text-red-700'
                        : 'bg-gray-100 text-gray-700'
                }`}
              >
                {pr.status}
              </span>
            </div>
            <p className="mt-1 text-base font-medium text-gray-800">{pr.title}</p>
            <p className="text-sm text-gray-500">
              Project: {pr.project?.name} ({pr.project?.projectNumber}) • Required By:{' '}
              {new Date(pr.requiredByDate).toLocaleDateString()}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {pr.status === 'DRAFT' && (
              <button
                onClick={() => handleAction('submit')}
                disabled={actionLoading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Submit for Approval
              </button>
            )}

            {pr.status === 'SUBMITTED' && (
              <>
                <button
                  onClick={() => handleAction('approve', { comments: 'Approved' })}
                  disabled={actionLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle className="h-4 w-4" />
                  Approve
                </button>
                <button
                  onClick={() => handleAction('reject', { comments: 'Rejected by reviewer' })}
                  disabled={actionLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-red-700 disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" />
                  Reject
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Line Items */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 px-6 py-4">
          <h2 className="text-base font-semibold text-gray-900">Requested Materials</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-6 py-3">Material</th>
                <th className="px-6 py-3">Requested Qty</th>
                <th className="px-6 py-3">Approved Qty</th>
                <th className="px-6 py-3">Specifications</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {pr.items?.map((item: any) => (
                <tr key={item.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4">
                    <div className="font-medium text-gray-900">{item.material?.name}</div>
                    <div className="text-xs font-mono text-gray-400">{item.material?.sku}</div>
                  </td>
                  <td className="px-6 py-4 text-gray-700">
                    {Number(item.requestedQty)} {item.material?.unit}
                  </td>
                  <td className="px-6 py-4 text-gray-700">
                    {item.approvedQty !== null ? `${Number(item.approvedQty)} ${item.material?.unit}` : '—'}
                  </td>
                  <td className="px-6 py-4 text-gray-500">{item.specifications || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
