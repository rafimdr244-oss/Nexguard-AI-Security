import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Trash2,
  ArrowRight,
  Link2,
  Loader2,
} from 'lucide-react';
import { api } from '../lib/api';
import { CircularGauge } from '../components/CircularGauge';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import type { NavSection, SecurityOverview } from '../types';

interface SecurityCenterModuleProps {
  onNavigate: (section: NavSection) => void;
  onDataChange: () => void;
}

export const SecurityCenterModule: React.FC<SecurityCenterModuleProps> = ({
  onNavigate,
  onDataChange,
}) => {
  const [overview, setOverview] = useState<SecurityOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [lastScanned, setLastScanned] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [quickUrl, setQuickUrl] = useState('');
  const [urlResult, setUrlResult] = useState<string | null>(null);
  const [checkingUrl, setCheckingUrl] = useState(false);

  const loadOverview = async () => {
    try {
      setLoading(true);
      const data = await api.getSecurityOverview();
      setOverview(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleFullScan = async () => {
    setScanning(true);
    try {
      const res = await api.runSecurityScan();
      setOverview(res);
      setLastScanned(new Date(res.scannedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      onDataChange();
    } finally {
      setScanning(false);
    }
  };

  const handleToggleAlert = async (id: number, currentStatus: 'open' | 'resolved') => {
    const nextStatus = currentStatus === 'open' ? 'resolved' : 'open';
    const updated = await api.updateSecurityAlert(id, nextStatus);
    setOverview(updated);
    onDataChange();
  };

  const handleDeleteAlert = async (id: number) => {
    const updated = await api.deleteSecurityAlert(id);
    setOverview(updated);
    onDataChange();
  };

  const handleQuickUrlCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickUrl.trim()) return;
    setCheckingUrl(true);
    setUrlResult(null);
    try {
      const res = await api.scanUrl({ url: quickUrl.trim() });
      setUrlResult(`${res.item.classification} (${res.item.spam_score}% risk) — ${res.item.explanation}`);
      onDataChange();
    } catch (err: any) {
      setUrlResult(err.message);
    } finally {
      setCheckingUrl(false);
    }
  };

  if (loading || !overview) return <LoadingSkeleton rows={4} />;

  const scoreAccent = overview.score >= 85 ? 'cyan' : overview.score >= 65 ? 'amber' : 'rose';
  const filteredAlerts = overview.alerts.filter((a) => (filter === 'all' ? true : a.status === filter));

  return (
    <div className="space-y-6">
      {/* Top Security Posture Anchor */}
      <section className="glass-panel rounded-2xl p-6 lg:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="flex flex-col sm:flex-row sm:items-center gap-6">
            <CircularGauge
              value={overview.score}
              max={100}
              size={148}
              strokeWidth={11}
              accent={scoreAccent}
              label="Security Score"
              displayValue={`${overview.score}`}
              glow
            />
            <div className="space-y-2 max-w-xl">
              <p className="text-xs font-medium text-cyan-600 dark:text-cyan-400">
                {overview.status} {lastScanned ? `· Last audited ${lastScanned}` : '· Live posture evaluation'}
              </p>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                AI Security Command Center
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Aggregates suspicious activity alerts, flagged SMS/URL phishing scans, and elevated app permissions into a real-time device risk score.
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span>{overview.openAlertsCount} open alerts</span>
                <span aria-hidden="true">·</span>
                <span>{overview.highRiskAppsCount} high-risk app profiles</span>
                <span aria-hidden="true">·</span>
                <span>{overview.dangerousScans} dangerous scans logged</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap lg:flex-col gap-2.5 shrink-0">
            <button
              onClick={handleFullScan}
              disabled={scanning}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-60 transition-all shadow-sm whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
              {scanning ? 'Auditing Device...' : 'Run Security Audit'}
            </button>
            <button
              onClick={() => onNavigate('privacy')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-cyan-500/50 transition-colors whitespace-nowrap"
            >
              Audit App Permissions
            </button>
          </div>
        </div>
      </section>

      {/* Recommendations + Quick Unsafe URL Check */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Smart Security Recommendations</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Prioritized actions to strengthen your personal security score
            </p>
          </div>

          <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
            {overview.recommendations.map((rec) => (
              <div key={rec.id} className="py-3.5 first:pt-1 last:pb-0 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-medium text-slate-900 dark:text-white">{rec.title}</div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{rec.description}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {rec.impact}
                  </span>
                  <button
                    onClick={() => onNavigate(rec.module)}
                    aria-label={`Open ${rec.module}`}
                    className="p-2 rounded-lg text-slate-500 hover:text-cyan-500 hover:bg-cyan-500/10 transition-colors"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 glass-panel rounded-2xl p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Instant Unsafe URL Check</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Inspect any link statically for typosquatting or credential phishing before opening
            </p>
          </div>

          <form onSubmit={handleQuickUrlCheck} className="space-y-3">
            <div className="relative">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={quickUrl}
                onChange={(e) => setQuickUrl(e.target.value)}
                placeholder="https://login-check-example.xyz"
                className="w-full font-mono pl-10 pr-3.5 py-2.5 text-xs rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
            <button
              type="submit"
              disabled={checkingUrl}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white bg-slate-900 dark:bg-cyan-600 hover:bg-slate-800 dark:hover:bg-cyan-500 disabled:opacity-60 transition-colors"
            >
              {checkingUrl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              {checkingUrl ? 'Checking URL...' : 'Inspect Link Safety'}
            </button>
          </form>

          {urlResult && (
            <div className="rounded-xl px-3.5 py-3 text-xs bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 leading-relaxed">
              {urlResult}
            </div>
          )}
        </div>
      </section>

      {/* Suspicious Activity Alerts & History */}
      <section className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Security Alerts & Activity History</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Resolving alerts immediately updates your live security score
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90">
            {(['all', 'open', 'resolved'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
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

        <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
          {filteredAlerts.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No security alerts in this view.
            </div>
          ) : (
            filteredAlerts.map((alert) => (
              <div key={alert.id} className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  {alert.status === 'resolved' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  ) : alert.severity === 'Critical' || alert.severity === 'High' ? (
                    <ShieldAlert className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {alert.title}
                      </span>
                      <span
                        className={`text-xs font-mono font-medium ${
                          alert.status === 'resolved'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : alert.severity === 'Critical' || alert.severity === 'High'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {alert.severity} · {alert.status === 'resolved' ? 'Resolved' : 'Open'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{alert.description}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Recommendation: {alert.recommendation}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 sm:pl-4">
                  <button
                    onClick={() => handleToggleAlert(alert.id, alert.status)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      alert.status === 'open'
                        ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/25'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {alert.status === 'open' ? 'Mark Resolved' : 'Reopen'}
                  </button>
                  <button
                    onClick={() => handleDeleteAlert(alert.id)}
                    aria-label="Delete alert"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
