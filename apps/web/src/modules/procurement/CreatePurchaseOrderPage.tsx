import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Plus, Trash2, ArrowLeft, Save, ShieldAlert } from 'lucide-react';

export const CreatePurchaseOrderPage: React.FC = () => {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [materials, setMaterials] = useState<any[]>([]);
  const [approvedDesigns, setApprovedDesigns] = useState<any[]>([]);

  const [projectId, setProjectId] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [orderType, setOrderType] = useState('STANDARD_MATERIAL');
  const [designVersionId, setDesignVersionId] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('NET 30');
  const [retentionPercentage] = useState(5.0);
  const [advancePercentage] = useState(0.0);
  const [freightAmount, setFreightAmount] = useState(0.0);

  const [items, setItems] = useState<any[]>([
    { materialId: '', quantity: 1, unitRate: 0, taxRate: 18.0, description: '' },
  ]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPrerequisites();
  }, []);

  const loadPrerequisites = async () => {
    try {
      const [projRes, vendRes, matRes] = await Promise.all([
        fetch('/api/v1/projects', { credentials: 'include' }),
        fetch('/api/v1/procurement/vendors?status=ACTIVE', { credentials: 'include' }),
        fetch('/api/v1/estimation/materials', { credentials: 'include' }),
      ]);

      if (projRes.ok) {
        const json = await projRes.json();
        setProjects(json.data || []);
      }
      if (vendRes.ok) {
        const json = await vendRes.json();
        setVendors(json.data || []);
      }
      if (matRes.ok) {
        const json = await matRes.json();
        setMaterials(json.data || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (projectId) {
      loadProjectDesigns(projectId);
    }
  }, [projectId]);

  const loadProjectDesigns = async (pId: string) => {
    try {
      const res = await fetch(`/api/v1/designs?projectId=${pId}`, { credentials: 'include' });
      if (res.ok) {
        const json = await res.json();
        const packages = json.data || [];
        const versions: any[] = [];
        packages.forEach((pkg: any) => {
          if (pkg.versions) {
            pkg.versions.forEach((v: any) => {
              if (v.internalReviewStatus === 'APPROVED') {
                versions.push({
                  id: v.id,
                  label: `${pkg.title} — V${v.versionNumber}: ${v.title}`,
                });
              }
            });
          }
        });
        setApprovedDesigns(versions);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleAddItem = () => {
    setItems([
      ...items,
      { materialId: '', quantity: 1, unitRate: 0, taxRate: 18.0, description: '' },
    ]);
  };

  const handleRemoveItem = (idx: number) => {
    if (items.length === 1) return;
    setItems(items.filter((_, i) => i !== idx));
  };

  const handleItemChange = (idx: number, field: string, value: any) => {
    const updated = [...items];
    updated[idx][field] = value;

    if (field === 'materialId') {
      const selectedMat = materials.find((m) => m.id === value);
      if (selectedMat) {
        updated[idx].unitRate = Number(selectedMat.standardRate || 0);
        updated[idx].taxRate = Number(selectedMat.taxRate || 18.0);
      }
    }

    setItems(updated);
  };

  const calculateSubtotal = () => {
    return items.reduce((sum, it) => sum + (Number(it.quantity) || 0) * (Number(it.unitRate) || 0), 0);
  };

  const calculateTax = () => {
    return items.reduce((sum, it) => {
      const lineSub = (Number(it.quantity) || 0) * (Number(it.unitRate) || 0);
      return sum + (lineSub * (Number(it.taxRate) || 0)) / 100.0;
    }, 0);
  };

  const calculateGrandTotal = () => {
    return calculateSubtotal() + calculateTax() + (Number(freightAmount) || 0);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !vendorId) {
      setError('Please select both a target Project and Vendor');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const payload = {
        projectId,
        vendorId,
        orderType,
        designVersionId: designVersionId || null,
        deliveryAddress: deliveryAddress || 'Site Delivery',
        expectedDeliveryDate: expectedDeliveryDate
          ? new Date(expectedDeliveryDate).toISOString()
          : new Date(Date.now() + 7 * 86400000).toISOString(),
        paymentTerms,
        freightAmount: Number(freightAmount) || 0,
        retentionPercentage: Number(retentionPercentage) || 0,
        advancePercentage: Number(advancePercentage) || 0,
        items: items.map((it) => ({
          materialId: it.materialId,
          description: it.description || null,
          quantity: Number(it.quantity),
          unitRate: Number(it.unitRate),
          taxRate: Number(it.taxRate),
        })),
      };

      const res = await fetch('/api/v1/procurement/purchase-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to create purchase order');

      navigate(`/procurement/purchase-orders/${json.data.id}`);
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
          to="/procurement/purchase-orders"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Purchase Orders
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-900">
          Create Purchase Order
        </h1>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Core Order Setup */}
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-gray-900 mb-4">Commercial Header</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Target Project *
              </label>
              <select
                required
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Select Project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.projectNumber})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Vendor *
              </label>
              <select
                required
                value={vendorId}
                onChange={(e) => setVendorId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Select Active Vendor</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.vendorNumber})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Order Type
              </label>
              <select
                value={orderType}
                onChange={(e) => setOrderType(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="STANDARD_MATERIAL">Standard Materials</option>
                <option value="CUSTOM_FABRICATION">Custom Fabrication (Drawing Linked)</option>
                <option value="SERVICE_SUBCONTRACT">Subcontractor Work Order</option>
              </select>
            </div>

            {orderType === 'CUSTOM_FABRICATION' && (
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold uppercase text-purple-700 mb-1">
                  Link Phase 4 Approved Technical Drawing *
                </label>
                <select
                  value={designVersionId}
                  onChange={(e) => setDesignVersionId(e.target.value)}
                  className="w-full rounded-lg border border-purple-300 bg-purple-50 p-2 text-sm text-purple-900 focus:border-purple-500 focus:outline-none"
                >
                  <option value="">Select Approved Drawing Package</option>
                  {approvedDesigns.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Expected Delivery Date
              </label>
              <input
                type="date"
                value={expectedDeliveryDate}
                onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Payment Terms
              </label>
              <input
                type="text"
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Delivery Address
              </label>
              <input
                type="text"
                placeholder="Site address or factory delivery"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Line Items Table */}
        <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
            <h2 className="text-base font-semibold text-gray-900">Line Items</h2>
            <button
              type="button"
              onClick={handleAddItem}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Item
            </button>
          </div>

          <div className="overflow-x-auto p-6">
            <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
              <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2">Material *</th>
                  <th className="px-3 py-2 w-32">Quantity *</th>
                  <th className="px-3 py-2 w-36">Rate (₹) *</th>
                  <th className="px-3 py-2 w-28">GST %</th>
                  <th className="px-3 py-2 text-right w-40">Total (₹)</th>
                  <th className="px-3 py-2 w-12"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {items.map((it, idx) => {
                  const lineSub = (Number(it.quantity) || 0) * (Number(it.unitRate) || 0);
                  const lineTax = (lineSub * (Number(it.taxRate) || 0)) / 100.0;
                  const lineTot = lineSub + lineTax;

                  return (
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
                          required
                          value={it.unitRate}
                          onChange={(e) => handleItemChange(idx, 'unitRate', e.target.value)}
                          className="w-full rounded-md border border-gray-300 p-1.5 text-sm"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          step="0.1"
                          value={it.taxRate}
                          onChange={(e) => handleItemChange(idx, 'taxRate', e.target.value)}
                          className="w-full rounded-md border border-gray-300 p-1.5 text-sm"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-gray-900">
                        ₹{lineTot.toFixed(2)}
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
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Totals Summary */}
          <div className="border-t border-gray-200 bg-gray-50 p-6 flex justify-end">
            <div className="w-72 space-y-2 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal:</span>
                <span className="font-semibold text-gray-900">₹{calculateSubtotal().toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>GST Amount:</span>
                <span className="font-semibold text-gray-900">₹{calculateTax().toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center text-gray-600">
                <span>Freight:</span>
                <input
                  type="number"
                  min="0"
                  value={freightAmount}
                  onChange={(e) => setFreightAmount(Number(e.target.value))}
                  className="w-24 rounded border border-gray-300 p-1 text-right text-sm"
                />
              </div>
              <div className="border-t border-gray-300 pt-2 flex justify-between text-base font-bold text-gray-900">
                <span>Grand Total:</span>
                <span className="text-indigo-600">₹{calculateGrandTotal().toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Submit Bar */}
        <div className="flex justify-end gap-3">
          <Link
            to="/procurement/purchase-orders"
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
            Save Purchase Order
          </button>
        </div>
      </form>
    </div>
  );
};
