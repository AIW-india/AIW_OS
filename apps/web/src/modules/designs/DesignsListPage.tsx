import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Palette,
  Search,
  Filter,
  Plus,
  ArrowRight,
  User,
  Building,
  CheckCircle2,
  Clock,
  Layers,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { apiClient } from '@/lib/api/client';
import { LoadingSpinner } from '@/components/feedback/LoadingSpinner';
import { useAuth } from '@/lib/auth/AuthContext';

export function DesignsListPage() {
  const { hasPermission } = useAuth();
  const [packages, setPackages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [packageToDelete, setPackageToDelete] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const canCreate = hasPermission('designs.create');
  const canDelete = hasPermission('designs.delete');

  const loadPackages = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (categoryFilter) params.append('category', categoryFilter);
      if (statusFilter) params.append('status', statusFilter);

      const res = await apiClient.get<any[]>(`/designs?${params.toString()}`);
      setPackages(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Failed to load designs list', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPackages();
    }, 200);
    return () => clearTimeout(timer);
  }, [search, categoryFilter, statusFilter]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'CLIENT_APPROVED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
            <CheckCircle2 className="h-3 w-3" /> Client Approved
          </span>
        );
      case 'INTERNALLY_APPROVED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
            <CheckCircle2 className="h-3 w-3" /> Internally Approved
          </span>
        );
      case 'AWAITING_CLIENT_APPROVAL':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
            <Layers className="h-3 w-3" /> Awaiting Client Sign-off
          </span>
        );
      case 'AWAITING_INTERNAL_REVIEW':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
            <Clock className="h-3 w-3" /> Awaiting Review
          </span>
        );
      case 'REVISION_REQUESTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-100 text-rose-800">
            Revision Requested
          </span>
        );
      case 'CLIENT_REJECTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
            Client Rejected
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-800">
            {status}
          </span>
        );
    }
  };

  const handleDelete = async () => {
    if (!packageToDelete) return;
    try {
      setDeleting(true);
      setDeleteError(null);
      await apiClient.delete(`/designs/${packageToDelete.id}`);
      setPackageToDelete(null);
      await loadPackages();
    } catch (err: any) {
      setDeleteError(err?.message || 'Failed to delete design package.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Design Packages</h1>
          <p className="text-sm text-slate-500">
            Manage drawings, 3D visualizations, layout blueprints and revisions across all projects.
          </p>
        </div>
        {canCreate && (
          <Link
            to="/designs/create"
            className="inline-flex items-center justify-center whitespace-nowrap shrink-0 gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-md shadow-sm transition-colors"
          >
            <Plus className="h-4 w-4" />
            New Design Package
          </Link>
        )}
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by package #, title or requirements..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <Filter className="h-4 w-4 text-slate-400 shrink-0" />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="border border-slate-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Categories</option>
            <option value="ARCHITECTURAL">Architectural</option>
            <option value="INTERIOR">Interior Design</option>
            <option value="FLOOR_PLANS">Floor Plans</option>
            <option value="ELECTRICAL">Electrical Layouts</option>
            <option value="PLUMBING">Plumbing Layouts</option>
            <option value="CEILING">Ceiling Plans</option>
            <option value="ELEVATIONS">Elevations</option>
            <option value="SECTIONS">Sections</option>
            <option value="FURNITURE">Furniture Layouts</option>
            <option value="MATERIAL_FINISH">Material & Finish</option>
            <option value="VISUALISATIONS_3D">3D Visualisations</option>
            <option value="CONSTRUCTION_DRAWINGS">Construction Drawings</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-slate-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="AWAITING_INTERNAL_REVIEW">Awaiting Review</option>
            <option value="INTERNALLY_APPROVED">Internally Approved</option>
            <option value="AWAITING_CLIENT_APPROVAL">Awaiting Client</option>
            <option value="CLIENT_APPROVED">Client Approved</option>
            <option value="REVISION_REQUESTED">Revision Requested</option>
          </select>
        </div>
      </div>

      {/* Directory Table / Cards */}
      {loading ? (
        <LoadingSpinner label="Loading design packages..." />
      ) : packages.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Palette className="h-10 w-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900">No Design Packages Found</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
            Get started by creating your first design deliverable package linked to an active project.
          </p>
          {canCreate && (
            <Link
              to="/designs/create"
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-md shadow-sm transition-colors"
            >
              <Plus className="h-4 w-4" />
              Create Package
            </Link>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs font-semibold uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3.5">Package</th>
                <th className="px-4 py-3.5">Linked Project</th>
                <th className="px-4 py-3.5">Category</th>
                <th className="px-4 py-3.5">Assigned Designer</th>
                <th className="px-4 py-3.5">Current Version</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {packages.map((pkg) => {
                const currentVer = pkg.versions?.[0];
                return (
                  <tr key={pkg.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3.5">
                      <Link
                        to={`/designs/${pkg.id}`}
                        className="font-bold text-indigo-600 hover:text-indigo-800"
                      >
                        {pkg.packageNumber}
                      </Link>
                      <div className="text-slate-900 font-medium">{pkg.title}</div>
                      {pkg.isExecutionReady && (
                        <span className="inline-block mt-0.5 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 bg-emerald-50 text-emerald-700 rounded border border-emerald-200">
                          Execution Ready
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      <div className="flex items-center gap-1 font-medium text-slate-800">
                        <Building className="h-3.5 w-3.5 text-slate-400" />
                        {pkg.project?.name || 'Unassigned'}
                      </div>
                      <div className="text-xs text-slate-400 font-mono">
                        {pkg.project?.projectNumber}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="px-2 py-0.5 text-xs rounded bg-slate-100 text-slate-700 font-medium">
                        {pkg.category.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {pkg.assignedDesigner ? (
                        <div className="flex items-center gap-1.5">
                          <User className="h-3.5 w-3.5 text-slate-400" />
                          <span>{pkg.assignedDesigner.name}</span>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {currentVer ? (
                        <span className="font-semibold text-slate-800">
                          V{currentVer.versionNumber}
                        </span>
                      ) : (
                        <span className="text-slate-400">None</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {getStatusBadge(pkg.status)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-3">
                        <Link
                          to={`/designs/${pkg.id}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                        >
                          Workspace <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                        {canDelete && (
                          <button
                            onClick={() => setPackageToDelete(pkg)}
                            className="text-slate-400 hover:text-rose-600 transition-colors p-1"
                            title="Delete Design Package"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {packageToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center gap-3 text-rose-600 mb-3">
              <div className="p-2 bg-rose-50 rounded-full">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-bold text-lg text-slate-900">Delete Design Package?</h3>
                <p className="text-xs text-slate-500">This action cannot be undone.</p>
              </div>
            </div>

            <p className="text-sm text-slate-600 mt-2">
              Are you sure you want to delete{' '}
              <strong className="text-slate-900">
                {packageToDelete.packageNumber} — {packageToDelete.title}
              </strong>
              ? All versions, drawing files, comments, and review logs associated with this package will be permanently removed.
            </p>

            {deleteError && (
              <div className="mt-3 p-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded">
                {deleteError}
              </div>
            )}

            <div className="flex justify-end gap-2 mt-6 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setPackageToDelete(null);
                  setDeleteError(null);
                }}
                className="px-3 py-1.5 border border-slate-300 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-md text-xs font-semibold"
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
