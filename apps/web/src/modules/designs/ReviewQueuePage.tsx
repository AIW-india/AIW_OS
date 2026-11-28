import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, User, Building } from 'lucide-react';
import { apiClient } from '@/lib/api/client';
import { LoadingSpinner } from '@/components/feedback/LoadingSpinner';

export function ReviewQueuePage() {
  const [packages, setPackages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadQueue() {
      try {
        setLoading(true);
        const res = await apiClient.get<any[]>('/designs?status=AWAITING_INTERNAL_REVIEW');
        setPackages(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        console.error('Failed to load review queue', err);
      } finally {
        setLoading(false);
      }
    }
    void loadQueue();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Internal Review Queue</h1>
        <p className="text-sm text-slate-500">
          Submitted deliverables awaiting Project Manager technical review or Owner final internal approval.
        </p>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading review queue..." />
      ) : packages.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900">Review Queue Clear</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
            All submitted design packages have been reviewed and decided upon.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {packages.map((pkg) => {
            const currentVer = pkg.versions?.[0];
            return (
              <div
                key={pkg.id}
                className="p-5 rounded-xl border border-slate-200 bg-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-indigo-200 transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                      {pkg.packageNumber}
                    </span>
                    <span className="font-bold text-slate-900 text-base">{pkg.title}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                      Awaiting Review
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 mt-2">
                    <span className="flex items-center gap-1 font-medium text-slate-700">
                      <Building className="h-3.5 w-3.5 text-slate-400" />
                      {pkg.project?.name}
                    </span>
                    <span className="flex items-center gap-1">
                      <User className="h-3.5 w-3.5 text-slate-400" />
                      Designer: {pkg.assignedDesigner?.name || 'Unassigned'}
                    </span>
                    {currentVer && (
                      <span className="font-semibold text-slate-800">
                        Submitted Revision: Version {currentVer.versionNumber} ({currentVer.title})
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <Link
                    to={`/designs/${pkg.id}`}
                    className="inline-flex items-center gap-1 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-sm font-semibold shadow-sm transition-colors"
                  >
                    Review Package <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
