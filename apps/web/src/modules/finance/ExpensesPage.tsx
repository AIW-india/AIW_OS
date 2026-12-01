import React, { useState, useEffect } from 'react';
import { Plus, CheckCircle, ShieldAlert } from 'lucide-react';

export const ExpensesPage: React.FC = () => {
  const [expenses, setExpenses] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [categoryId, setCategoryId] = useState('');
  const [title, setTitle] = useState('');
  const [expenseDate, setExpenseDate] = useState('');
  const [totalAmount, setTotalAmount] = useState(0);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [expRes, catRes] = await Promise.all([
        fetch('/api/v1/finance/expenses', { credentials: 'include' }),
        fetch('/api/v1/finance/expense-categories', { credentials: 'include' }),
      ]);
      if (expRes.ok) setExpenses((await expRes.json()).data || []);
      if (catRes.ok) setCategories((await catRes.json()).data || []);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/v1/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          categoryId,
          title,
          expenseDate: expenseDate ? new Date(expenseDate).toISOString() : new Date().toISOString(),
          totalAmount: Number(totalAmount),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to submit expense');
      setShowForm(false);
      await fetchData();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleApprove = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/v1/finance/expenses/${id}/approve`, {
        method: 'POST',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Approval failed');
      await fetchData();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Expense Management</h1>
          <p className="text-sm text-gray-500">Site, travel, and office expense claims (non-PO).</p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Submit Expense Claim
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <select required value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="rounded-lg border border-gray-300 p-2 text-sm">
              <option value="">Select Category *</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input type="text" required placeholder="Expense Title *" value={title} onChange={(e) => setTitle(e.target.value)} className="rounded-lg border border-gray-300 p-2 text-sm" />
            <input type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} className="rounded-lg border border-gray-300 p-2 text-sm" />
            <input type="number" step="0.01" min="0.01" required placeholder="Amount (₹)" value={totalAmount} onChange={(e) => setTotalAmount(Number(e.target.value))} className="rounded-lg border border-gray-300 p-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white">Submit Claim</button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
              <tr>
                <th className="px-6 py-3">Claim No</th>
                <th className="px-6 py-3">Title</th>
                <th className="px-6 py-3">Category</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Amount (₹)</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr><td colSpan={6} className="py-12 text-center text-gray-500">Loading expenses...</td></tr>
              ) : expenses.length === 0 ? (
                <tr><td colSpan={6} className="py-12 text-center text-gray-500">No expense claims found.</td></tr>
              ) : (
                expenses.map((ex) => (
                  <tr key={ex.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 font-mono font-medium text-indigo-600">{ex.claimNumber}</td>
                    <td className="px-6 py-4 text-gray-900">{ex.title}</td>
                    <td className="px-6 py-4 text-xs text-gray-600">{ex.category?.name}</td>
                    <td className="px-6 py-4 text-xs font-semibold text-gray-700">{ex.status}</td>
                    <td className="px-6 py-4 font-semibold text-gray-900">₹{Number(ex.totalAmount).toLocaleString('en-IN')}</td>
                    <td className="px-6 py-4 text-right">
                      {ex.status === 'SUBMITTED' && (
                        <button onClick={() => handleApprove(ex.id)} className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-800">
                          <CheckCircle className="h-3.5 w-3.5" /> Approve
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
