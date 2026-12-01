import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Plus, Trash2, ArrowLeft, Save, ShieldAlert } from 'lucide-react';

export const CreateRfqPage: React.FC = () => {
  const navigate = useNavigate();
  const [requisitions, setRequisitions] = useState<any[]>([]);
  const [materials, setMaterials] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);

  const [title, setTitle] = useState('');
  const [requisitionId, setRequisitionId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [selectedVendorIds, setSelectedVendorIds] = useState<string[]>([]);
  const [items, setItems] = useState<any[]>([
    { materialId: '', quantity: 1, targetRate: '' },
  ]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPrerequisites();
  }, []);

  const loadPrerequisites = async () => {
    try {
      const [prRes, matRes, vendRes] = await Promise.all([
        fetch('/api/v1/procurement/requisitions?status=APPROVED', { credentials: 'include' }),
        fetch('/api/v1/estimation/materials', { credentials: 'include' }),
        fetch('/api/v1/procurement/vendors?status=ACTIVE', { credentials: 'include' }),
      ]);
      if (prRes.ok) setRequisitions((await prRes.json()).data || []);
      if (matRes.ok) setMaterials((await matRes.json()).data || []);
      if (vendRes.ok) setVendors((await vendRes.json()).data || []);
    } catch (e) {
      console.error(e);
    }
  };

  const toggleVendor = (id: string) => {
    setSelectedVendorIds((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id],
    );
  };

  const handleAddItem = () => {
    setItems([...items, { materialId: '', quantity: 1, targetRate: '' }]);
  };

  const handleRemoveItem = (idx: number) => {
    if (items.length === 1) return;
    setItems(items.filter((_, i) => i !== idx));
  };

  const handleItemChange = (idx: number, field: string, value: any) => {
    const updated = [...items];
    updated[idx][field] = value;
    setItems(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedVendorIds.length === 0) {
      setError('Please select at least one Active Vendor to invite');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const payload = {
        title,
        requisitionId: requisitionId || null,
        dueDate: dueDate
          ? new Date(dueDate).toISOString()
          : new Date(Date.now() + 5 * 86400000).toISOString(),
        remarks: remarks || null,
        vendorIds: selectedVendorIds,
        items: items.map((it) => ({
          materialId: it.materialId,
          quantity: Number(it.quantity),
          targetRate: it.targetRate ? Number(it.targetRate) : null,
        })),
      };

      const res = await fetch('/api/v1/procurement/rfqs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to create RFQ');
      navigate(`/procurement/rfqs/${json.data.id}`);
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
          to="/procurement/rfqs"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to RFQs
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-900">Create RFQ</h1>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-gray-900 mb-4">RFQ Details</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                RFQ Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Bulk Cement & Steel Quote"
                className="w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Linked Approved PR (Optional)
              </label>
              <select
                value={requisitionId}
                onChange={(e) => setRequisitionId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="">None (Direct RFQ)</option>
                {requisitions.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.requisitionNumber} — {pr.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Submission Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Remarks / Terms
              </label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Delivery terms, unloading instructions, etc."
                className="w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Invite Vendors */}
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-gray-900 mb-3">
            Select Vendors to Invite ({selectedVendorIds.length} selected) *
          </h2>
          {vendors.length === 0 ? (
            <p className="text-sm text-amber-600">
              No ACTIVE vendors found. Please verify at least one vendor first.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {vendors.map((v) => (
                <label
                  key={v.id}
                  className={`flex items-center gap-2.5 rounded-lg border p-3 text-sm cursor-pointer transition ${
                    selectedVendorIds.includes(v.id)
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-900'
                      : 'border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selectedVendorIds.includes(v.id)}
                    onChange={() => toggleVendor(v.id)}
                    className="h-4 w-4 rounded border-gray-300 text-indigo-600"
                  />
                  <div>
                    <div className="font-medium">{v.name}</div>
                    <div className="text-xs text-gray-500 font-mono">
                      {v.vendorNumber} • {v.category.replace('_', ' ')}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          )}
        </div>

        {/* Requested Materials */}
        <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
            <h2 className="text-base font-semibold text-gray-900">Requested Materials</h2>
            <button
              type="button"
              onClick={handleAddItem}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Material
            </button>
          </div>
          <div className="overflow-x-auto p-6">
            <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
              <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2">Material *</th>
                  <th className="px-3 py-2 w-32">Quantity *</th>
                  <th className="px-3 py-2 w-36">Target Rate (₹)</th>
                  <th className="px-3 py-2 w-12"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2">
                      <select
                        required
                        value={it.materialId}
                        onChange={(e) => handleItemChange(idx, 'materialId', e.target.value)}
                        className="w-full rounded-md border border-gray-300 p-1.5 text-sm"
                      >
                        <option value="">Select Material</option>
                        {materials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.sku}) — {m.unit}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={it.quantity}
                        onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                        className="w-full rounded-md border border-gray-300 p-1.5 text-sm"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={it.targetRate}
                        onChange={(e) => handleItemChange(idx, 'targetRate', e.target.value)}
                        placeholder="Optional"
                        className="w-full rounded-md border border-gray-300 p-1.5 text-sm"
                      />
                    </td>
                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        className="text-gray-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <Link
            to="/procurement/rfqs"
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
            Issue RFQ
          </button>
        </div>
      </form>
    </div>
  );
};
