import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Save, ShieldAlert } from 'lucide-react';

export const CreateGrnPage: React.FC = () => {
  const navigate = useNavigate();
  const [pos, setPos] = useState<any[]>([]);
  const [selectedPoId, setSelectedPoId] = useState('');
  const [poDetails, setPoDetails] = useState<any>(null);

  const [deliveryChallanNo, setDeliveryChallanNo] = useState('');
  const [deliveryChallanDate, setDeliveryChallanDate] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [transporterName, setTransporterName] = useState('');
  const [gatePassNumber, setGatePassNumber] = useState('');
  const [items, setItems] = useState<any[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadDispatchedPos();
  }, []);

  const loadDispatchedPos = async () => {
    try {
      const res = await fetch('/api/v1/procurement/purchase-orders', { credentials: 'include' });
      if (res.ok) {
        const all = (await res.json()).data || [];
        setPos(all.filter((p: any) => ['DISPATCHED', 'PARTIALLY_RECEIVED'].includes(p.status)));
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
          (po.items || []).map((it: any) => {
            const remaining = Math.max(0, Number(it.quantity) - Number(it.receivedQty));
            return {
              poItemId: it.id,
              materialName: it.material?.name,
              unit: it.material?.unit,
              orderedQty: Number(it.quantity),
              alreadyReceived: Number(it.receivedQty),
              challanQty: remaining,
              receivedQty: remaining,
              acceptedQty: remaining,
              rejectedQty: 0,
              rejectionReason: '',
            };
          }),
        );
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleItemChange = (idx: number, field: string, value: any) => {
    const updated = [...items];
    updated[idx][field] = value;
    if (field === 'receivedQty' || field === 'rejectedQty') {
      const rec = Number(updated[idx].receivedQty) || 0;
      const rej = Number(updated[idx].rejectedQty) || 0;
      updated[idx].acceptedQty = Math.max(0, rec - rej);
    }
    setItems(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPoId) {
      setError('Please select a Dispatched Purchase Order');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const payload = {
        poId: selectedPoId,
        deliveryChallanNo,
        deliveryChallanDate: deliveryChallanDate
          ? new Date(deliveryChallanDate).toISOString()
          : new Date().toISOString(),
        vehicleNumber: vehicleNumber || null,
        transporterName: transporterName || null,
        gatePassNumber: gatePassNumber || null,
        items: items
          .filter((it) => Number(it.challanQty) > 0)
          .map((it) => ({
            poItemId: it.poItemId,
            challanQty: Number(it.challanQty),
            receivedQty: Number(it.receivedQty),
            acceptedQty: Number(it.acceptedQty),
            rejectedQty: Number(it.rejectedQty),
            rejectionReason: it.rejectionReason || null,
          })),
      };

      const res = await fetch('/api/v1/procurement/grns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to record GRN');
      navigate(`/procurement/grns/${json.data.id}`);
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
          to="/procurement/grns"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Goods Receipts
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-900">
          Record Site Delivery (GRN)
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
          <h2 className="text-base font-semibold text-gray-900 mb-4">Delivery & Gate Pass Details</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
                <option value="">Select Dispatched PO</option>
                {pos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.poNumber} — {p.vendor?.name} ({p.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Delivery Challan No *
              </label>
              <input
                type="text"
                required
                value={deliveryChallanNo}
                onChange={(e) => setDeliveryChallanNo(e.target.value)}
                placeholder="e.g. DC-2026-089"
                className="w-full rounded-lg border border-gray-300 p-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Challan Date
              </label>
              <input
                type="date"
                value={deliveryChallanDate}
                onChange={(e) => setDeliveryChallanDate(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Vehicle Number
              </label>
              <input
                type="text"
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value)}
                placeholder="KA-01-AB-1234"
                className="w-full rounded-lg border border-gray-300 p-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Transporter Name
              </label>
              <input
                type="text"
                value={transporterName}
                onChange={(e) => setTransporterName(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">
                Gate Pass Number
              </label>
              <input
                type="text"
                value={gatePassNumber}
                onChange={(e) => setGatePassNumber(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2 text-sm"
              />
            </div>
          </div>
        </div>

        {poDetails && (
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
            <div className="border-b border-gray-200 px-6 py-4">
              <h2 className="text-base font-semibold text-gray-900">
                Site Inspection & Quantity Verification
              </h2>
            </div>
            <div className="overflow-x-auto p-6">
              <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
                <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2">Material</th>
                    <th className="px-3 py-2">Ordered / Prev Rec</th>
                    <th className="px-3 py-2 w-28">Challan Qty</th>
                    <th className="px-3 py-2 w-28">Received Qty</th>
                    <th className="px-3 py-2 w-28">Rejected Qty</th>
                    <th className="px-3 py-2 w-28">Accepted Qty</th>
                    <th className="px-3 py-2">Rejection Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {items.map((it, idx) => (
                    <tr key={it.poItemId}>
                      <td className="px-3 py-2 font-medium text-gray-900">
                        {it.materialName} ({it.unit})
                      </td>
                      <td className="px-3 py-2 text-xs text-gray-500">
                        {it.orderedQty} / {it.alreadyReceived}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={it.challanQty}
                          onChange={(e) => handleItemChange(idx, 'challanQty', e.target.value)}
                          className="w-full rounded border border-gray-300 p-1.5 text-sm"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={it.receivedQty}
                          onChange={(e) => handleItemChange(idx, 'receivedQty', e.target.value)}
                          className="w-full rounded border border-gray-300 p-1.5 text-sm"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={it.rejectedQty}
                          onChange={(e) => handleItemChange(idx, 'rejectedQty', e.target.value)}
                          className="w-full rounded border border-gray-300 p-1.5 text-sm"
                        />
                      </td>
                      <td className="px-3 py-2 font-bold text-emerald-700">
                        {it.acceptedQty}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={it.rejectionReason}
                          onChange={(e) => handleItemChange(idx, 'rejectionReason', e.target.value)}
                          placeholder="If damaged/short"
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
            to="/procurement/grns"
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
            Certify & Save GRN
          </button>
        </div>
      </form>
    </div>
  );
};
