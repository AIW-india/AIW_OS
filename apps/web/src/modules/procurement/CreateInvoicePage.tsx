import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Save, ShieldAlert } from 'lucide-react';

export const CreateInvoicePage: React.FC = () => {
  const navigate = useNavigate();
  const [pos, setPos] = useState<any[]>([]);
  const [selectedPoId, setSelectedPoId] = useState('');
  const [poDetails, setPoDetails] = useState<any>(null);

  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState('');
  const [items, setItems] = useState<any[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadEligiblePos();
  }, []);

  const loadEligiblePos = async () => {
    try {
      const res = await fetch('/api/v1/procurement/purchase-orders', { credentials: 'include' });
      if (res.ok) {
        const all = (await res.json()).data || [];
        setPos(
          all.filter((p: any) =>
            ['DISPATCHED', 'PARTIALLY_RECEIVED', 'COMPLETED'].includes(p.status),
          ),
        );
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (selectedPoId) {
      loadPoDetails(selectedPoId);
    } else {
      setPoDetails(null);
      setItems([]);
    }
  }, [selectedPoId]);

  const loadPoDetails = async (poId: string) => {
    try {
      const res = await fetch(`/api/v1/procurement/purchase-orders/${poId}`, {
        credentials: 'include',
      });
      if (res.ok) {
        const po = (await res.json()).data;
        setPoDetails(po);
        setItems(
          (po.items || []).map((it: any) => ({
            poItemId: it.id,
            materialName: it.material?.name,
            unit: it.material?.unit,
            receivedQty: Number(it.receivedQty),
            invoicedQty: Number(it.invoicedQty),
            poRate: Number(it.unitRate),
            billedQty: Math.max(0, Number(it.receivedQty) - Number(it.invoicedQty)),
            unitRate: Number(it.unitRate),
            taxRate: Number(it.taxRate),
          })),
        );
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleItemChange = (idx: number, field: string, value: any) => {
    const updated = [...items];
    updated[idx][field] = value;
    setItems(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPoId) {
      setError('Please select a Purchase Order');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const payload = {
        poId: selectedPoId,
        invoiceNumber,
        invoiceDate: invoiceDate ? new Date(invoiceDate).toISOString() : new Date().toISOString(),
        items: items
          .filter((it) => Number(it.billedQty) > 0)
          .map((it) => ({
            poItemId: it.poItemId,
            billedQty: Number(it.billedQty),
            unitRate: Number(it.unitRate),
            taxRate: Number(it.taxRate),
          })),
      };

      const res = await fetch('/api/v1/procurement/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to record invoice');
      navigate(`/procurement/invoices/${json.data.id}`);
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/procurement/invoices"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Invoices
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-900">
          Record Vendor Invoice (3-Way Match)
        </h1>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-gray-900 mb-4">Invoice Header</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Purchase Order *
              </label>
              <select
                required
                value={selectedPoId}
                onChange={(e) => setSelectedPoId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2 text-sm"
              >
                <option value="">Select Purchase Order</option>
                {pos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.poNumber} — {p.vendor?.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Vendor Invoice No *
              </label>
              <input
                type="text"
                required
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="e.g. INV-2026-104"
                className="w-full rounded-lg border border-gray-300 p-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Invoice Date
              </label>
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2 text-sm"
              />
            </div>
          </div>
        </div>

        {poDetails && (
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
            <div className="border-b border-gray-200 px-6 py-4">
              <h2 className="text-base font-semibold text-gray-900">
                Billed Line Items (Matched Against Accepted GRNs)
              </h2>
            </div>
            <div className="overflow-x-auto p-6">
              <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
                <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2">Material</th>
                    <th className="px-3 py-2">GRN Accepted / Prev Billed</th>
                    <th className="px-3 py-2">PO Rate (₹)</th>
                    <th className="px-3 py-2 w-28">Billed Qty *</th>
                    <th className="px-3 py-2 w-32">Billed Rate (₹) *</th>
                    <th className="px-3 py-2 w-24">GST %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {items.map((it, idx) => (
                    <tr key={it.poItemId}>
                      <td className="px-3 py-2 font-medium text-gray-900">
                        {it.materialName} ({it.unit})
                      </td>
                      <td className="px-3 py-2 text-xs text-gray-500">
                        {it.receivedQty} / {it.invoicedQty}
                      </td>
                      <td className="px-3 py-2 text-gray-700">₹{it.poRate.toFixed(2)}</td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={it.billedQty}
                          onChange={(e) => handleItemChange(idx, 'billedQty', e.target.value)}
                          className="w-full rounded border border-gray-300 p-1.5 text-sm"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={it.unitRate}
                          onChange={(e) => handleItemChange(idx, 'unitRate', e.target.value)}
                          className="w-full rounded border border-gray-300 p-1.5 text-sm"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          step="0.1"
                          value={it.taxRate}
                          onChange={(e) => handleItemChange(idx, 'taxRate', e.target.value)}
                          className="w-full rounded border border-gray-300 p-1.5 text-sm"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-3">
          <Link
            to="/procurement/invoices"
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            Run 3-Way Match & Save
          </button>
        </div>
      </form>
    </div>
  );
};
