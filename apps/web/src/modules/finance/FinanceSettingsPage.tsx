import React, { useState, useEffect } from 'react';
import { Save, ShieldAlert } from 'lucide-react';

export const FinanceSettingsPage: React.FC = () => {
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/finance/config', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load financial settings');
      setConfig((await res.json()).data);
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await fetch('/api/v1/finance/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          financialYearStartMonth: Number(config.financialYearStartMonth),
          defaultCurrency: config.defaultCurrency,
          gstin: config.gstin || null,
          defaultGstRate: Number(config.defaultGstRate),
          invoicePrefix: config.invoicePrefix,
          paymentPrefix: config.paymentPrefix,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to save settings');
      setConfig(json.data);
      setSavedMsg('Financial settings saved.');
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setSaving(false);
    }
  };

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
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">Financial Settings</h1>
        <p className="text-sm text-gray-500">Organisation FY, GST, currency, and numbering defaults.</p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <ShieldAlert className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {savedMsg && <div className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-700">{savedMsg}</div>}

      {config && (
        <form onSubmit={handleSave} className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">FY Start Month</label>
              <input type="number" min="1" max="12" value={config.financialYearStartMonth} onChange={(e) => setConfig({ ...config, financialYearStartMonth: e.target.value })} className="w-full rounded-lg border border-gray-300 p-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">Default Currency</label>
              <input type="text" value={config.defaultCurrency} onChange={(e) => setConfig({ ...config, defaultCurrency: e.target.value })} className="w-full rounded-lg border border-gray-300 p-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">Default GST %</label>
              <input type="number" step="0.1" value={config.defaultGstRate} onChange={(e) => setConfig({ ...config, defaultGstRate: e.target.value })} className="w-full rounded-lg border border-gray-300 p-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">Organisation GSTIN</label>
              <input type="text" value={config.gstin || ''} onChange={(e) => setConfig({ ...config, gstin: e.target.value })} className="w-full rounded-lg border border-gray-300 p-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">Invoice Prefix</label>
              <input type="text" value={config.invoicePrefix} onChange={(e) => setConfig({ ...config, invoicePrefix: e.target.value })} className="w-full rounded-lg border border-gray-300 p-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-600 mb-1">Payment Prefix</label>
              <input type="text" value={config.paymentPrefix} onChange={(e) => setConfig({ ...config, paymentPrefix: e.target.value })} className="w-full rounded-lg border border-gray-300 p-2 text-sm" />
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
              <Save className="h-4 w-4" /> Save Settings
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
