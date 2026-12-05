import React from 'react';
import { Line } from 'react-chartjs-2';
import {
  ShieldCheck,
  ShieldAlert,
  Activity,
  HardDrive,
  Clock,
  ArrowUpRight,
  Zap,
  MessageSquareWarning,
  Bot,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { CircularGauge } from '../components/CircularGauge';
import { getChartColors } from '../lib/chartSetup';
import type { DashboardSummary, NavSection } from '../types';

interface DashboardModuleProps {
  data: DashboardSummary;
  isDark: boolean;
  onNavigate: (section: NavSection) => void;
  onQuickOptimize: () => Promise<void>;
  optimizing: boolean;
}

export const DashboardModule: React.FC<DashboardModuleProps> = ({
  data,
  isDark,
  onNavigate,
  onQuickOptimize,
  optimizing,
}) => {
  const colors = getChartColors(isDark);
  const latestHealth = data.healthHistory[data.healthHistory.length - 1];
  const stepGoal = Number(data.settings.daily_step_goal || 10000);
  const screenLimit = Number(data.settings.daily_screen_limit_min || 240);
  const storagePct = Math.round((data.device.storage_used_gb / data.device.storage_total_gb) * 100);
  const scoreAccent = data.security.score >= 85 ? 'cyan' : data.security.score >= 65 ? 'amber' : 'rose';

  const chartData = {
    labels: data.healthHistory.map((h) =>
      new Date(h.activity_date + 'T12:00:00').toLocaleDateString([], { weekday: 'short' })
    ),
    datasets: [
      {
        label: 'Daily Steps',
        data: data.healthHistory.map((h) => h.steps),
        borderColor: '#06B6D4',
        backgroundColor: isDark ? 'rgba(6, 182, 212, 0.14)' : 'rgba(6, 182, 212, 0.12)',
        fill: true,
        tension: 0.35,
        pointRadius: 3.5,
        pointBackgroundColor: '#06B6D4',
        pointBorderColor: isDark ? '#0B1222' : '#FFFFFF',
        pointBorderWidth: 2,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: colors.tooltipBg,
        titleColor: colors.tooltipTitle,
        bodyColor: colors.tooltipBody,
        borderColor: colors.tooltipBorder,
        borderWidth: 1,
        padding: 10,
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: colors.tick, font: { family: 'JetBrains Mono', size: 11 } },
      },
      y: {
        grid: { color: colors.grid },
        ticks: { color: colors.tick, font: { family: 'JetBrains Mono', size: 11 } },
      },
    },
  };

  return (
    <div className="space-y-6">
      {/* Primary Focal Anchor: Unified Security & System Health Overview */}
      <section className="glass-panel rounded-2xl p-6 lg:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="flex flex-col sm:flex-row sm:items-center gap-6">
            <CircularGauge
              value={data.security.score}
              max={100}
              size={144}
              strokeWidth={11}
              accent={scoreAccent}
              label="Security Score"
              displayValue={`${data.security.score}`}
              glow
            />
            <div className="space-y-2 max-w-xl">
              <p className="text-xs font-medium text-cyan-600 dark:text-cyan-400">
                {data.security.status} · {data.user.device_label}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Good overview, {data.user.name.split(' ')[0]}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {data.security.openAlertsCount > 0
                  ? `${data.security.openAlertsCount} open security alerts and ${data.security.highRiskAppsCount} high-risk app permission profiles need review. ${data.automationActiveCount} smart automations are running.`
                  : `All monitored security checks are clear. ${data.automationActiveCount} smart automations are active across battery, storage, and focus schedules.`}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span>Performance {data.device.performance_score}/100</span>
                <span aria-hidden="true">·</span>
                <span>Battery {data.device.battery_level}% {data.device.battery_charging ? '(Charging)' : ''}</span>
                <span aria-hidden="true">·</span>
                <span>RAM {data.device.ram_used_gb}/{data.device.ram_total_gb} GB</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap lg:flex-col items-stretch gap-2.5 shrink-0 lg:min-w-[205px]">
            <button
              onClick={() => onNavigate('security')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 transition-all shadow-sm whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4" />
              Open Security Center
            </button>
            <button
              onClick={onQuickOptimize}
              disabled={optimizing}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <Zap className="w-4 h-4 text-cyan-500" />
              {optimizing ? 'Optimizing...' : 'Optimize Memory'}
            </button>
            <button
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700/80 hover:border-cyan-500/50 transition-colors whitespace-nowrap"
            >
              <Bot className="w-4 h-4 text-violet-500" />
              Ask NEXA AI
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column Interactive KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          onClick={() => onNavigate('health')}
          className="glass-panel glass-panel-interactive text-left rounded-2xl p-5 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Daily Activity</span>
            <Activity className="w-4 h-4 text-cyan-500" />
          </div>
          <div className="mt-4">
            <div className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {(latestHealth?.steps ?? 0).toLocaleString()}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              Goal {stepGoal.toLocaleString()} steps · {latestHealth?.distance_km ?? 0} km
            </p>
          </div>
          <div className="mt-4 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-500"
              style={{ width: `${Math.min(100, Math.round(((latestHealth?.steps ?? 0) / stepGoal) * 100))}%` }}
            />
          </div>
        </button>

        <button
          onClick={() => onNavigate('device')}
          className="glass-panel glass-panel-interactive text-left rounded-2xl p-5 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Storage Capacity</span>
            <HardDrive className="w-4 h-4 text-blue-500" />
          </div>
          <div className="mt-4">
            <div className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {data.device.storage_used_gb.toFixed(1)} GB
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              of {data.device.storage_total_gb} GB used · {storagePct}% occupied
            </p>
          </div>
          <div className="mt-4 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full ${storagePct > 80 ? 'bg-amber-500' : 'bg-blue-500'}`}
              style={{ width: `${Math.min(100, storagePct)}%` }}
            />
          </div>
        </button>

        <button
          onClick={() => onNavigate('spam')}
          className="glass-panel glass-panel-interactive text-left rounded-2xl p-5 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Spam Shield</span>
            <MessageSquareWarning className="w-4 h-4 text-rose-500" />
          </div>
          <div className="mt-4">
            <div className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {data.security.dangerousScans} Threats
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {data.recentScans.length} recent scans saved in SQLite
            </p>
          </div>
          <div className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-cyan-600 dark:text-cyan-400">
            Scan message or URL
            <ArrowUpRight className="w-3.5 h-3.5" />
          </div>
        </button>

        <button
          onClick={() => onNavigate('wellbeing')}
          className="glass-panel glass-panel-interactive text-left rounded-2xl p-5 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Screen Time Today</span>
            <Clock className="w-4 h-4 text-violet-500" />
          </div>
          <div className="mt-4">
            <div className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {Math.floor(data.todayScreenMinutes / 60)}h {data.todayScreenMinutes % 60}m
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              Daily goal {Math.floor(screenLimit / 60)}h {screenLimit % 60}m · {data.todayScreenMinutes > screenLimit ? 'Over goal' : 'On track'}
            </p>
          </div>
          <div className="mt-4 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full ${data.todayScreenMinutes > screenLimit ? 'bg-amber-500' : 'bg-violet-500'}`}
              style={{ width: `${Math.min(100, Math.round((data.todayScreenMinutes / screenLimit) * 100))}%` }}
            />
          </div>
        </button>
      </section>

      {/* Balanced 2-Column Analytics & Recent Scans */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 glass-panel rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">7-Day Movement Trend</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Daily steps & active telemetry · Demo activity dataset
              </p>
            </div>
            <button
              onClick={() => onNavigate('health')}
              className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap shrink-0"
            >
              Full health report
            </button>
          </div>
          <div className="h-64 w-full flex-1">
            <Line data={chartData} options={chartOptions} />
          </div>
        </div>

        <div className="lg:col-span-5 glass-panel rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Recent Scam Shield Scans</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Latest SMS and URL inspections</p>
            </div>
            <button
              onClick={() => onNavigate('spam')}
              className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap shrink-0"
            >
              View all
            </button>
          </div>

          <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 flex-1">
            {data.recentScans.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                No scans recorded yet.
              </div>
            ) : (
              data.recentScans.map((scan) => (
                <div key={scan.id} className="py-3.5 first:pt-1 last:pb-0">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      {scan.classification === 'Dangerous' ? (
                        <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />
                      ) : scan.classification === 'Suspicious' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      )}
                      <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {scan.sender_or_source}
                      </span>
                    </div>
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                        scan.classification === 'Dangerous'
                          ? 'text-rose-600 dark:text-rose-400'
                          : scan.classification === 'Suspicious'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {scan.classification} · {scan.spam_score}%
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
                    {scan.content}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
