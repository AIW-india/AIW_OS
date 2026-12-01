import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  ShieldCheck,
  ShieldAlert,
  Star,
  Eye,
  EyeOff,
  Building2,
  Phone,
  Mail,
  CreditCard,
} from 'lucide-react';
import { type Vendor } from './procurement.types';

export const VendorDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [unmaskedBank, setUnmaskedBank] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchVendor();
  }, [id]);

  const fetchVendor = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/procurement/vendors/${id}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load vendor details');
      const json = await res.json();
      setVendor(json.data);
    } catch (err: any) {
      setError(err?.message || 'Error loading vendor');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyVendor = async () => {
    setActionLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/procurement/vendors/${id}/verify`, {
        method: 'POST',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Verification failed');
      await fetchVendor();
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleSensitiveBank = async () => {
    if (unmaskedBank) {
      setUnmaskedBank(null);
      return;
    }
    setError(null);
    try {
      const res = await fetch(`/api/v1/procurement/vendors/${id}/bank-details`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Access denied to sensitive bank details');
      setUnmaskedBank(json.data || []);
    } catch (err: any) {
      setError(err?.message);
    }
  };

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  if (!vendor) {
    return (
      <div className="p-8 text-center text-gray-500">
        <p>Vendor not found.</p>
        <Link to="/procurement/vendors" className="mt-4 text-indigo-600 underline">
          Back to Vendor Directory
        </Link>
      </div>
    );
  }

  const displayedBankDetails = unmaskedBank || vendor.bankDetails || [];

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/procurement/vendors"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Vendor Directory
        </Link>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Header Card */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-gray-900">{vendor.name}</h1>
              <span className="font-mono text-sm font-semibold text-indigo-600">
                {vendor.vendorNumber}
              </span>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  vendor.status === 'ACTIVE'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-700'
                }`}
              >
                {vendor.status}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-gray-600">
              <span className="inline-flex items-center gap-1">
                <Building2 className="h-4 w-4 text-gray-400" />
                {vendor.category.replace('_', ' ')}
              </span>
              <span className="inline-flex items-center gap-1">
                <Phone className="h-4 w-4 text-gray-400" />
                {vendor.primaryPhone}
              </span>
              {vendor.primaryEmail && (
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-4 w-4 text-gray-400" />
                  {vendor.primaryEmail}
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-amber-500 font-semibold">
                <Star className="h-4 w-4 fill-current" />
                {Number(vendor.rating).toFixed(1)}
              </span>
            </div>
          </div>

          {vendor.status !== 'ACTIVE' && (
            <button
              onClick={handleVerifyVendor}
              disabled={actionLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" />
              Verify & Activate Vendor
            </button>
          )}
        </div>
      </div>

      {/* Compliance & Bank Details Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-gray-900 mb-4">Tax & Commercial Terms</h2>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs font-semibold uppercase text-gray-500">GSTIN</dt>
              <dd className="mt-1 font-mono text-gray-900">{vendor.gstin || 'Not provided'}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase text-gray-500">PAN Number</dt>
              <dd className="mt-1 font-mono text-gray-900">{vendor.panNumber || 'Not provided'}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase text-gray-500">Credit Days</dt>
              <dd className="mt-1 text-gray-900">{vendor.creditDays} Days</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase text-gray-500">Odoo Partner ID</dt>
              <dd className="mt-1 font-mono text-gray-900">
                {vendor.odooPartnerId ? `#${vendor.odooPartnerId}` : 'Pending Sync'}
              </dd>
            </div>
          </dl>
        </div>

        {/* Sensitive Bank Details */}
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-gray-400" />
              <h2 className="text-base font-semibold text-gray-900">Bank Account Details</h2>
            </div>
            <button
              type="button"
              onClick={handleToggleSensitiveBank}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              {unmaskedBank ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Mask Details
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  Reveal Unmasked
                </>
              )}
            </button>
          </div>

          {displayedBankDetails.length === 0 ? (
            <p className="text-sm text-gray-500">No bank accounts registered for this vendor.</p>
          ) : (
            <div className="space-y-3">
              {displayedBankDetails.map((b: any) => (
                <div key={b.id} className="rounded-lg border border-gray-100 bg-gray-50 p-3 text-sm">
                  <div className="font-semibold text-gray-900">{b.bankName}</div>
                  <div className="mt-1 font-mono text-gray-700">A/C: {b.accountNumber}</div>
                  <div className="text-xs text-gray-500">
                    IFSC: {b.ifscCode} • Holder: {b.accountHolder}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
