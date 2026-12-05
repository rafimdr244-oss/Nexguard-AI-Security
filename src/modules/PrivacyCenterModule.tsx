import React, { useEffect, useState } from 'react';
import { Lock, ShieldAlert, CheckCircle2, AlertTriangle, Info, EyeOff } from 'lucide-react';
import { api } from '../lib/api';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import type { AppPermissionItem } from '../types';

interface PrivacyCenterModuleProps {
  onDataChange: () => void;
}

interface BrowserPermRow {
  name: string;
  state: string;
}

export const PrivacyCenterModule: React.FC<PrivacyCenterModuleProps> = ({ onDataChange }) => {
  const [apps, setApps] = useState<AppPermissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [browserPerms, setBrowserPerms] = useState<BrowserPermRow[]>([]);
  const [filter, setFilter] = useState<'All' | 'High' | 'Medium' | 'Low'>('All');

  const probeBrowserPermissions = async () => {
    const names = ['geolocation', 'notifications', 'camera', 'microphone'] as const;
    if (!navigator.permissions || typeof navigator.permissions.query !== 'function') {
      setBrowserPerms(names.map((n) => ({ name: n, state: 'Unsupported by browser' })));
      return;
    }

    const results: BrowserPermRow[] = [];
    for (const name of names) {
      try {
        const res = await navigator.permissions.query({ name: name as PermissionName });
        results.push({ name, state: res.state });
      } catch {
        results.push({ name, state: 'Not exposed' });
      }
    }
    setBrowserPerms(results);
  };

  useEffect(() => {
    const init = async () => {
      try {
        setLoading(true);
        const [res] = await Promise.all([api.getPrivacyPermissions(), probeBrowserPermissions()]);
        setApps(res.items);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, []);

  const handleToggle = async (
    app: AppPermissionItem,
    field: 'background_access' | 'tracking_blocked'
  ) => {
    const payload = { [field]: !app[field] };
    const res = await api.updateAppPermission(app.id, payload);
    setApps((prev) => prev.map((a) => (a.id === app.id ? res.item : a)));
    onDataChange();
  };

  if (loading) return <LoadingSkeleton rows={5} />;

  const highRiskCount = apps.filter((a) => a.risk_level === 'High').length;
  const blockedTrackers = apps.filter((a) => a.tracking_blocked).length;
  const privacyStatus = highRiskCount === 0 ? 'Hardened' : highRiskCount <= 2 ? 'Moderate Exposure' : 'Elevated Risk';
  const filteredApps = apps.filter((a) => (filter === 'All' ? true : a.risk_level === filter));

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-xl px-5 py-3.5 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
        <Info className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="font-semibold text-slate-900 dark:text-white">Browser Privacy Scope:</strong> Your browser permissions for this web app are queried live below via the Permissions API. Third-party mobile application profiles reflect paired-device audit policies persisted in SQLite.
        </p>
      </div>

      {/* Privacy Status Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Privacy Posture</span>
            <Lock className="w-4 h-4 text-cyan-500" />
          </div>
          <div className="mt-3 text-xl font-bold text-slate-900 dark:text-white">{privacyStatus}</div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {highRiskCount} high-risk app profiles detected
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Tracker Protection</span>
            <EyeOff className="w-4 h-4 text-violet-500" />
          </div>
          <div className="mt-3 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {blockedTrackers} / {apps.length}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Monitored apps with ad/analytics tracking blocked
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Live Browser Permissions</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
            {browserPerms.map((p) => (
              <div key={p.name} className="flex items-center justify-between">
                <span className="capitalize text-slate-600 dark:text-slate-400">{p.name}</span>
                <span className="font-mono text-[11px] text-slate-900 dark:text-white">{p.state}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Application Permission Audit Table */}
      <section className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Application Permission Controls</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Disable background access or block trackers to lower risk levels and improve your security score
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90">
            {(['All', 'High', 'Medium', 'Low'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  filter === tab
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 pr-4">Application</th>
                <th className="py-3 px-4">Requested Permissions</th>
                <th className="py-3 px-4">Risk Level</th>
                <th className="py-3 px-4 text-center">Background Access</th>
                <th className="py-3 pl-4 text-center">Block Trackers</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-sm">
              {filteredApps.map((app) => (
                <tr key={app.id} className="hover:bg-slate-100/50 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="py-3.5 pr-4">
                    <div className="font-semibold text-slate-900 dark:text-white">{app.app_name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {app.category} · Accessed {app.last_accessed}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 max-w-xs">
                    {app.permissions.join(' · ')}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold ${
                        app.risk_level === 'High'
                          ? 'text-rose-600 dark:text-rose-400'
                          : app.risk_level === 'Medium'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {app.risk_level === 'High' ? (
                        <ShieldAlert className="w-3.5 h-3.5" />
                      ) : app.risk_level === 'Medium' ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      {app.risk_level}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    <button
                      role="switch"
                      aria-checked={app.background_access}
                      onClick={() => handleToggle(app, 'background_access')}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        app.background_access ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          app.background_access ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </td>
                  <td className="py-3.5 pl-4 text-center">
                    <button
                      role="switch"
                      aria-checked={app.tracking_blocked}
                      onClick={() => handleToggle(app, 'tracking_blocked')}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        app.tracking_blocked ? 'bg-cyan-500' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          app.tracking_blocked ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
