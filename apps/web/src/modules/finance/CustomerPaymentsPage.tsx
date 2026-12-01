import React, { useState, useEffect } from 'react';
import { Plus, ShieldAlert } from 'lucide-react';

export const CustomerPaymentsPage: React.FC = () => {
  const [payments, setPayments] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [customerId, setCustomerId] = useState('');
  const [paymentType, setPaymentType] = useState('MILESTONE');
  const [amount, setAmount] = useState(0);
  const [paymentMode, setPaymentMode] = useState('NEFT');
  const [paymentReference, setPaymentReference] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [payRes, custRes] = await Promise.all([
        fetch('/api/v1/finance/customer-payments', { credentials: 'include' }),
        fetch('/api/v1/crm/customers', { credentials: 'include' }),
      ]);
      if (payRes.ok) setPayments((await payRes.json()).data || []);
      if (custRes.ok) setCustomers((await custRes.json()).data || []);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/v1/finance/customer-payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          customerId,
          paymentType,
          amount: Number(amount),
          paymentMode,
          paymentReference: paymentReference || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to record payment');
      setShowForm(false);
      await fetchData();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Customer Payments (AR)</h1>
          <p className="text-sm text-gray-500">Record customer receipts and track unallocated advances.</p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Record Customer Receipt
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleCreate} className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <select required value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="rounded-lg border border-gray-300 p-2 text-sm">
              <option value="">Select Customer *</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={paymentType} onChange={(e) => setPaymentType(e.target.value)} className="rounded-lg border border-gray-300 p-2 text-sm">
              <option value="ADVANCE">Advance</option>
              <option value="MILESTONE">Milestone</option>
              <option value="PROGRESS">Progress</option>
              <option value="FINAL">Final</option>
            </select>
            <input type="number" step="0.01" min="0.01" required placeholder="Amount (₹)" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="rounded-lg border border-gray-300 p-2 text-sm" />
            <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} className="rounded-lg border border-gray-300 p-2 text-sm">
              <option value="NEFT">NEFT</option>
              <option value="RTGS">RTGS</option>
              <option value="CHEQUE">Cheque</option>
              <option value="UPI">UPI</option>
            </select>
            <input type="text" placeholder="UTR / Reference" value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} className="rounded-lg border border-gray-300 p-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white">Save Receipt</button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
              <tr>
                <th className="px-6 py-3">Receipt No</th>
                <th className="px-6 py-3">Type</th>
                <th className="px-6 py-3">Mode</th>
                <th className="px-6 py-3">Settlement</th>
                <th className="px-6 py-3">Amount (₹)</th>
                <th className="px-6 py-3">Unallocated (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr><td colSpan={6} className="py-12 text-center text-gray-500">Loading receipts...</td></tr>
              ) : payments.length === 0 ? (
                <tr><td colSpan={6} className="py-12 text-center text-gray-500">No customer receipts recorded.</td></tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 font-mono font-medium text-indigo-600">{p.paymentNumber}</td>
                    <td className="px-6 py-4 text-xs font-medium text-gray-600">{p.paymentType}</td>
                    <td className="px-6 py-4 text-xs text-gray-600">{p.paymentMode}</td>
                    <td className="px-6 py-4 text-xs font-semibold text-gray-700">{p.settlementStatus}</td>
                    <td className="px-6 py-4 font-bold text-emerald-700">₹{Number(p.amount).toLocaleString('en-IN')}</td>
                    <td className="px-6 py-4 text-amber-700">₹{Number(p.unallocatedAmount).toLocaleString('en-IN')}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
