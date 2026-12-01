import React, { useState, useEffect } from 'react';
import { ShieldAlert } from 'lucide-react';

export const TeamAttendancePage: React.FC = () => {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchTeam();
  }, []);

  const fetchTeam = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/attendance/team', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load team attendance');
      setRecords((await res.json()).data || []);
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">Site & Team Attendance</h1>
        <p className="text-sm text-gray-500">Supervisor view of daily site headcount, geofence flags, and shift logs.</p>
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
                <th className="px-6 py-3">Worker</th>
                <th className="px-6 py-3">Project</th>
                <th className="px-6 py-3">Date / Shift</th>
                <th className="px-6 py-3">Geofence</th>
                <th className="px-6 py-3">Hours</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr><td colSpan={6} className="py-12 text-center text-gray-500">Loading team attendance...</td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={6} className="py-12 text-center text-gray-500">No team attendance records found.</td></tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id}>
                    <td className="px-6 py-4 font-medium text-gray-900">{r.user?.name}</td>
                    <td className="px-6 py-4 text-gray-700">{r.project?.name}</td>
                    <td className="px-6 py-4 text-xs text-gray-600">{new Date(r.attendanceDate).toLocaleDateString()} • {r.shiftCode}</td>
                    <td className="px-6 py-4 text-xs font-semibold text-gray-700">{r.geofenceStatus}</td>
                    <td className="px-6 py-4 font-semibold text-gray-900">{Number(r.workHours).toFixed(2)}h</td>
                    <td className="px-6 py-4 text-xs font-semibold text-emerald-700">{r.status}</td>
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
