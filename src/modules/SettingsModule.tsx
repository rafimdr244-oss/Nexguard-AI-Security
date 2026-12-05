import React, { useEffect, useState } from 'react';
import { Save, Sun, Moon, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api';
import { LoadingSkeleton } from '../components/LoadingSkeleton';

interface SettingsModuleProps {
  isDark: boolean;
  onThemeChange: (dark: boolean) => void;
  onDataChange: () => void;
}

export const SettingsModule: React.FC<SettingsModuleProps> = ({
  isDark,
  onThemeChange,
  onDataChange,
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [userName, setUserName] = useState('');
  const [deviceLabel, setDeviceLabel] = useState('');
  const [settings, setSettings] = useState<Record<string, string>>({});

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const res = await api.getSettings();
        setSettings(res.settings);
        setUserName(res.user.name);
        setDeviceLabel(res.user.device_label);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const updateKey = (key: string, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    try {
      await api.updateSettings({
        settings,
        user: { name: userName, device_label: deviceLabel },
      });
      setSavedNotice('All preferences and profile settings saved to SQLite.');
      onDataChange();
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  const notificationPrefs = [
    { key: 'notify_security_alerts', label: 'Security & Phishing Alerts', desc: 'Immediate warning when high-risk threats or alerts trigger' },
    { key: 'notify_spam_warnings', label: 'Spam Shield Reports', desc: 'Log notifications whenever a scan scores as Dangerous' },
    { key: 'notify_storage_warnings', label: 'Storage Threshold Alerts', desc: 'Alert when disk usage passes 75% capacity' },
    { key: 'notify_health_nudges', label: 'Daily Activity Reminders', desc: 'Gentle prompts when behind your daily step target' },
    { key: 'notify_break_reminders', label: 'Digital Wellbeing Break Nudges', desc: 'Eye and posture rest alerts during long screen sessions' },
  ];

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      {savedNotice && (
        <div className="rounded-xl px-4 py-3 text-xs font-medium bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Appearance & Profile */}
      <section className="glass-panel rounded-2xl p-6 space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Profile & Appearance</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Personalize your workspace identity and switch between dark and light themes
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Display Name
            </label>
            <input
              type="text"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Paired Device Label
            </label>
            <input
              type="text"
              value={deviceLabel}
              onChange={(e) => setDeviceLabel(e.target.value)}
              className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">Interface Theme</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch between dark futuristic mode and crisp daylight mode
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90">
            <button
              type="button"
              onClick={() => {
                onThemeChange(true);
                updateKey('theme', 'dark');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                isDark
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark Mode
            </button>
            <button
              type="button"
              onClick={() => {
                onThemeChange(false);
                updateKey('theme', 'light');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                !isDark
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light Mode
            </button>
          </div>
        </div>
      </section>

      {/* Personal Goals */}
      <section className="glass-panel rounded-2xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Health & Wellbeing Goals</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Used across Health Monitor progress rings and Digital Wellbeing targets
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Daily Step Goal
            </label>
            <input
              type="number"
              min={1000}
              max={50000}
              value={settings.daily_step_goal || '10000'}
              onChange={(e) => updateKey('daily_step_goal', e.target.value)}
              className="w-full font-mono rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Daily Calorie Goal
            </label>
            <input
              type="number"
              min={150}
              max={5000}
              value={settings.daily_calorie_goal || '550'}
              onChange={(e) => updateKey('daily_calorie_goal', e.target.value)}
              className="w-full font-mono rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Screen Limit (mins)
            </label>
            <input
              type="number"
              min={30}
              max={720}
              value={settings.daily_screen_limit_min || '240'}
              onChange={(e) => updateKey('daily_screen_limit_min', e.target.value)}
              className="w-full font-mono rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Break Interval (mins)
            </label>
            <input
              type="number"
              min={15}
              max={180}
              value={settings.break_reminder_interval_min || '45'}
              onChange={(e) => updateKey('break_reminder_interval_min', e.target.value)}
              className="w-full font-mono rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>
      </section>

      {/* Notification Preferences */}
      <section className="glass-panel rounded-2xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Notification Preferences</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Choose which real-time alerts appear in the notification drawer
          </p>
        </div>

        <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
          {notificationPrefs.map((pref) => {
            const enabled = settings[pref.key] !== 'false';
            return (
              <div key={pref.key} className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{pref.label}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{pref.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => updateKey(pref.key, enabled ? 'false' : 'true')}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                    enabled ? 'bg-cyan-500' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      enabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-60 transition-all shadow-sm"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save All Settings'}
        </button>
      </div>
    </form>
  );
};
