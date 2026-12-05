import React, { useEffect, useState } from 'react';
import { Zap, Plus, Play, Trash2, Clock, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import type { AutomationRule } from '../types';

interface SmartAutomationModuleProps {
  onDataChange: () => void;
}

export const SmartAutomationModule: React.FC<SmartAutomationModuleProps> = ({ onDataChange }) => {
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [focusStart, setFocusStart] = useState('21:00');
  const [focusEnd, setFocusEnd] = useState('23:00');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create rule state
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Battery');
  const [triggerCondition, setTriggerCondition] = useState('');
  const [actionSummary, setActionSummary] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [rulesRes, settingsRes] = await Promise.all([api.getAutomationRules(), api.getSettings()]);
      setRules(rulesRes.rules);
      if (settingsRes.settings.focus_schedule_start) setFocusStart(settingsRes.settings.focus_schedule_start);
      if (settingsRes.settings.focus_schedule_end) setFocusEnd(settingsRes.settings.focus_schedule_end);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleToggleRule = async (rule: AutomationRule) => {
    const res = await api.updateAutomationRule(rule.id, { enabled: !rule.enabled });
    setRules((prev) => prev.map((r) => (r.id === rule.id ? res.rule : r)));
    onDataChange();
  };

  const handleRunRuleNow = async (rule: AutomationRule) => {
    const res = await api.updateAutomationRule(rule.id, { run_now: true });
    setRules((prev) => prev.map((r) => (r.id === rule.id ? res.rule : r)));
    setFeedback(`Executed "${rule.name}" and logged a notification.`);
    onDataChange();
  };

  const handleDeleteRule = async (id: number) => {
    await api.deleteAutomationRule(id);
    setRules((prev) => prev.filter((r) => r.id !== id));
    onDataChange();
  };

  const handleSaveFocusSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.updateSettings({
      settings: {
        focus_schedule_start: focusStart,
        focus_schedule_end: focusEnd,
      },
    });
    setFeedback(`Focus-mode schedule saved (${focusStart} – ${focusEnd}).`);
    onDataChange();
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !triggerCondition.trim() || !actionSummary.trim()) {
      setFormError('Fill out rule name, trigger condition, and action summary.');
      return;
    }
    try {
      setFormError(null);
      const res = await api.createAutomationRule({
        name: name.trim(),
        category,
        trigger_condition: triggerCondition.trim(),
        action_summary: actionSummary.trim(),
      });
      setRules((prev) => [...prev, res.rule]);
      setName('');
      setTriggerCondition('');
      setActionSummary('');
      setFeedback(`Created automation rule "${res.rule.name}".`);
      onDataChange();
    } catch (err: any) {
      setFormError(err.message);
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  const activeCount = rules.filter((r) => r.enabled).length;

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="rounded-xl px-4 py-3 text-xs font-medium bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Active Rules List */}
      <section className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Smart Automation Routines</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {activeCount} of {rules.length} automated policies active across battery, storage, health, and security
            </p>
          </div>
          <Zap className="w-5 h-5 text-cyan-500" />
        </div>

        <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
          {rules.map((rule) => (
            <div key={rule.id} className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">{rule.name}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {rule.category} · {rule.last_triggered || 'Idle'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-medium text-slate-800 dark:text-slate-200">When:</span> {rule.trigger_condition}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Action:</span> {rule.action_summary}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  onClick={() => handleRunRuleNow(rule)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 transition-colors whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  Test Run
                </button>
                <button
                  role="switch"
                  aria-checked={rule.enabled}
                  onClick={() => handleToggleRule(rule)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    rule.enabled ? 'bg-cyan-500' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      rule.enabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
                <button
                  onClick={() => handleDeleteRule(rule.id)}
                  aria-label="Delete rule"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Focus Schedule & Create New Rule */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSaveFocusSchedule} className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Focus-Mode Schedule</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Automatically quiet non-critical alerts during quiet hours
              </p>
            </div>
            <Clock className="w-4 h-4 text-violet-500" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Start Time
              </label>
              <input
                type="time"
                value={focusStart}
                onChange={(e) => setFocusStart(e.target.value)}
                className="w-full font-mono rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                End Time
              </label>
              <input
                type="time"
                value={focusEnd}
                onChange={(e) => setFocusEnd(e.target.value)}
                className="w-full font-mono rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-slate-900 dark:bg-violet-600 hover:bg-slate-800 dark:hover:bg-violet-500 transition-colors"
          >
            Save Focus Window
          </button>
        </form>

        <form onSubmit={handleCreateRule} className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Create Custom Automation</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Rule Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Morning Hydration & Stretch"
                className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
              >
                <option>Battery</option>
                <option>Storage</option>
                <option>Health</option>
                <option>Security</option>
                <option>Focus</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Trigger Condition
            </label>
            <input
              type="text"
              value={triggerCondition}
              onChange={(e) => setTriggerCondition(e.target.value)}
              placeholder="e.g. Battery below 25% or Storage above 80%"
              className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Action Summary
            </label>
            <input
              type="text"
              value={actionSummary}
              onChange={(e) => setActionSummary(e.target.value)}
              placeholder="e.g. Pause non-essential background sync and send alert"
              className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          {formError && <p className="text-xs text-rose-500">{formError}</p>}

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 transition-all"
            >
              <Plus className="w-4 h-4" />
              Add Automation Rule
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
