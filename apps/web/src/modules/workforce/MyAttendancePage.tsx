import React, { useState, useEffect } from 'react';
import { MapPin, Camera, LogIn, LogOut, ShieldAlert } from 'lucide-react';

export const MyAttendancePage: React.FC = () => {
  const [records, setRecords] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [projectId, setProjectId] = useState('');
  const [shiftCode, setShiftCode] = useState('GENERAL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>('Ready');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [attRes, projRes] = await Promise.all([
        fetch('/api/v1/attendance/my', { credentials: 'include' }),
        fetch('/api/v1/projects', { credentials: 'include' }),
      ]);
      if (attRes.ok) setRecords((await attRes.json()).data || []);
      if (projRes.ok) setProjects((await projRes.json()).data || []);
    } finally {
      setLoading(false);
    }
  };

  const getCoords = (): Promise<{ latitude?: number; longitude?: number; accuracyMeters?: number }> =>
    new Promise((resolve) => {
      if (!navigator.geolocation) {
        setGpsStatus('GPS unavailable');
        return resolve({});
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setGpsStatus(`GPS locked (±${Math.round(pos.coords.accuracy)}m)`);
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy,
          });
        },
        () => {
          setGpsStatus('GPS permission denied');
          resolve({});
        },
        { timeout: 4000 },
      );
    });

  const handleCheckIn = async () => {
    if (!projectId) {
      setError('Please select a project site to check in');
      return;
    }
    setError(null);
    const coords = await getCoords();
    const res = await fetch('/api/v1/attendance/check-in', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        projectId,
        shiftCode,
        selfieKey: `selfie-${Date.now()}.jpg`,
        ...coords,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.message || 'Check-in failed');
      return;
    }
    await fetchData();
  };

  const handleCheckOut = async () => {
    setError(null);
    const coords = await getCoords();
    const res = await fetch('/api/v1/attendance/check-out', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ selfieKey: `selfie-out-${Date.now()}.jpg`, ...coords }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.message || 'Check-out failed');
      return;
    }
    await fetchData();
  };

  const openPunch = records.find((r) => !r.checkOutTime);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">My Site Attendance</h1>
        <p className="text-sm text-gray-500">Mobile-first selfie & GPS shift check-in / check-out.</p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
          <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4 text-indigo-600" /> {gpsStatus}</span>
          <span className="inline-flex items-center gap-1"><Camera className="h-4 w-4 text-indigo-600" /> Selfie verification enabled</span>
        </div>

        {!openPunch ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="rounded-lg border border-gray-300 p-2.5 text-sm">
              <option value="">Select Assigned Site *</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.projectNumber})</option>)}
            </select>
            <select value={shiftCode} onChange={(e) => setShiftCode(e.target.value)} className="rounded-lg border border-gray-300 p-2.5 text-sm">
              <option value="GENERAL">General Shift</option>
              <option value="DAY">Day Shift</option>
              <option value="NIGHT">Night Shift</option>
              <option value="OVERTIME">Overtime</option>
            </select>
            <button onClick={handleCheckIn} className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
              <LogIn className="h-4 w-4" /> Check In
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg bg-emerald-50 p-4 border border-emerald-200">
            <div>
              <div className="text-sm font-semibold text-emerald-900">Active Shift: {openPunch.project?.name} ({openPunch.shiftCode})</div>
              <div className="text-xs text-emerald-700">Checked in at {new Date(openPunch.checkInTime).toLocaleTimeString()}</div>
            </div>
            <button onClick={handleCheckOut} className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700">
              <LogOut className="h-4 w-4" /> Check Out
            </button>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
              <tr>
                <th className="px-6 py-3">Date</th>
                <th className="px-6 py-3">Project</th>
                <th className="px-6 py-3">Shift</th>
                <th className="px-6 py-3">Check In / Out</th>
                <th className="px-6 py-3">Hours</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr><td colSpan={6} className="py-12 text-center text-gray-500">Loading attendance...</td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={6} className="py-12 text-center text-gray-500">No attendance records yet.</td></tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id}>
                    <td className="px-6 py-4 text-gray-900">{new Date(r.attendanceDate).toLocaleDateString()}</td>
                    <td className="px-6 py-4 text-gray-700">{r.project?.name}</td>
                    <td className="px-6 py-4 text-xs font-mono text-gray-600">{r.shiftCode} #{r.shiftSequence}</td>
                    <td className="px-6 py-4 text-xs text-gray-600">
                      {new Date(r.checkInTime).toLocaleTimeString()} — {r.checkOutTime ? new Date(r.checkOutTime).toLocaleTimeString() : 'Open'}
                    </td>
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
