import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { type GoodsReceiptNote } from './procurement.types';

export const GrnDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [grn, setGrn] = useState<GoodsReceiptNote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchGrn();
  }, [id]);

  const fetchGrn = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/procurement/grns/${id}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load GRN details');
      setGrn((await res.json()).data);
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  if (!grn) {
    return (
      <div className="p-8 text-center text-gray-500">
        <p>GRN not found.</p>
        <Link to="/procurement/grns" className="mt-4 text-indigo-600 underline">
          Back to Goods Receipts
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/procurement/grns"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Goods Receipts
        </Link>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold font-mono text-gray-900">{grn.grnNumber}</h1>
              <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                {grn.status}
              </span>
            </div>
            <p className="mt-1 text-sm text-gray-600">
              PO: <span className="font-mono font-semibold">{grn.purchaseOrder?.poNumber}</span> •
              Vendor: <span className="font-semibold">{grn.vendor?.name}</span> • Challan:{' '}
              <span className="font-mono">{grn.deliveryChallanNo}</span>
            </p>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 px-6 py-4">
          <h2 className="text-base font-semibold text-gray-900">Inspected Items</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
              <tr>
                <th className="px-6 py-3">Material</th>
                <th className="px-6 py-3">Challan Qty</th>
                <th className="px-6 py-3">Received Qty</th>
                <th className="px-6 py-3">Accepted Qty</th>
                <th className="px-6 py-3">Rejected Qty</th>
                <th className="px-6 py-3">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {grn.items?.map((item: any) => (
                <tr key={item.id}>
                  <td className="px-6 py-4 font-medium text-gray-900">
                    {item.poItem?.material?.name} ({item.poItem?.material?.unit})
                  </td>
                  <td className="px-6 py-4 text-gray-700">{Number(item.challanQty)}</td>
                  <td className="px-6 py-4 text-gray-700">{Number(item.receivedQty)}</td>
                  <td className="px-6 py-4 font-bold text-emerald-700">
                    {Number(item.acceptedQty)}
                  </td>
                  <td className="px-6 py-4 text-red-600 font-semibold">
                    {Number(item.rejectedQty)}
                  </td>
                  <td className="px-6 py-4 text-gray-500">{item.rejectionReason || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
