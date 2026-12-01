import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle, AlertTriangle, ShieldAlert } from 'lucide-react';
import { type VendorInvoice } from './procurement.types';

export const InvoiceDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [invoice, setInvoice] = useState<VendorInvoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchInvoice();
  }, [id]);

  const fetchInvoice = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/procurement/invoices/${id}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load invoice details');
      setInvoice((await res.json()).data);
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setLoading(false);
    }
  };

  const handleApproveException = async () => {
    setActionLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/procurement/invoices/${id}/approve`, {
        method: 'POST',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to approve invoice');
      await fetchInvoice();
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="p-8 text-center text-gray-500">
        <p>Invoice not found.</p>
        <Link to="/procurement/invoices" className="mt-4 text-indigo-600 underline">
          Back to Invoices
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/procurement/invoices"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Invoices
        </Link>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold font-mono text-gray-900">
                {invoice.invoiceNumber}
              </h1>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  invoice.matchStatus === 'PERFECT_MATCH'
                    ? 'bg-emerald-50 text-emerald-700'
                    : invoice.matchStatus === 'VARIANCE_DETECTED'
                      ? 'bg-red-50 text-red-700'
                      : 'bg-amber-50 text-amber-700'
                }`}
              >
                {invoice.matchStatus.replace('_', ' ')}
              </span>
            </div>
            <p className="mt-1 text-sm text-gray-600">
              PO: <span className="font-mono font-semibold">{invoice.purchaseOrder?.poNumber}</span> •
              Vendor: <span className="font-semibold">{invoice.vendor?.name}</span> • Status:{' '}
              <span className="font-semibold">{invoice.status}</span>
            </p>
          </div>

          {invoice.matchStatus === 'VARIANCE_DETECTED' && (
            <button
              onClick={handleApproveException}
              disabled={actionLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50"
            >
              <CheckCircle className="h-4 w-4" />
              Approve Variance Exception
            </button>
          )}
        </div>

        {invoice.varianceNotes && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <AlertTriangle className="h-5 w-5 flex-shrink-0 text-red-600" />
            <div>
              <div className="font-semibold">3-Way Match Discrepancies Detected</div>
              <div className="mt-1">{invoice.varianceNotes}</div>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-gray-900 mb-4">Financial Breakdown</h2>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-sm">
          <div>
            <dt className="text-xs font-semibold uppercase text-gray-500">Total Billed</dt>
            <dd className="mt-1 font-bold text-gray-900">
              ₹{Number(invoice.totalAmount).toLocaleString('en-IN')}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase text-gray-500">Retention Deduction</dt>
            <dd className="mt-1 font-semibold text-amber-700">
              - ₹{Number(invoice.retentionDeduction).toLocaleString('en-IN')}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase text-gray-500">Net Payable</dt>
            <dd className="mt-1 font-bold text-indigo-600">
              ₹{Number(invoice.netPayableAmount).toLocaleString('en-IN')}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase text-gray-500">Paid Amount</dt>
            <dd className="mt-1 font-bold text-emerald-700">
              ₹{Number(invoice.paidAmount).toLocaleString('en-IN')}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
};
