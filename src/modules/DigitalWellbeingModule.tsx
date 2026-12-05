import React, { useEffect, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import { Play, Pause, RotateCcw, Plus, Trash2, Coffee, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api';
import { CircularGauge } from '../components/CircularGauge';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { getChartColors } from '../lib/chartSetup';
import type { ScreenTimeRecord } from '../types';

interface DigitalWellbeingModuleProps {
  isDark: boolean;
  onDataChange: () => void;
}

const FOCUS_PRESETS = [
  { label: '15m Sprint', minutes: 15 },
  { label: '25m Pomodoro', minutes: 25 },
  { label: '45m Deep Work', minutes: 45 },
];

export const DigitalWellbeingModule: React.FC<DigitalWellbeingModuleProps> = ({
  isDark,
  onDataChange,
}) => {
  const [todayApps, setTodayApps] = useState<ScreenTimeRecord[]>([]);
  const [weekly, setWeekly] = useState<Array<{ record_date: string; total_minutes: number }>>([]);
  const [dailyGoal, setDailyGoal] = useState(240);
  const [breakInterval, setBreakInterval] = useState(45);
  const [loading, setLoading] = useState(true);

  // Focus timer state
  const [selectedPreset, setSelectedPreset] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [focusCompleteMsg, setFocusCompleteMsg] = useState<string | null>(null);

  // Log app session state
  const [appName, setAppName] = useState('');
  const [category, setCategory] = useState('Productivity');
  const [minutesInput, setMinutesInput] = useState('30');
  const [formError, setFormError] = useState<string | null>(null);

  const loadWellbeing = async () => {
    try {
      setLoading(true);
      const res = await api.getWellbeing();
      setTodayApps(res.todayApps);
      setWeekly(res.weekly);
      setDailyGoal(res.dailyGoalMinutes);
      setBreakInterval(res.breakReminderMinutes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWellbeing();
  }, []);

  useEffect(() => {
    if (!timerRunning) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          setFocusCompleteMsg(
            `Focus session (${selectedPreset} min) complete. Take a 5-minute eye and posture break.`
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerRunning, selectedPreset]);

  const handleSelectPreset = (mins: number) => {
    setTimerRunning(false);
    setSelectedPreset(mins);
    setSecondsLeft(mins * 60);
    setFocusCompleteMsg(null);
  };

  const handleLogSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number(minutesInput);
    if (!appName.trim() || !Number.isFinite(mins) || mins <= 0) {
      setFormError('Enter an application name and duration in minutes.');
      return;
    }
    try {
      setFormError(null);
      await api.logScreenTime({ app_name: appName.trim(), category, minutes: mins });
      setAppName('');
      await loadWellbeing();
      onDataChange();
    } catch (err: any) {
      setFormError(err.message);
    }
  };

  const handleDeleteRecord = async (id: number) => {
    await api.deleteScreenTime(id);
    await loadWellbeing();
    onDataChange();
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  const totalTodayMin = todayApps.reduce((acc, a) => acc + a.minutes, 0);
  const chartColors = getChartColors(isDark);

  const weeklyChartData = {
    labels: weekly.map((w) =>
      new Date(w.record_date + 'T12:00:00').toLocaleDateString([], { weekday: 'short' })
    ),
    datasets: [
      {
        label: 'Minutes',
        data: weekly.map((w) => w.total_minutes),
        backgroundColor: weekly.map((w) =>
          w.total_minutes > dailyGoal ? 'rgba(245, 158, 11, 0.78)' : 'rgba(139, 92, 246, 0.76)'
        ),
        borderRadius: 6,
      },
    ],
  };

  const chartOptions = {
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

  const formattedTimer = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(
    secondsLeft % 60
  ).padStart(2, '0')}`;

  return (
    <div className="space-y-6">
      {/* Screen Time Overview & Live Focus Timer */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 glass-panel rounded-2xl p-6 flex flex-col justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-6">
            <CircularGauge
              value={totalTodayMin}
              max={dailyGoal}
              size={140}
              strokeWidth={11}
              accent={totalTodayMin > dailyGoal ? 'amber' : 'violet'}
              label="Daily Usage"
              displayValue={`${Math.floor(totalTodayMin / 60)}h ${totalTodayMin % 60}m`}
              glow
            />
            <div className="space-y-2">
              <p className="text-xs font-medium text-violet-600 dark:text-violet-400">
                {totalTodayMin > dailyGoal ? 'Above daily usage target' : 'Within daily usage target'}
              </p>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Daily Screen Time</h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Daily goal is set to <span className="font-mono font-semibold">{Math.floor(dailyGoal / 60)}h {dailyGoal % 60}m</span>. Break reminders trigger every{' '}
                <span className="font-mono font-semibold">{breakInterval} mins</span> of continuous screen focus.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
            <Coffee className="w-4 h-4 text-cyan-500 shrink-0" />
            <span>
              Break Reminder Active: Follow the 20-20-20 rule — every {breakInterval} minutes, rest your eyes on an object 20 feet away.
            </span>
          </div>
        </div>

        {/* Interactive Focus Timer */}
        <div className="lg:col-span-6 glass-panel rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Focus Timer</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Distraction-free countdown with automatic break cue
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90">
              {FOCUS_PRESETS.map((p) => (
                <button
                  key={p.minutes}
                  onClick={() => handleSelectPreset(p.minutes)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    selectedPreset === p.minutes
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="text-center py-2">
            <div className="font-mono text-5xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
              {formattedTimer}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
              {timerRunning ? 'Focus mode in progress' : 'Ready to start session'}
            </p>
          </div>

          {focusCompleteMsg && (
            <div className="rounded-xl px-3.5 py-2.5 text-xs bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{focusCompleteMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-center gap-3">
            <button
              onClick={() => {
                setFocusCompleteMsg(null);
                setTimerRunning((r) => !r);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 transition-all"
            >
              {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {timerRunning ? 'Pause' : 'Start Focus'}
            </button>
            <button
              onClick={() => handleSelectPreset(selectedPreset)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-cyan-500/50 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reset
            </button>
          </div>
        </div>
      </section>

      {/* Weekly Analytics + Log Usage */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Weekly Screen-Time Analytics</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Amber bars indicate days exceeding your {dailyGoal}-minute daily goal
              </p>
            </div>
          </div>
          <div className="h-60">
            <Bar data={weeklyChartData} options={chartOptions} />
          </div>
        </div>

        <form onSubmit={handleLogSession} className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Log App Usage Session</h3>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Application Name
            </label>
            <input
              type="text"
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              placeholder="e.g. Figma Desktop or Study Reader"
              className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl px-3 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
              >
                <option>Productivity</option>
                <option>Social</option>
                <option>Entertainment</option>
                <option>Communication</option>
                <option>Learning</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Minutes
              </label>
              <input
                type="number"
                min={1}
                max={480}
                value={minutesInput}
                onChange={(e) => setMinutesInput(e.target.value)}
                className="w-full font-mono rounded-xl px-3 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>
          {formError && <p className="text-xs text-rose-500">{formError}</p>}
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 transition-all"
          >
            <Plus className="w-4 h-4" />
            Record Usage
          </button>
        </form>
      </section>

      {/* App Usage Breakdown */}
      <section className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Today's App Usage Breakdown</h3>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Total {totalTodayMin} mins
          </span>
        </div>
        <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
          {todayApps.map((item) => {
            const pct = totalTodayMin > 0 ? Math.round((item.minutes / totalTodayMin) * 100) : 0;
            return (
              <div key={item.id} className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-900 dark:text-white truncate">
                      {item.app_name}{' '}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        · {item.category}
                      </span>
                    </span>
                    <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums shrink-0 ml-3">
                      {item.minutes} min ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
                <button
                  onClick={() => handleDeleteRecord(item.id)}
                  aria-label="Remove screen-time entry"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
