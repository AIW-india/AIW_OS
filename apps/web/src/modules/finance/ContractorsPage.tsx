import React, { useState, useEffect } from 'react';
import { CheckCircle, ShieldAlert } from 'lucide-react';

export const ContractorsPage: React.FC = () => {
  const [certs, setCerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchCerts();
  }, []);

  const fetchCerts = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/finance/contractor-certificates', { credentials: 'include' });
      if (res.ok) setCerts((await res.json()).data || []);
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (id: string, action: 'certify' | 'approve') => {
    setError(null);
    try {
      const res = await fetch(`/api/v1/finance/contractor-certificates/${id}/${action}`, {
        method: 'POST',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || `Failed to ${action}`);
      await fetchCerts();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">
          Contractor Work Certificates & Payments
        </h1>
        <p className="text-sm text-gray-500">
          Work-completion certified billing with retention and advance recovery.
        </p>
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
                <th className="px-6 py-3">Certificate No</th>
                <th className="px-6 py-3">Project</th>
                <th className="px-6 py-3">Contractor</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Net Payable (₹)</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr><td colSpan={6} className="py-12 text-center text-gray-500">Loading certificates...</td></tr>
              ) : certs.length === 0 ? (
                <tr><td colSpan={6} className="py-12 text-center text-gray-500">No contractor certificates found.</td></tr>
              ) : (
                certs.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 font-mono font-medium text-indigo-600">{c.certificateNumber}</td>
                    <td className="px-6 py-4 text-gray-900">{c.project?.name || '—'}</td>
                    <td className="px-6 py-4 text-gray-700">{c.vendor?.name || '—'}</td>
                    <td className="px-6 py-4 text-xs font-semibold text-gray-700">{c.status}</td>
                    <td className="px-6 py-4 font-bold text-gray-900">₹{Number(c.netPayableAmount).toLocaleString('en-IN')}</td>
                    <td className="px-6 py-4 text-right space-x-2">
                      {c.status === 'SUBMITTED' && (
                        <button onClick={() => handleAction(c.id, 'certify')} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600">
                          <CheckCircle className="h-3.5 w-3.5" /> Certify
                        </button>
                      )}
                      {c.status === 'CERTIFIED' && (
                        <button onClick={() => handleAction(c.id, 'approve')} className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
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
