import React, { useState, useEffect } from 'react';
import { Plus, CheckCircle, ShieldAlert } from 'lucide-react';

export const PayrollPage: React.FC = () => {
  const [runs, setRuns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());

  useEffect(() => {
    fetchRuns();
  }, []);

  const fetchRuns = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/finance/payroll/runs', { credentials: 'include' });
      if (!res.ok) throw new Error('Access restricted or failed to load payroll runs');
      setRuns((await res.json()).data || []);
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/v1/finance/payroll/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ month: Number(month), year: Number(year) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to generate payroll run');
      await fetchRuns();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleApprove = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/v1/finance/payroll/runs/${id}/approve`, {
        method: 'POST',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Approval failed');
      await fetchRuns();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Employee Payroll</h1>
          <p className="text-sm text-gray-500">Monthly payroll runs, payslips, and approvals.</p>
        </div>
        <form onSubmit={handleGenerate} className="flex items-center gap-2">
          <input type="number" min="1" max="12" value={month} onChange={(e) => setMonth(Number(e.target.value))} className="w-20 rounded-lg border border-gray-300 p-2 text-sm" />
          <input type="number" min="2020" max="2100" value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-24 rounded-lg border border-gray-300 p-2 text-sm" />
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
            <Plus className="h-4 w-4" /> Run Payroll
          </button>
        </form>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
              <tr>
                <th className="px-6 py-3">Run No</th>
                <th className="px-6 py-3">Period</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Gross (₹)</th>
                <th className="px-6 py-3">Net Payable (₹)</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr><td colSpan={6} className="py-12 text-center text-gray-500">Loading payroll runs...</td></tr>
              ) : runs.length === 0 ? (
                <tr><td colSpan={6} className="py-12 text-center text-gray-500">No payroll runs generated.</td></tr>
              ) : (
                runs.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 font-mono font-medium text-indigo-600">{r.runNumber}</td>
                    <td className="px-6 py-4 text-gray-900">{r.month}/{r.year}</td>
                    <td className="px-6 py-4 text-xs font-semibold text-gray-700">{r.status}</td>
                    <td className="px-6 py-4 text-gray-700">₹{Number(r.totalGross).toLocaleString('en-IN')}</td>
                    <td className="px-6 py-4 font-bold text-emerald-700">₹{Number(r.totalNetPayable).toLocaleString('en-IN')}</td>
                    <td className="px-6 py-4 text-right">
                      {r.status === 'PROCESSED' && (
                        <button onClick={() => handleApprove(r.id)} className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-800">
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
