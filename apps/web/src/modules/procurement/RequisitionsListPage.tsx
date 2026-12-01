import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ExternalLink, AlertTriangle } from 'lucide-react';
import { type PurchaseRequisition } from './procurement.types';

export const RequisitionsListPage: React.FC = () => {
  const [requisitions, setRequisitions] = useState<PurchaseRequisition[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    fetchRequisitions();
  }, [statusFilter]);

  const fetchRequisitions = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.append('status', statusFilter);

      const res = await fetch(`/api/v1/procurement/requisitions?${params.toString()}`, {
        credentials: 'include',
      });
      if (res.ok) {
        const json = await res.json();
        setRequisitions(json.data || []);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Material Requisitions (PR)</h1>
          <p className="text-sm text-gray-500">
            Site material demands, BOQ budget overrun alerts, and approval routing.
          </p>
        </div>
        <Link
          to="/procurement/requisitions/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Raise Requisition
        </Link>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-gray-500 uppercase">Filter Status:</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Requisitions</option>
            <option value="DRAFT">Draft</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>
      </div>

      {/* Requisitions Table */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-6 py-3">PR Number</th>
                <th className="px-6 py-3">Title</th>
                <th className="px-6 py-3">Project</th>
                <th className="px-6 py-3">Priority</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Required By</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-500">
                    Loading requisitions...
                  </td>
                </tr>
              ) : requisitions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-500">
                    No material requisitions found.
                  </td>
                </tr>
              ) : (
                requisitions.map((pr) => (
                  <tr key={pr.id} className="hover:bg-gray-50">
                    <td className="whitespace-nowrap px-6 py-4 font-mono font-medium text-indigo-600">
                      {pr.requisitionNumber}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-gray-900 flex items-center gap-2">
                        {pr.title}
                        {pr.isBudgetOverrun && (
                          <span
                            title="Exceeds BOQ Budget"
                            className="inline-flex items-center gap-1 rounded bg-red-50 px-1.5 py-0.5 text-xs font-medium text-red-700"
                          >
                            <AlertTriangle className="h-3 w-3" />
                            Overrun
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-gray-700">
                      {pr.project?.name || '—'}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                          pr.priority === 'URGENT'
                            ? 'bg-red-50 text-red-700'
                            : pr.priority === 'HIGH'
                              ? 'bg-orange-50 text-orange-700'
                              : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {pr.priority}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          pr.status === 'APPROVED'
                            ? 'bg-emerald-50 text-emerald-700'
                            : pr.status === 'SUBMITTED'
                              ? 'bg-amber-50 text-amber-700'
                              : pr.status === 'REJECTED'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {pr.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-gray-500">
                      {new Date(pr.requiredByDate).toLocaleDateString()}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-right">
                      <Link
                        to={`/procurement/requisitions/${pr.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-900"
                      >
                        <span>View</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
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
