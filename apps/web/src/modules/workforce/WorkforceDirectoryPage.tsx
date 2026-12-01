import React, { useState, useEffect } from 'react';
import { ShieldAlert } from 'lucide-react';

export const WorkforceDirectoryPage: React.FC = () => {
  const [profiles, setProfiles] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [pRes, aRes] = await Promise.all([
        fetch('/api/v1/workforce/profiles', { credentials: 'include' }),
        fetch('/api/v1/workforce/assignments?activeOnly=true', { credentials: 'include' }),
      ]);
      if (pRes.ok) setProfiles((await pRes.json()).data || []);
      if (aRes.ok) setAssignments((await aRes.json()).data || []);
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">Workforce & Site Assignments</h1>
        <p className="text-sm text-gray-500">Employees, contractor workers, and active project site deployments.</p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 px-6 py-4 font-semibold text-gray-900">Active Site Assignments ({assignments.length})</div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
              <tr>
                <th className="px-6 py-3">Worker</th>
                <th className="px-6 py-3">Project Site</th>
                <th className="px-6 py-3">Shift</th>
                <th className="px-6 py-3">Assigned Since</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr><td colSpan={4} className="py-12 text-center text-gray-500">Loading workforce...</td></tr>
              ) : assignments.length === 0 ? (
                <tr><td colSpan={4} className="py-12 text-center text-gray-500">No active site assignments ({profiles.length} workforce profiles).</td></tr>
              ) : (
                assignments.map((a) => (
                  <tr key={a.id}>
                    <td className="px-6 py-4 font-medium text-gray-900">{a.user?.name}</td>
                    <td className="px-6 py-4 text-gray-700">{a.project?.name} ({a.project?.projectNumber})</td>
                    <td className="px-6 py-4 text-xs font-mono text-gray-600">{a.shiftCode}</td>
                    <td className="px-6 py-4 text-gray-500">{new Date(a.assignedFrom).toLocaleDateString()}</td>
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
