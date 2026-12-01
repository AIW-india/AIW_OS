import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ExternalLink } from 'lucide-react';
import { type VendorInvoice } from './procurement.types';

export const InvoicesListPage: React.FC = () => {
  const [invoices, setInvoices] = useState<VendorInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [matchFilter, setMatchFilter] = useState('');

  useEffect(() => {
    fetchInvoices();
  }, [matchFilter]);

  const fetchInvoices = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (matchFilter) params.append('matchStatus', matchFilter);
      const res = await fetch(`/api/v1/procurement/invoices?${params.toString()}`, {
        credentials: 'include',
      });
      if (res.ok) {
        setInvoices((await res.json()).data || []);
      }
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(val || 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            Vendor Invoices & 3-Way Matching
          </h1>
          <p className="text-sm text-gray-500">
            Tax invoice entry, automated PO vs. GRN vs. Invoice matching, and variance approvals.
          </p>
        </div>
        <Link
          to="/procurement/invoices/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Record Vendor Invoice
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <span className="text-xs font-semibold uppercase text-gray-500">3-Way Match Status:</span>
        <select
          value={matchFilter}
          onChange={(e) => setMatchFilter(e.target.value)}
          className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700"
        >
          <option value="">All Invoices</option>
          <option value="PERFECT_MATCH">Perfect Match</option>
          <option value="VARIANCE_DETECTED">Variance Detected</option>
          <option value="EXCEPTION_APPROVED">Exception Approved</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
              <tr>
                <th className="px-6 py-3">Invoice No</th>
                <th className="px-6 py-3">PO Number</th>
                <th className="px-6 py-3">Vendor</th>
                <th className="px-6 py-3">3-Way Match</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Net Payable</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-500">
                    Loading invoices...
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-500">
                    No vendor invoices found.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-gray-50">
                    <td className="whitespace-nowrap px-6 py-4 font-mono font-medium text-indigo-600">
                      {inv.invoiceNumber}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 font-mono text-gray-700">
                      {inv.purchaseOrder?.poNumber || '—'}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-gray-700">
                      {inv.vendor?.name || '—'}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          inv.matchStatus === 'PERFECT_MATCH'
                            ? 'bg-emerald-50 text-emerald-700'
                            : inv.matchStatus === 'VARIANCE_DETECTED'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {inv.matchStatus.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-xs font-semibold text-gray-700">
                      {inv.status}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 font-semibold text-gray-900">
                      {formatCurrency(Number(inv.netPayableAmount))}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-right">
                      <Link
                        to={`/procurement/invoices/${inv.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-900"
                      >
                        <span>Inspect Match</span>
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
