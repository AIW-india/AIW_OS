import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Palette,
  FileCheck2,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Plus,
  ArrowRight,
  FolderOpen,
  Calendar,
  Layers,
} from 'lucide-react';
import { apiClient } from '@/lib/api/client';
import { LoadingSpinner } from '@/components/feedback/LoadingSpinner';
import { useAuth } from '@/lib/auth/AuthContext';

interface DashboardMetrics {
  totalActive: number;
  awaitingInternalReview: number;
  awaitingOwnerApproval: number;
  awaitingClientApproval: number;
  revisionRequested: number;
  approved: number;
  overdueDeliverables: number;
}

interface RecentActivity {
  id: string;
  action: string;
  description: string;
  createdAt: string;
  actor?: { id: string; name: string };
  designPackage?: { id: string; packageNumber: string; title: string };
}

export function DesignsDashboardPage() {
  const { hasPermission } = useAuth();
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [activities, setActivities] = useState<RecentActivity[]>([]);
  const [loading, setLoading] = useState(true);

  const canCreate = hasPermission('designs.create');

  useEffect(() => {
    async function loadMetrics() {
      try {
        setLoading(true);
        const res = await apiClient.get<{
          metrics: DashboardMetrics;
          recentActivities: RecentActivity[];
        }>('/designs/dashboard/metrics');
        setMetrics(res.data.metrics);
        setActivities(res.data.recentActivities);
      } catch (err) {
        console.error('Failed to load design dashboard metrics', err);
      } finally {
        setLoading(false);
      }
    }
    void loadMetrics();
  }, []);

  if (loading || !metrics) {
    return <LoadingSpinner label="Loading Design Management metrics..." />;
  }

  const metricCards = [
    {
      title: 'Active Design Packages',
      value: metrics.totalActive,
      icon: Palette,
      color: 'text-indigo-600 bg-indigo-50 border-indigo-200',
    },
    {
      title: 'Awaiting Internal Review',
      value: metrics.awaitingInternalReview,
      icon: Clock,
      color: 'text-amber-600 bg-amber-50 border-amber-200',
    },
    {
      title: 'Awaiting Owner Approval',
      value: metrics.awaitingOwnerApproval,
      icon: FileCheck2,
      color: 'text-purple-600 bg-purple-50 border-purple-200',
    },
    {
      title: 'Awaiting Client Sign-off',
      value: metrics.awaitingClientApproval,
      icon: Layers,
      color: 'text-blue-600 bg-blue-50 border-blue-200',
    },
    {
      title: 'Revision Requests',
      value: metrics.revisionRequested,
      icon: AlertTriangle,
      color: 'text-rose-600 bg-rose-50 border-rose-200',
    },
    {
      title: 'Approved Deliverables',
      value: metrics.approved,
      icon: CheckCircle2,
      color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
    },
    {
      title: 'Overdue Deliverables',
      value: metrics.overdueDeliverables,
      icon: Calendar,
      color: 'text-red-700 bg-red-50 border-red-200',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Design Management</h1>
          <p className="text-sm text-slate-500">
            Lifecycle monitoring from architectural layouts and 3D renders to owner and client approvals.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/designs/list"
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-md text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 transition-colors"
          >
            <FolderOpen className="h-4 w-4" />
            Design Packages
          </Link>
          {canCreate && (
            <Link
              to="/designs/create"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-md shadow-sm transition-colors"
            >
              <Plus className="h-4 w-4" />
              New Design Package
            </Link>
          )}
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metricCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div
              key={idx}
              className={`p-4 rounded-xl border bg-white shadow-sm flex items-center justify-between transition-all hover:shadow-md`}
            >
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
                  {card.title}
                </span>
                <span className="text-2xl font-bold text-slate-900 mt-1 block">
                  {card.value}
                </span>
              </div>
              <div className={`p-3 rounded-lg border ${card.color}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Content Layout: Quick Navigation & Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Quick Nav Cards */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
              Quick Portals
            </h2>
            <div className="space-y-2">
              <Link
                to="/designs/review-queue"
                className="flex items-center justify-between p-3 rounded-lg border border-slate-100 hover:border-indigo-200 hover:bg-indigo-50/40 transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded bg-amber-50 text-amber-600">
                    <Clock className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-800 group-hover:text-indigo-600">
                      Internal Review Queue
                    </div>
                    <div className="text-xs text-slate-500">PM and Owner technical checks</div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-indigo-600 transition-transform group-hover:translate-x-0.5" />
              </Link>

              <Link
                to="/designs/list"
                className="flex items-center justify-between p-3 rounded-lg border border-slate-100 hover:border-indigo-200 hover:bg-indigo-50/40 transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded bg-indigo-50 text-indigo-600">
                    <FolderOpen className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-800 group-hover:text-indigo-600">
                      Drawing & Design Library
                    </div>
                    <div className="text-xs text-slate-500">Package directory and versions</div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-indigo-600 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Recent Activity Timeline */}
        <div className="lg:col-span-2">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
              Recent Design Activities
            </h2>
            {activities.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">
                No recent design activity recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {activities.map((act) => (
                  <div key={act.id} className="py-3 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-slate-800">
                        {act.description}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500">
                        {act.actor && <span>by {act.actor.name}</span>}
                        {act.designPackage && (
                          <Link
                            to={`/designs/${act.designPackage.id}`}
                            className="text-indigo-600 hover:underline font-medium"
                          >
                            {act.designPackage.packageNumber}
                          </Link>
                        )}
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-400 whitespace-nowrap">
                      {new Date(act.createdAt).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
