import React, { useEffect, useState } from 'react';
import { Doughnut } from 'react-chartjs-2';
import {
  Cpu,
  HardDrive,
  BatteryCharging,
  Battery,
  Zap,
  Trash2,
  RefreshCw,
  Info,
  CheckCircle2,
  Thermometer,
} from 'lucide-react';
import { api } from '../lib/api';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { getChartColors } from '../lib/chartSetup';
import type { DeviceInfo, StorageFileItem } from '../types';

interface DeviceManagerModuleProps {
  isDark: boolean;
  onDataChange: () => void;
}

interface BrowserHardwareSnapshot {
  cores: number | null;
  deviceMemoryGb: number | null;
  batteryLevel: number | null;
  batteryCharging: boolean | null;
  browserStorageUsageMb: number | null;
  browserStorageQuotaGb: number | null;
  platform: string;
  online: boolean;
  connectionType: string;
  screenRes: string;
}

export const DeviceManagerModule: React.FC<DeviceManagerModuleProps> = ({ isDark, onDataChange }) => {
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [files, setFiles] = useState<StorageFileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [optimizing, setOptimizing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [browserHw, setBrowserHw] = useState<BrowserHardwareSnapshot>({
    cores: null,
    deviceMemoryGb: null,
    batteryLevel: null,
    batteryCharging: null,
    browserStorageUsageMb: null,
    browserStorageQuotaGb: null,
    platform: 'Web Browser',
    online: true,
    connectionType: 'Unknown',
    screenRes: '--',
  });

  const probeBrowserApis = async () => {
    const nav = navigator as any;
    const snap: BrowserHardwareSnapshot = {
      cores: typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : null,
      deviceMemoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
      batteryLevel: null,
      batteryCharging: null,
      browserStorageUsageMb: null,
      browserStorageQuotaGb: null,
      platform: nav.userAgentData?.platform || navigator.platform || 'Web Client',
      online: navigator.onLine,
      connectionType: nav.connection?.effectiveType ? String(nav.connection.effectiveType).toUpperCase() : 'Standard',
      screenRes: `${window.screen.width} × ${window.screen.height}`,
    };

    if (typeof nav.getBattery === 'function') {
      try {
        const bat = await nav.getBattery();
        snap.batteryLevel = Math.round(bat.level * 100);
        snap.batteryCharging = Boolean(bat.charging);
      } catch {
        // Unsupported or blocked by permissions policy
      }
    }

    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      try {
        const est = await navigator.storage.estimate();
        if (typeof est.usage === 'number') snap.browserStorageUsageMb = Number((est.usage / (1024 * 1024)).toFixed(1));
        if (typeof est.quota === 'number') snap.browserStorageQuotaGb = Number((est.quota / (1024 * 1024 * 1024)).toFixed(1));
      } catch {
        // Ignore
      }
    }

    setBrowserHw(snap);
    return snap;
  };

  const loadDevice = async () => {
    try {
      setLoading(true);
      const [res, hw] = await Promise.all([api.getDeviceInfo(), probeBrowserApis()]);
      setDevice(res.device);
      setFiles(res.files);

      // Sync real supported browser battery/RAM readings into SQLite profile when available
      if (hw.batteryLevel !== null || hw.deviceMemoryGb !== null) {
        const synced = await api.updateDeviceInfo({
          battery_level: hw.batteryLevel ?? res.device.battery_level,
          battery_charging: hw.batteryCharging ?? Boolean(res.device.battery_charging),
          ram_total_gb: hw.deviceMemoryGb ?? res.device.ram_total_gb,
        });
        setDevice(synced.device);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDevice();
  }, []);

  const handleOptimize = async () => {
    setOptimizing(true);
    setStatusMessage(null);
    try {
      const res = await api.optimizeDevice();
      setDevice(res.device);
      setStatusMessage(
        `Optimization completed — RAM usage trimmed to ${res.device.ram_used_gb} GB and performance index reached ${res.device.performance_score}/100.`
      );
      onDataChange();
    } finally {
      setOptimizing(false);
    }
  };

  const handleCleanFile = async (file: StorageFileItem) => {
    const res = await api.deleteStorageFile(file.id);
    setFiles((prev) => prev.filter((f) => f.id !== file.id));
    setDevice(res.device);
    setStatusMessage(`Removed "${file.file_name}" and reclaimed ${file.size_mb} MB of storage.`);
    onDataChange();
  };

  if (loading || !device) return <LoadingSkeleton rows={4} />;

  const freeGb = Math.max(0, Number((device.storage_total_gb - device.storage_used_gb).toFixed(1)));
  const reclaimableMb = files.reduce((sum, f) => sum + f.size_mb, 0);
  const ramPct = Math.round((device.ram_used_gb / device.ram_total_gb) * 100);
  const storagePct = Math.round((device.storage_used_gb / device.storage_total_gb) * 100);
  const chartColors = getChartColors(isDark);

  const storageChartData = {
    labels: ['System & Apps', 'Media & Documents', 'Reclaimable Cache / Large Files', 'Available Space'],
    datasets: [
      {
        data: [
          Number((device.storage_used_gb * 0.48).toFixed(1)),
          Number((device.storage_used_gb * 0.42).toFixed(1)),
          Number((reclaimableMb / 1024).toFixed(2)),
          freeGb,
        ],
        backgroundColor: ['#3B82F6', '#8B5CF6', '#F59E0B', isDark ? '#1E293B' : '#E2E8F0'],
        borderWidth: 0,
      },
    ],
  };

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '70%',
    plugins: {
      legend: {
        position: 'bottom' as const,
        labels: {
          color: chartColors.tick,
          boxWidth: 10,
          padding: 14,
          font: { size: 11 },
        },
      },
      tooltip: {
        backgroundColor: chartColors.tooltipBg,
        titleColor: chartColors.tooltipTitle,
        bodyColor: chartColors.tooltipBody,
        borderColor: chartColors.tooltipBorder,
        borderWidth: 1,
      },
    },
  };

  return (
    <div className="space-y-6">
      {/* Browser API Capabilities Disclosure */}
      <div className="glass-panel rounded-xl px-5 py-3.5 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
        <Info className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="font-semibold text-slate-900 dark:text-white">Browser Hardware Access:</strong> Supported web APIs (Battery Status, Device Memory, CPU Cores, Storage Quota) are probed directly from your browser. System-level disk scans and thermal sensors unavailable to web apps run in paired device demo mode.
        </p>
      </div>

      {statusMessage && (
        <div className="rounded-xl px-4 py-3 text-xs font-medium bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Top Performance Indicators */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Performance Index</span>
            <Zap className="w-4 h-4 text-cyan-500" />
          </div>
          <div className="mt-3 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {device.performance_score}/100
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {browserHw.cores ? `${browserHw.cores} logical CPU cores detected` : device.processor}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Memory (RAM)</span>
            <Cpu className="w-4 h-4 text-violet-500" />
          </div>
          <div className="mt-3 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {device.ram_used_gb} / {device.ram_total_gb} GB
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {ramPct}% active · {browserHw.deviceMemoryGb ? 'Browser API synced' : 'Demo profile'}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Battery Status</span>
            {device.battery_charging ? (
              <BatteryCharging className="w-4 h-4 text-emerald-500" />
            ) : (
              <Battery className="w-4 h-4 text-amber-500" />
            )}
          </div>
          <div className="mt-3 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {device.battery_level}%
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {device.battery_charging ? 'Charging' : 'Discharging'} ·{' '}
            {browserHw.batteryLevel !== null ? 'Live Battery API' : 'Demo estimate'}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Thermal Estimate</span>
            <Thermometer className="w-4 h-4 text-blue-500" />
          </div>
          <div className="mt-3 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {device.cpu_temp_c.toFixed(1)}°C
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Normal operating band · Demo telemetry
          </p>
        </div>
      </section>

      {/* Storage Analysis + Live Device Specs */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 glass-panel rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Storage Breakdown</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {freeGb} GB free of {device.storage_total_gb} GB ({storagePct}% used)
              </p>
            </div>
            <HardDrive className="w-4 h-4 text-blue-500" />
          </div>
          <div className="h-60">
            <Doughnut data={storageChartData} options={doughnutOptions} />
          </div>
        </div>

        <div className="lg:col-span-7 glass-panel rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Device & Browser Diagnostics</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live browser capabilities combined with paired device profile
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={probeBrowserApis}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-cyan-500/50 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh APIs
              </button>
              <button
                onClick={handleOptimize}
                disabled={optimizing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-60 transition-all"
              >
                <Zap className="w-3.5 h-3.5" />
                {optimizing ? 'Optimizing...' : 'Optimize Now'}
              </button>
            </div>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm border-t border-slate-200 dark:border-slate-800 pt-4">
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Device Profile</dt>
              <dd className="font-medium text-slate-900 dark:text-white mt-0.5">{device.device_name}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Detected Platform</dt>
              <dd className="font-medium text-slate-900 dark:text-white mt-0.5">{browserHw.platform}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Display Viewport</dt>
              <dd className="font-mono text-slate-900 dark:text-white mt-0.5 tabular-nums">{browserHw.screenRes}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Network Link</dt>
              <dd className="font-mono text-slate-900 dark:text-white mt-0.5">
                {browserHw.online ? 'Online' : 'Offline'} · {browserHw.connectionType}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Browser Origin Quota</dt>
              <dd className="font-mono text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {browserHw.browserStorageUsageMb !== null && browserHw.browserStorageQuotaGb !== null
                  ? `${browserHw.browserStorageUsageMb} MB / ${browserHw.browserStorageQuotaGb} GB`
                  : 'Not exposed by browser'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Reclaimable Demo Files</dt>
              <dd className="font-mono text-amber-600 dark:text-amber-400 font-semibold mt-0.5 tabular-nums">
                {(reclaimableMb / 1024).toFixed(2)} GB ({files.length} items)
              </dd>
            </div>
          </dl>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Performance Recommendations
            </h4>
            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <li>• Keep at least 15% storage free to prevent flash-memory write slowdown.</li>
              <li>• Clear outdated offline map packages and unused `.zip` installers below to recover {(reclaimableMb / 1024).toFixed(2)} GB.</li>
              <li>• Enable Adaptive Low-Battery Guard in Smart Automation when unplugged below 20%.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Large Files & Unnecessary Downloads */}
      <section className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Large Files & Unnecessary Downloads</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Review flagged caches and archived downloads to reclaim space
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-cyan-600 dark:text-cyan-400 tabular-nums">
            {reclaimableMb.toLocaleString()} MB reclaimable
          </span>
        </div>

        {files.length === 0 ? (
          <div className="py-12 text-center space-y-1">
            <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Storage is clean</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No unnecessary cached packages or large downloads remain.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">File & Path</th>
                  <th className="py-2.5 px-4">Category & Recommendation</th>
                  <th className="py-2.5 px-4 text-right">Size</th>
                  <th className="py-2.5 pl-4 text-right">Cleanup</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-sm">
                {files.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-100/50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 pr-4">
                      <div className="font-mono text-xs font-medium text-slate-900 dark:text-white">{f.file_name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {f.location} · Last used {f.last_accessed}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-xs font-medium text-slate-800 dark:text-slate-200">{f.category}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{f.recommendation}</div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                      {f.size_mb >= 1024 ? `${(f.size_mb / 1024).toFixed(2)} GB` : `${f.size_mb} MB`}
                    </td>
                    <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => handleCleanFile(f)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Clean
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
