import React, { useState, useEffect } from 'react';
import { Plus, CheckCircle, XCircle, ShieldAlert } from 'lucide-react';

export const LeavesPage: React.FC = () => {
  const [leaves, setLeaves] = useState<any[]>([]);
  const [types, setTypes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [reason, setReason] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [lRes, tRes] = await Promise.all([
        fetch('/api/v1/attendance/leaves?scope=team', { credentials: 'include' }),
        fetch('/api/v1/attendance/leave-types', { credentials: 'include' }),
      ]);
      if (lRes.ok) setLeaves((await lRes.json()).data || []);
      if (tRes.ok) setTypes((await tRes.json()).data || []);
    } finally {
      setLoading(false);
    }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/v1/attendance/leaves', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        leaveTypeId,
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate || startDate).toISOString(),
        isHalfDay,
        reason,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.message || 'Failed to apply for leave');
      return;
    }
    setShowForm(false);
    await fetchData();
  };

  const handleAction = async (id: string, action: 'approve' | 'cancel') => {
    setError(null);
    const res = await fetch(`/api/v1/attendance/leaves/${id}/${action}`, {
      method: 'POST',
      credentials: 'include',
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.message || `Failed to ${action} leave`);
      return;
    }
    await fetchData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Leave Management</h1>
          <p className="text-sm text-gray-500">Apply for leave, track balances, and approve team requests.</p>
        </div>
        <button onClick={() => setShowForm(!showForm)} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
          <Plus className="h-4 w-4" /> Apply Leave
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleApply} className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <select required value={leaveTypeId} onChange={(e) => setLeaveTypeId(e.target.value)} className="rounded-lg border border-gray-300 p-2 text-sm">
              <option value="">Select Leave Type *</option>
              {types.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.code})</option>)}
            </select>
            <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="rounded-lg border border-gray-300 p-2 text-sm" />
            <input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className="rounded-lg border border-gray-300 p-2 text-sm" />
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={isHalfDay} onChange={(e) => setIsHalfDay(e.target.checked)} className="h-4 w-4" />
              Half-Day Leave
            </label>
            <input type="text" required placeholder="Reason *" value={reason} onChange={(e) => setReason(e.target.value)} className="rounded-lg border border-gray-300 p-2 text-sm sm:col-span-4" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white">Submit Request</button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
              <tr>
                <th className="px-6 py-3">Employee</th>
                <th className="px-6 py-3">Type</th>
                <th className="px-6 py-3">Dates</th>
                <th className="px-6 py-3">Days</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr><td colSpan={6} className="py-12 text-center text-gray-500">Loading leaves...</td></tr>
              ) : leaves.length === 0 ? (
                <tr><td colSpan={6} className="py-12 text-center text-gray-500">No leave requests found.</td></tr>
              ) : (
                leaves.map((l) => (
                  <tr key={l.id}>
                    <td className="px-6 py-4 font-medium text-gray-900">{l.user?.name}</td>
                    <td className="px-6 py-4 text-gray-700">{l.leaveType?.name}</td>
                    <td className="px-6 py-4 text-xs text-gray-600">{new Date(l.startDate).toLocaleDateString()} — {new Date(l.endDate).toLocaleDateString()}</td>
                    <td className="px-6 py-4 font-semibold">{Number(l.totalDays)}</td>
                    <td className="px-6 py-4 text-xs font-semibold text-gray-700">{l.status}</td>
                    <td className="px-6 py-4 text-right space-x-2">
                      {l.status === 'SUBMITTED' && (
                        <button onClick={() => handleAction(l.id, 'approve')} className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                          <CheckCircle className="h-3.5 w-3.5" /> Approve
                        </button>
                      )}
                      {['SUBMITTED', 'APPROVED'].includes(l.status) && (
                        <button onClick={() => handleAction(l.id, 'cancel')} className="inline-flex items-center gap-1 text-xs font-semibold text-red-600">
                          <XCircle className="h-3.5 w-3.5" /> Cancel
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
