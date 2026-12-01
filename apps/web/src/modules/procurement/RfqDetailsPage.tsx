import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ShieldAlert,
  Award,
  Save,
} from 'lucide-react';

export const RfqDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [rfq, setRfq] = useState<any>(null);
  const [comparative, setComparative] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Quote Modal / Inline State
  const [quotingVendorId, setQuotingVendorId] = useState<string | null>(null);
  const [quoteRates, setQuoteRates] = useState<Record<string, { unitRate: number; taxRate: number; freightAmount: number; leadTimeDays: number }>>({});

  // Vendor Selection State
  const [selectedVendorId, setSelectedVendorId] = useState('');
  const [justification, setJustification] = useState('');

  useEffect(() => {
    fetchData();
  }, [id]);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [rfqRes, csRes] = await Promise.all([
        fetch(`/api/v1/procurement/rfqs/${id}`, { credentials: 'include' }),
        fetch(`/api/v1/procurement/rfqs/${id}/comparative-statement`, { credentials: 'include' }),
      ]);
      if (!rfqRes.ok) throw new Error('Failed to load RFQ details');
      setRfq((await rfqRes.json()).data);
      if (csRes.ok) {
        setComparative((await csRes.json()).data);
      }
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setLoading(false);
    }
  };

  const openQuoteForm = (vendorId: string) => {
    const initial: any = {};
    rfq?.items?.forEach((it: any) => {
      initial[it.id] = { unitRate: 100, taxRate: 18, freightAmount: 0, leadTimeDays: 5 };
    });
    setQuoteRates(initial);
    setQuotingVendorId(vendorId);
  };

  const handleSaveQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quotingVendorId) return;
    setActionLoading(true);
    setError(null);
    try {
      const payload = {
        items: Object.entries(quoteRates).map(([rfqItemId, vals]) => ({
          rfqItemId,
          unitRate: Number(vals.unitRate),
          taxRate: Number(vals.taxRate),
          freightAmount: Number(vals.freightAmount),
          leadTimeDays: Number(vals.leadTimeDays),
        })),
      };
      const res = await fetch(`/api/v1/procurement/rfqs/${id}/vendors/${quotingVendorId}/quotes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to record quote');
      setQuotingVendorId(null);
      await fetchData();
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSelectVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVendorId || !justification) return;
    setActionLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/procurement/rfqs/${id}/select-vendor`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ selectedVendorId, justification }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to select vendor');
      setSelectedVendorId('');
      setJustification('');
      await fetchData();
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

  if (!rfq) {
    return (
      <div className="p-8 text-center text-gray-500">
        <p>RFQ not found.</p>
        <Link to="/procurement/rfqs" className="mt-4 text-indigo-600 underline">
          Back to RFQs
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/procurement/rfqs"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to RFQs
        </Link>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Header */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold font-mono text-gray-900">{rfq.rfqNumber}</h1>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  rfq.status === 'EVALUATED'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-blue-50 text-blue-700'
                }`}
              >
                {rfq.status}
              </span>
            </div>
            <p className="mt-1 text-base font-medium text-gray-800">{rfq.title}</p>
            <p className="text-sm text-gray-500">
              Due Date: {new Date(rfq.dueDate).toLocaleDateString()}
            </p>
          </div>
        </div>
      </div>

      {/* Invited Vendors & Quote Recording */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-gray-900 mb-4">Invited Vendors & Quotations</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {rfq.vendors?.map((rv: any) => (
            <div key={rv.id} className="rounded-lg border border-gray-200 p-4">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-gray-900">{rv.vendor?.name}</div>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    rv.status === 'SELECTED'
                      ? 'bg-emerald-100 text-emerald-800'
                      : rv.status === 'QUOTED'
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {rv.status}
                </span>
              </div>
              <div className="mt-1 text-xs font-mono text-gray-500">{rv.vendor?.vendorNumber}</div>
              {rv.totalAmount && (
                <div className="mt-2 text-sm font-bold text-gray-900">
                  Quoted Total: ₹{Number(rv.totalAmount).toLocaleString('en-IN')}
                </div>
              )}
              {rfq.status !== 'EVALUATED' && (
                <button
                  type="button"
                  onClick={() => openQuoteForm(rv.vendorId)}
                  className="mt-3 w-full rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  {rv.status === 'QUOTED' ? 'Update Quotation' : 'Record Quotation'}
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Inline Quote Entry Form */}
        {quotingVendorId && (
          <form onSubmit={handleSaveQuote} className="mt-6 rounded-xl border border-indigo-200 bg-indigo-50/40 p-5">
            <h3 className="text-sm font-bold text-indigo-900 mb-3">
              Enter Quotation Rates
            </h3>
            <div className="space-y-3">
              {rfq.items?.map((it: any) => (
                <div key={it.id} className="grid grid-cols-1 gap-3 rounded-lg bg-white p-3 border border-gray-200 sm:grid-cols-5 items-center">
                  <div className="sm:col-span-2">
                    <div className="text-sm font-medium text-gray-900">{it.material?.name}</div>
                    <div className="text-xs text-gray-500">Qty: {Number(it.quantity)} {it.material?.unit}</div>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500">Unit Rate (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={quoteRates[it.id]?.unitRate ?? 0}
                      onChange={(e) =>
                        setQuoteRates({
                          ...quoteRates,
                          [it.id]: { ...quoteRates[it.id], unitRate: Number(e.target.value) },
                        })
                      }
                      className="w-full rounded border border-gray-300 p-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500">GST %</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={quoteRates[it.id]?.taxRate ?? 18}
                      onChange={(e) =>
                        setQuoteRates({
                          ...quoteRates,
                          [it.id]: { ...quoteRates[it.id], taxRate: Number(e.target.value) },
                        })
                      }
                      className="w-full rounded border border-gray-300 p-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500">Freight (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={quoteRates[it.id]?.freightAmount ?? 0}
                      onChange={(e) =>
                        setQuoteRates({
                          ...quoteRates,
                          [it.id]: { ...quoteRates[it.id], freightAmount: Number(e.target.value) },
                        })
                      }
                      className="w-full rounded border border-gray-300 p-1.5 text-sm"
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuotingVendorId(null)}
                className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Save className="h-3.5 w-3.5" />
                Save Quote
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Comparative Statement Matrix */}
      {comparative?.comparativeMatrix && (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-200 px-6 py-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">
              Comparative Statement (L1 Landed-Cost Analysis)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
              <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
                <tr>
                  <th className="px-6 py-3">Material</th>
                  <th className="px-6 py-3">Qty</th>
                  <th className="px-6 py-3">Lowest Landed (L1)</th>
                  <th className="px-6 py-3">Vendor Quotes Breakdown</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {comparative.comparativeMatrix.map((row: any) => (
                  <tr key={row.rfqItemId}>
                    <td className="px-6 py-4 font-medium text-gray-900">
                      {row.material} ({row.unit})
                    </td>
                    <td className="px-6 py-4 text-gray-700">{row.quantity}</td>
                    <td className="px-6 py-4 font-bold text-emerald-700">
                      {row.lowestLandedRate !== null
                        ? `₹${row.lowestLandedRate.toFixed(2)}`
                        : 'Pending'}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-2">
                        {row.vendorQuotes.map((vq: any) => (
                          <div
                            key={vq.vendorId}
                            className={`rounded-lg border px-3 py-1.5 text-xs ${
                              vq.isL1
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold'
                                : 'border-gray-200 bg-gray-50 text-gray-700'
                            }`}
                          >
                            <span>{vq.vendorName}: </span>
                            {vq.quoted ? (
                              <span>
                                ₹{vq.landedCost.toFixed(2)} {vq.isL1 && '(L1)'}
                              </span>
                            ) : (
                              <span className="italic text-gray-400">Not quoted</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Vendor Selection with Justification */}
      {rfq.status !== 'EVALUATED' && (
        <form onSubmit={handleSelectVendor} className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <Award className="h-5 w-5 text-indigo-600" />
            Finalize Vendor Selection
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Selected Vendor *
              </label>
              <select
                required
                value={selectedVendorId}
                onChange={(e) => setSelectedVendorId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2 text-sm"
              >
                <option value="">Choose Vendor</option>
                {rfq.vendors
                  ?.filter((v: any) => v.status === 'QUOTED')
                  .map((v: any) => (
                    <option key={v.vendorId} value={v.vendorId}>
                      {v.vendor?.name} (₹{Number(v.totalAmount || 0).toLocaleString('en-IN')})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Selection Justification *
              </label>
              <input
                type="text"
                required
                value={justification}
                onChange={(e) => setJustification(e.target.value)}
                placeholder="e.g. L1 lowest landed cost and shortest lead time"
                className="w-full rounded-lg border border-gray-300 p-2 text-sm"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={actionLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              Approve Vendor Selection
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
