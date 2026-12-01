import React, { useState, useEffect } from 'react';
import { Info, ShieldAlert } from 'lucide-react';

export const CashFlowPage: React.FC = () => {
  const [forecast, setForecast] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchForecast();
  }, []);

  const fetchForecast = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/finance/cash-flow/forecast', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load cash flow forecast');
      setForecast((await res.json()).data);
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setLoading(false);
    }
  };

  const fmt = (v: number) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">Cash Flow Forecast</h1>
        <p className="text-sm text-gray-500">Projected receivables inflows vs. operational outflows.</p>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
        <Info className="h-5 w-5 flex-shrink-0 text-blue-600" />
        <span>
          This is a management projection based on unpaid issued invoices and pending obligations. It does not represent live bank balances.
        </span>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase text-gray-500">Expected Inflows</div>
          <div className="mt-2 text-2xl font-bold text-emerald-700">{fmt(forecast?.expectedInflows)}</div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase text-gray-500">Expected Outflows</div>
          <div className="mt-2 text-2xl font-bold text-red-600">{fmt(forecast?.expectedOutflows)}</div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase text-gray-500">Net Projected Cash Flow</div>
          <div className="mt-2 text-2xl font-bold text-indigo-600">{fmt(forecast?.netProjectedCashFlow)}</div>
        </div>
      </div>
    </div>
  );
};
