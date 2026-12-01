import React, { useState, useEffect } from 'react';
import { Plus, CheckCircle, ShieldAlert } from 'lucide-react';

export const CustomerInvoicesPage: React.FC = () => {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [projectId, setProjectId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [invoiceType, setInvoiceType] = useState('MILESTONE');
  const [dueDate, setDueDate] = useState('');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [unitRate, setUnitRate] = useState(0);
  const [taxRate, setTaxRate] = useState(18);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [invRes, projRes, custRes] = await Promise.all([
        fetch('/api/v1/finance/invoices', { credentials: 'include' }),
        fetch('/api/v1/projects', { credentials: 'include' }),
        fetch('/api/v1/crm/customers', { credentials: 'include' }),
      ]);
      if (invRes.ok) setInvoices((await invRes.json()).data || []);
      if (projRes.ok) setProjects((await projRes.json()).data || []);
      if (custRes.ok) setCustomers((await custRes.json()).data || []);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/v1/finance/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          projectId,
          customerId,
          invoiceType,
          dueDate: dueDate ? new Date(dueDate).toISOString() : new Date(Date.now() + 15 * 86400000).toISOString(),
          items: [{ description, quantity: Number(quantity), unitRate: Number(unitRate), taxRate: Number(taxRate) }],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to create invoice');
      setShowForm(false);
      await fetchData();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleIssue = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/v1/finance/invoices/${id}/issue`, {
        method: 'POST',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to issue invoice');
      await fetchData();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Customer Invoices (AR)</h1>
          <p className="text-sm text-gray-500">Project, milestone, and advance customer billing.</p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          New Customer Invoice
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
          <h2 className="text-base font-semibold text-gray-900">Create Draft Customer Invoice</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <select required value={projectId} onChange={(e) => setProjectId(e.target.value)} className="rounded-lg border border-gray-300 p-2 text-sm">
              <option value="">Select Project *</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({p.projectNumber})</option>
              ))}
            </select>
            <select required value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="rounded-lg border border-gray-300 p-2 text-sm">
              <option value="">Select Customer *</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select value={invoiceType} onChange={(e) => setInvoiceType(e.target.value)} className="rounded-lg border border-gray-300 p-2 text-sm">
              <option value="MILESTONE">Milestone</option>
              <option value="ADVANCE">Advance</option>
              <option value="PARTIAL">Partial</option>
              <option value="FINAL">Final</option>
              <option value="CREDIT_NOTE">Credit Note</option>
            </select>
            <input type="text" required placeholder="Line Item Description *" value={description} onChange={(e) => setDescription(e.target.value)} className="rounded-lg border border-gray-300 p-2 text-sm sm:col-span-2" />
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="rounded-lg border border-gray-300 p-2 text-sm" />
            <input type="number" step="0.01" min="0.01" required placeholder="Qty" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="rounded-lg border border-gray-300 p-2 text-sm" />
            <input type="number" step="0.01" min="0.01" required placeholder="Unit Rate (₹)" value={unitRate} onChange={(e) => setUnitRate(Number(e.target.value))} className="rounded-lg border border-gray-300 p-2 text-sm" />
            <input type="number" step="0.1" min="0" placeholder="GST %" value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} className="rounded-lg border border-gray-300 p-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white">Save Draft</button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
              <tr>
                <th className="px-6 py-3">Invoice No</th>
                <th className="px-6 py-3">Project</th>
                <th className="px-6 py-3">Type</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Total (₹)</th>
                <th className="px-6 py-3">Paid (₹)</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr><td colSpan={7} className="py-12 text-center text-gray-500">Loading invoices...</td></tr>
              ) : invoices.length === 0 ? (
                <tr><td colSpan={7} className="py-12 text-center text-gray-500">No customer invoices found.</td></tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 font-mono font-medium text-indigo-600">{inv.invoiceNumber}</td>
                    <td className="px-6 py-4 text-gray-900">{inv.project?.name || '—'}</td>
                    <td className="px-6 py-4 text-xs font-medium text-gray-600">{inv.invoiceType}</td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        inv.status === 'PAID' ? 'bg-emerald-50 text-emerald-700' :
                        inv.status === 'ISSUED' ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-700'
                      }`}>{inv.status}</span>
                    </td>
                    <td className="px-6 py-4 font-semibold text-gray-900">₹{Number(inv.totalAmount).toLocaleString('en-IN')}</td>
                    <td className="px-6 py-4 text-emerald-700">₹{Number(inv.paidAmount).toLocaleString('en-IN')}</td>
                    <td className="px-6 py-4 text-right">
                      {inv.status === 'DRAFT' && (
                        <button onClick={() => handleIssue(inv.id)} className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-800">
                          <CheckCircle className="h-3.5 w-3.5" /> Issue
                        </button>
                      )}
                    </td>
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
