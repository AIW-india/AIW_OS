import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MapPin,
  Camera,
  LogIn,
  LogOut,
  ShieldAlert,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  Check,
  Eye,
  X,
} from 'lucide-react';

interface SelfieCaptureProps {
  label: string;
  confirmedKey: string | null;
  confirmedPreview: string | null;
  onConfirm: (key: string, previewDataUrl: string) => void;
  onClear: () => void;
  disabled?: boolean;
}

const SelfieCaptureBox: React.FC<SelfieCaptureProps> = ({
  label,
  confirmedKey,
  confirmedPreview,
  onConfirm,
  onClear,
  disabled,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [draftPreview, setDraftPreview] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopStream();
  }, [stopStream]);

  const openCamera = async () => {
    setCameraError(null);
    setDraftPreview(null);
    onClear();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera API is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch {
      setCameraError('Camera permission denied or no camera available.');
      setCameraOpen(false);
    }
  };

  const takePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setDraftPreview(dataUrl);
    }
    stopStream();
    setCameraOpen(false);
  };

  const handleConfirm = async () => {
    if (!draftPreview || uploading) return;
    setUploading(true);
    setCameraError(null);
    try {
      const res = await fetch('/api/v1/attendance/selfie', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ imageDataUrl: draftPreview }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCameraError(json.message || 'Failed to upload selfie');
        return;
      }
      onConfirm(json.data.selfieKey, draftPreview);
      setDraftPreview(null);
    } catch {
      setCameraError('Failed to upload selfie');
    } finally {
      setUploading(false);
    }
  };

  const handleRetake = () => {
    setDraftPreview(null);
    onClear();
    openCamera();
  };

  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-gray-800">
          <Camera className="h-4 w-4 text-indigo-600" />
          <span>{label}</span>
        </div>
        {confirmedKey && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5" /> Selfie Confirmed
          </span>
        )}
      </div>

      {cameraError && (
        <div className="rounded-md bg-red-50 p-2.5 text-xs text-red-700">{cameraError}</div>
      )}

      {!cameraOpen && !draftPreview && !confirmedPreview && (
        <button
          type="button"
          onClick={openCamera}
          disabled={disabled}
          className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          <Camera className="h-4 w-4" /> Capture Selfie
        </button>
      )}

      {cameraOpen && (
        <div className="space-y-3">
          <div className="overflow-hidden rounded-lg border border-gray-300 bg-black max-w-sm">
            <video ref={videoRef} autoPlay playsInline muted className="w-full h-auto" />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={takePhoto}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Camera className="h-4 w-4" /> Take Photo
            </button>
            <button
              type="button"
              onClick={() => {
                stopStream();
                setCameraOpen(false);
              }}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {draftPreview && (
        <div className="space-y-3">
          <img
            src={draftPreview}
            alt="Captured selfie preview"
            className="w-full max-w-xs rounded-lg border border-gray-300 object-cover"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleConfirm}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Check className="h-4 w-4" /> {uploading ? 'Saving...' : 'Confirm Selfie'}
            </button>
            <button
              type="button"
              onClick={handleRetake}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
            >
              <RotateCcw className="h-4 w-4" /> Retake
            </button>
          </div>
        </div>
      )}

      {confirmedPreview && !cameraOpen && !draftPreview && (
        <div className="flex flex-wrap items-center gap-4">
          <img
            src={confirmedPreview}
            alt="Confirmed selfie"
            className="h-20 w-20 rounded-lg border border-emerald-300 object-cover"
          />
          <button
            type="button"
            onClick={handleRetake}
            disabled={disabled}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Retake Selfie
          </button>
        </div>
      )}
    </div>
  );
};

const SelfieImage: React.FC<{ src: string; alt: string }> = ({ src, alt }) => {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-gray-300 text-xs text-gray-400 text-center px-3">
        Selfie image unavailable
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className="h-40 w-full rounded-lg border border-gray-200 object-cover bg-gray-50"
    />
  );
};

export const MyAttendancePage: React.FC = () => {
  const [records, setRecords] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [projectId, setProjectId] = useState('');
  const [shiftCode, setShiftCode] = useState('GENERAL');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>('Checking GPS...');
  const [gpsOk, setGpsOk] = useState<boolean | null>(null);

  const [checkInSelfieKey, setCheckInSelfieKey] = useState<string | null>(null);
  const [checkInSelfiePreview, setCheckInSelfiePreview] = useState<string | null>(null);

  const [showCheckOutSelfie, setShowCheckOutSelfie] = useState(false);
  const [checkOutSelfieKey, setCheckOutSelfieKey] = useState<string | null>(null);
  const [checkOutSelfiePreview, setCheckOutSelfiePreview] = useState<string | null>(null);

  const [lastCheckedOut, setLastCheckedOut] = useState<any | null>(null);
  const [viewingRecord, setViewingRecord] = useState<any | null>(null);

  const fetchData = useCallback(async () => {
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
  }, []);

  const getCoords = useCallback(
    (): Promise<{ latitude?: number; longitude?: number; accuracyMeters?: number }> =>
      new Promise((resolve) => {
        if (!navigator.geolocation) {
          setGpsStatus('GPS unavailable');
          setGpsOk(false);
          return resolve({});
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setGpsStatus(`GPS locked (±${Math.round(pos.coords.accuracy)}m)`);
            setGpsOk(true);
            resolve({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracyMeters: pos.coords.accuracy,
            });
          },
          () => {
            setGpsStatus('GPS permission denied');
            setGpsOk(false);
            resolve({});
          },
          { timeout: 4000 },
        );
      }),
    [],
  );

  useEffect(() => {
    fetchData();
    getCoords();
  }, [fetchData, getCoords]);

  const openPunch = records.find((r) => !r.checkOutTime);

  const handleCheckIn = async () => {
    if (submitting) return;
    if (!projectId) {
      setError('Please select a project site to check in.');
      return;
    }
    if (!checkInSelfieKey) {
      setError('Please capture and confirm your selfie before checking in.');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setLastCheckedOut(null);
    setSubmitting(true);
    try {
      const coords = await getCoords();
      const res = await fetch('/api/v1/attendance/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          projectId,
          shiftCode,
          selfieKey: checkInSelfieKey,
          ...coords,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || 'Check-in failed');
        return;
      }
      setCheckInSelfieKey(null);
      setCheckInSelfiePreview(null);
      setSuccessMsg('Checked in successfully.');
      await fetchData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckOut = async () => {
    if (submitting) return;
    if (!checkOutSelfieKey) {
      setShowCheckOutSelfie(true);
      setError('Please capture and confirm your check-out selfie.');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const coords = await getCoords();
      const res = await fetch('/api/v1/attendance/check-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ selfieKey: checkOutSelfieKey, ...coords }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || 'Check-out failed');
        return;
      }
      setShowCheckOutSelfie(false);
      setCheckOutSelfieKey(null);
      setCheckOutSelfiePreview(null);
      setLastCheckedOut(json.data);
      setSuccessMsg('Checked out successfully.');
      await fetchData();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 w-full min-w-0">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">My Site Attendance</h1>
        <p className="text-sm text-gray-500">Mobile-first selfie & GPS shift check-in / check-out.</p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700 border border-red-200">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800 border border-emerald-200">
          <CheckCircle2 className="h-5 w-5 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ${
                gpsOk === true
                  ? 'bg-emerald-50 text-emerald-700'
                  : gpsOk === false
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-gray-100 text-gray-600'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" /> {gpsStatus}
            </span>
            <button
              type="button"
              onClick={getCoords}
              className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-medium"
            >
              <RefreshCw className="h-3 w-3" /> Refresh GPS
            </button>
          </div>
          <span className="inline-flex items-center gap-1 text-gray-500">
            <Camera className="h-4 w-4 text-indigo-600" /> Selfie verification required
          </span>
        </div>

        {!openPunch ? (
          <div className="space-y-4">
            {lastCheckedOut && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-4 space-y-1 text-sm">
                <div className="font-semibold text-indigo-900">Status: ATTENDANCE COMPLETED</div>
                <div className="text-xs text-indigo-800">
                  {lastCheckedOut.project?.name ? `${lastCheckedOut.project.name} (${lastCheckedOut.shiftCode}) • ` : ''}
                  Check-in: {new Date(lastCheckedOut.checkInTime).toLocaleTimeString()} | Check-out:{' '}
                  {new Date(lastCheckedOut.checkOutTime).toLocaleTimeString()} | Total:{' '}
                  <span className="font-semibold">{Number(lastCheckedOut.workHours).toFixed(2)}h</span> (
                  {lastCheckedOut.status})
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                disabled={submitting}
                className="w-full rounded-lg border border-gray-300 p-2.5 text-sm"
              >
                <option value="">Select Assigned Site *</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.projectNumber})
                  </option>
                ))}
              </select>
              <select
                value={shiftCode}
                onChange={(e) => setShiftCode(e.target.value)}
                disabled={submitting}
                className="w-full rounded-lg border border-gray-300 p-2.5 text-sm"
              >
                <option value="GENERAL">General Shift</option>
                <option value="DAY">Day Shift</option>
                <option value="NIGHT">Night Shift</option>
                <option value="OVERTIME">Overtime</option>
              </select>
            </div>

            <SelfieCaptureBox
              label="Check-In Selfie (Required)"
              confirmedKey={checkInSelfieKey}
              confirmedPreview={checkInSelfiePreview}
              onConfirm={(key, preview) => {
                setCheckInSelfieKey(key);
                setCheckInSelfiePreview(preview);
                setError(null);
              }}
              onClear={() => {
                setCheckInSelfieKey(null);
                setCheckInSelfiePreview(null);
              }}
              disabled={submitting}
            />

            <button
              type="button"
              onClick={handleCheckIn}
              disabled={submitting || !checkInSelfieKey || !projectId}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" /> {submitting ? 'Checking In...' : 'Check In'}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg bg-emerald-50 p-4 border border-emerald-200">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-700">
                  Status: CHECKED IN
                </div>
                <div className="text-sm font-semibold text-emerald-900">
                  {openPunch.project?.name} ({openPunch.shiftCode})
                </div>
                <div className="text-xs text-emerald-800">
                  Checked in at {new Date(openPunch.checkInTime).toLocaleTimeString()} • GPS:{' '}
                  {openPunch.geofenceStatus}
                  {openPunch.checkInSelfieKey ? ' • Selfie captured' : ''}
                </div>
              </div>
              <div className="flex flex-col sm:items-end gap-2">
                {!showCheckOutSelfie && (
                  <button
                    type="button"
                    onClick={() => setShowCheckOutSelfie(true)}
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    <LogOut className="h-4 w-4" /> Check Out
                  </button>
                )}
              </div>
            </div>

            {showCheckOutSelfie && (
              <div className="space-y-3">
                <SelfieCaptureBox
                  label="Check-Out Selfie (Required)"
                  confirmedKey={checkOutSelfieKey}
                  confirmedPreview={checkOutSelfiePreview}
                  onConfirm={(key, preview) => {
                    setCheckOutSelfieKey(key);
                    setCheckOutSelfiePreview(preview);
                    setError(null);
                  }}
                  onClear={() => {
                    setCheckOutSelfieKey(null);
                    setCheckOutSelfiePreview(null);
                  }}
                  disabled={submitting}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCheckOut}
                    disabled={submitting || !checkOutSelfieKey}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    <LogOut className="h-4 w-4" /> {submitting ? 'Checking Out...' : 'Confirm Check Out'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCheckOutSelfie(false);
                      setCheckOutSelfieKey(null);
                      setCheckOutSelfiePreview(null);
                    }}
                    disabled={submitting}
                    className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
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
                <th className="px-6 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-500">
                    Loading attendance...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-500">
                    No attendance records yet.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id}>
                    <td className="px-6 py-4 text-gray-900">
                      {new Date(r.attendanceDate).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-gray-700">{r.project?.name}</td>
                    <td className="px-6 py-4 text-xs font-mono text-gray-600">
                      {r.shiftCode} #{r.shiftSequence}
                    </td>
                    <td className="px-6 py-4 text-xs text-gray-600">
                      {new Date(r.checkInTime).toLocaleTimeString()} —{' '}
                      {r.checkOutTime ? new Date(r.checkOutTime).toLocaleTimeString() : 'Pending'}
                    </td>
                    <td className="px-6 py-4 font-semibold text-gray-900">
                      {Number(r.workHours).toFixed(2)}h
                    </td>
                    <td className="px-6 py-4 text-xs font-semibold text-emerald-700">{r.status}</td>
                    <td className="px-6 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setViewingRecord(r)}
                        className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {viewingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <h3 className="text-lg font-semibold text-gray-900">Attendance Details</h3>
              <button
                type="button"
                onClick={() => setViewingRecord(null)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-xs text-gray-500">Project</div>
                <div className="font-medium text-gray-900">{viewingRecord.project?.name}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Date & Shift</div>
                <div className="font-medium text-gray-900">
                  {new Date(viewingRecord.attendanceDate).toLocaleDateString()} ({viewingRecord.shiftCode})
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Check In</div>
                <div className="font-medium text-gray-900">
                  {new Date(viewingRecord.checkInTime).toLocaleTimeString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Check Out</div>
                <div className="font-medium text-gray-900">
                  {viewingRecord.checkOutTime
                    ? new Date(viewingRecord.checkOutTime).toLocaleTimeString()
                    : 'Pending'}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-500">GPS Status</div>
                <div className="font-medium text-gray-900">{viewingRecord.geofenceStatus}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Hours / Status</div>
                <div className="font-medium text-gray-900">
                  {Number(viewingRecord.workHours).toFixed(2)}h ({viewingRecord.status})
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <div className="mb-1.5 text-xs font-semibold text-gray-700">Check-In Selfie</div>
                {viewingRecord.checkInSelfieKey ? (
                  <SelfieImage
                    src={`/api/v1/attendance/${viewingRecord.id}/selfie/in`}
                    alt="Check-in selfie"
                  />
                ) : (
                  <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-gray-300 text-xs text-gray-400">
                    No selfie recorded
                  </div>
                )}
              </div>
              <div>
                <div className="mb-1.5 text-xs font-semibold text-gray-700">Check-Out Selfie</div>
                {viewingRecord.checkOutSelfieKey ? (
                  <SelfieImage
                    src={`/api/v1/attendance/${viewingRecord.id}/selfie/out`}
                    alt="Check-out selfie"
                  />
                ) : (
                  <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-gray-300 text-xs text-gray-400">
                    No selfie recorded
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
