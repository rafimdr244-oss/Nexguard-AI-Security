import React, { useEffect, useState } from 'react';
import { Bar, Line } from 'react-chartjs-2';
import {
  HeartPulse,
  Footprints,
  Flame,
  Route,
  Bluetooth,
  Smartphone,
  Plus,
  Trash2,
  Info,
  Loader2,
} from 'lucide-react';
import { api } from '../lib/api';
import { CircularGauge } from '../components/CircularGauge';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { getChartColors } from '../lib/chartSetup';
import type { HealthActivity, HeartRateRecord } from '../types';

interface HealthMonitorModuleProps {
  isDark: boolean;
  onDataChange: () => void;
}

export const HealthMonitorModule: React.FC<HealthMonitorModuleProps> = ({ isDark, onDataChange }) => {
  const [activities, setActivities] = useState<HealthActivity[]>([]);
  const [heartRates, setHeartRates] = useState<HeartRateRecord[]>([]);
  const [goals, setGoals] = useState({ dailySteps: 10000, dailyCalories: 550 });
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [error, setError] = useState<string | null>(null);

  // Activity logging form
  const [stepsInput, setStepsInput] = useState('1500');
  const [activityType, setActivityType] = useState('Brisk Walk');
  const [submitting, setSubmitting] = useState(false);

  // Wearable / Motion API status
  const [wearableStatus, setWearableStatus] = useState<string>(
    'No Bluetooth wearable paired — displaying simulated demo telemetry (non-medical).'
  );
  const [motionActive, setMotionActive] = useState(false);
  const [motionSteps, setMotionSteps] = useState(0);

  const loadHealth = async () => {
    try {
      setLoading(true);
      const res = await api.getHealthData();
      setActivities(res.activities);
      setHeartRates(res.heartRates);
      setGoals(res.goals);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHealth();
  }, []);

  // Optional DeviceMotion step detector with explicit user permission
  useEffect(() => {
    if (!motionActive) return;
    let lastPeak = 0;
    const handleMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc) return;
      const mag = Math.sqrt((acc.x || 0) ** 2 + (acc.y || 0) ** 2 + (acc.z || 0) ** 2);
      const now = Date.now();
      if (mag > 12.2 && now - lastPeak > 380) {
        lastPeak = now;
        setMotionSteps((s) => s + 1);
      }
    };
    window.addEventListener('devicemotion', handleMotion);
    return () => window.removeEventListener('devicemotion', handleMotion);
  }, [motionActive]);

  const handleToggleMotion = async () => {
    if (motionActive) {
      setMotionActive(false);
      if (motionSteps > 0) {
        await api.logHealthActivity({
          steps: motionSteps,
          activity_type: 'Live Motion Sensor Walk',
          source: 'Browser DeviceMotion API',
        });
        setMotionSteps(0);
        await loadHealth();
        onDataChange();
      }
      return;
    }

    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      setWearableStatus('DeviceMotion sensor API is not available on this desktop browser. Use manual logging or demo mode.');
      return;
    }

    const dme = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };
    if (typeof dme.requestPermission === 'function') {
      try {
        const perm = await dme.requestPermission();
        if (perm !== 'granted') {
          setWearableStatus('Motion sensor permission was declined by the user.');
          return;
        }
      } catch {
        setWearableStatus('Motion permission request was blocked in this browser context.');
        return;
      }
    }
    setMotionActive(true);
    setWearableStatus('DeviceMotion sensor active — move your device to count steps, then tap Stop & Save.');
  };

  const handleConnectWearable = async () => {
    const nav = navigator as Navigator & { bluetooth?: any };
    if (!nav.bluetooth) {
      setWearableStatus(
        'Web Bluetooth is not supported in this browser or sandbox iframe. Real pulse monitoring requires a Bluetooth GATT Heart Rate sensor (UUID 0x180D) on a supported browser.'
      );
      return;
    }
    try {
      setWearableStatus('Searching for compatible Bluetooth Heart Rate monitors (GATT 0x180D)...');
      const device = await nav.bluetooth.requestDevice({
        filters: [{ services: ['heart_rate'] }],
      });
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService('heart_rate');
      const char = await service.getCharacteristic('heart_rate_measurement');
      await char.startNotifications();
      char.addEventListener('characteristicvaluechanged', async (e: any) => {
        const val: DataView = e.target.value;
        const flags = val.getUint8(0);
        const bpm = (flags & 1) !== 0 ? val.getUint16(1, true) : val.getUint8(1);
        await api.logHeartRate({ bpm, source: `Bluetooth Wearable (${device.name || 'HR Sensor'})` });
        await loadHealth();
      });
      setWearableStatus(`Connected to ${device.name || 'Bluetooth Heart Rate Monitor'} — receiving live BPM telemetry.`);
    } catch (err: any) {
      setWearableStatus(
        `Wearable pairing canceled or unavailable (${err?.message || 'no compatible device selected'}). Demo mode remains active.`
      );
    }
  };

  const handleAddDemoHeartRate = async () => {
    try {
      const simulatedBpm = Math.floor(64 + Math.random() * 28);
      await api.logHeartRate({ bpm: simulatedBpm, source: 'Simulated Demo (Non-Medical)' });
      await loadHealth();
      onDataChange();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleLogActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    const steps = Number(stepsInput);
    if (!Number.isFinite(steps) || steps <= 0) {
      setError('Enter a positive step count.');
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      await api.logHealthActivity({
        steps,
        activity_type: activityType,
        source: 'Manual Activity Log',
      });
      await loadHealth();
      onDataChange();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteActivity = async (id: number) => {
    try {
      await api.deleteHealthActivity(id);
      setActivities((prev) => prev.filter((a) => a.id !== id));
      onDataChange();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  const today = activities[0] || {
    steps: 0,
    distance_km: 0,
    calories_kcal: 0,
    active_minutes: 0,
  };
  const latestHr = heartRates[0];
  const chartColors = getChartColors(isDark);

  const orderedActivities = [...activities].reverse();
  const slicedActivities =
    range === 'daily'
      ? orderedActivities.slice(-3)
      : range === 'weekly'
      ? orderedActivities.slice(-7)
      : orderedActivities.slice(-14);

  const stepChartData = {
    labels: slicedActivities.map((a) =>
      new Date(a.activity_date + 'T12:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' })
    ),
    datasets: [
      {
        label: 'Steps',
        data: slicedActivities.map((a) => a.steps),
        backgroundColor: 'rgba(6, 182, 212, 0.72)',
        hoverBackgroundColor: '#06B6D4',
        borderRadius: 6,
      },
    ],
  };

  const hrOrdered = [...heartRates].reverse();
  const hrChartData = {
    labels: hrOrdered.map((h) =>
      new Date(h.measured_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    ),
    datasets: [
      {
        label: 'Demo Heart Rate (BPM)',
        data: hrOrdered.map((h) => h.bpm),
        borderColor: '#8B5CF6',
        backgroundColor: isDark ? 'rgba(139, 92, 246, 0.14)' : 'rgba(139, 92, 246, 0.1)',
        fill: true,
        tension: 0.35,
        pointRadius: 3,
        pointBackgroundColor: '#8B5CF6',
      },
    ],
  };

  const commonOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: chartColors.tooltipBg,
        titleColor: chartColors.tooltipTitle,
        bodyColor: chartColors.tooltipBody,
        borderColor: chartColors.tooltipBorder,
        borderWidth: 1,
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: chartColors.tick, font: { family: 'JetBrains Mono', size: 11 } } },
      y: { grid: { color: chartColors.grid }, ticks: { color: chartColors.tick, font: { family: 'JetBrains Mono', size: 11 } } },
    },
  };

  const totalRangeSteps = slicedActivities.reduce((acc, a) => acc + a.steps, 0);
  const totalRangeDist = slicedActivities.reduce((acc, a) => acc + a.distance_km, 0);
  const totalRangeCals = slicedActivities.reduce((acc, a) => acc + a.calories_kcal, 0);

  return (
    <div className="space-y-6">
      {/* Non-Medical & Hardware Integration Transparency Notice */}
      <div className="glass-panel rounded-xl px-5 py-3.5 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
        <Info className="w-4 h-4 text-violet-500 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="font-semibold text-slate-900 dark:text-white">Health & Sensor Disclaimer:</strong> Heart-rate readings labeled <span className="font-mono">Simulated Demo (Non-Medical)</span> are demonstration figures only and must never be used for medical decisions. Pair a compatible Web Bluetooth heart-rate wearable (GATT 0x180D) or supported health sync for hardware pulse telemetry.
        </p>
      </div>

      {/* Top Health Rings & Hardware Controls */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 glass-panel rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Daily Activity Rings</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time progress against your personal movement and burn targets
              </p>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Distance today: <strong className="font-mono text-slate-900 dark:text-white">{today.distance_km} km</strong>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 py-2">
            <CircularGauge
              value={today.steps}
              max={goals.dailySteps}
              accent="cyan"
              label="Daily Steps"
              displayValue={today.steps.toLocaleString()}
              sublabel={`Goal ${goals.dailySteps.toLocaleString()}`}
              glow
            />
            <CircularGauge
              value={today.calories_kcal}
              max={goals.dailyCalories}
              accent="amber"
              label="Est. Calories"
              displayValue={`${today.calories_kcal}`}
              sublabel={`Goal ${goals.dailyCalories} kcal`}
            />
            <CircularGauge
              value={today.active_minutes}
              max={60}
              accent="violet"
              label="Active Mins"
              displayValue={`${today.active_minutes}m`}
              sublabel="Goal 60 min"
            />
          </div>
        </div>

        {/* Heart Rate & Wearable Pairing Panel */}
        <div className="lg:col-span-4 glass-panel rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Heart Rate Monitor</span>
              <HeartPulse className="w-5 h-5 text-rose-500" />
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-mono text-4xl font-bold text-slate-900 dark:text-white tabular-nums">
                {latestHr?.bpm ?? '--'}
              </span>
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">BPM</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {latestHr?.zone ?? 'No data'} · {latestHr?.source ?? 'Simulated Demo (Non-Medical)'}
            </p>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-200 dark:border-slate-800 pt-3">
            {wearableStatus}
          </p>

          <div className="space-y-2">
            <button
              onClick={handleConnectWearable}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 transition-all"
            >
              <Bluetooth className="w-4 h-4" />
              Pair Bluetooth Wearable
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={handleAddDemoHeartRate}
                className="px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              >
                Log Demo BPM
              </button>
              <button
                onClick={handleToggleMotion}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                  motionActive
                    ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                    : 'text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-cyan-500/50'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                {motionActive ? `Save (${motionSteps})` : 'Motion Sensor'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Report Range & Dynamic Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Activity Reports</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {totalRangeSteps.toLocaleString()} steps · {totalRangeDist.toFixed(1)} km · {totalRangeCals.toLocaleString()} kcal
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90">
              {(['daily', 'weekly', 'monthly'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setRange(r)}
                  className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                    range === r
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div className="h-60">
            <Bar data={stepChartData} options={commonOptions} />
          </div>
        </div>

        <div className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Heart Rate Trend</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Recent BPM history · Clearly tagged demo / wearable entries
            </p>
          </div>
          <div className="h-60">
            <Line data={hrChartData} options={commonOptions} />
          </div>
        </div>
      </section>

      {/* Log Activity & History */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleLogActivity} className="lg:col-span-4 glass-panel rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Log Walking or Run</h3>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Activity Type
            </label>
            <select
              value={activityType}
              onChange={(e) => setActivityType(e.target.value)}
              className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
            >
              <option>Brisk Walk</option>
              <option>Outdoor Run</option>
              <option>Treadmill Session</option>
              <option>Evening Commute Walk</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Additional Steps to Log Today
            </label>
            <input
              type="number"
              min={50}
              max={60000}
              value={stepsInput}
              onChange={(e) => setStepsInput(e.target.value)}
              className="w-full font-mono rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              Est. +{(Number(stepsInput || 0) * 0.00076).toFixed(2)} km · +{Math.round(Number(stepsInput || 0) * 0.044)} kcal
            </p>
          </div>
          {error && <p className="text-xs text-rose-500">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-60 transition-all"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Add Activity to Today
          </button>
        </form>

        <div className="lg:col-span-8 glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Recorded Health History</h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{activities.length} days stored</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">Date & Type</th>
                  <th className="py-2.5 px-3 text-right">Steps</th>
                  <th className="py-2.5 px-3 text-right">Distance</th>
                  <th className="py-2.5 px-3 text-right">Calories</th>
                  <th className="py-2.5 pl-3 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-sm">
                {activities.slice(0, 8).map((row) => (
                  <tr key={row.id} className="hover:bg-slate-100/50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-900 dark:text-white">{row.activity_date}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {row.activity_type} · {row.source}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      <span className="inline-flex items-center gap-1">
                        <Footprints className="w-3.5 h-3.5 text-cyan-500" />
                        {row.steps.toLocaleString()}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <Route className="w-3.5 h-3.5 text-blue-500" />
                        {row.distance_km.toFixed(2)} km
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5 text-amber-500" />
                        {row.calories_kcal} kcal
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        onClick={() => handleDeleteActivity(row.id)}
                        aria-label="Delete health record"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
