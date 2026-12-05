import React, { useEffect, useState, useRef } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Search,
  Link2,
  MessageSquare,
  Trash2,
  Upload,
  Info,
  Loader2,
} from 'lucide-react';
import { api } from '../lib/api';
import type { SpamScanRecord } from '../types';
import { LoadingSkeleton } from '../components/LoadingSkeleton';

interface SpamShieldModuleProps {
  onDataChange: () => void;
}

const SAMPLE_SMS = [
  {
    label: 'Bank Phishing',
    sender: '+1 (855) 901-4421',
    message:
      'FINAL NOTICE: Unusual login detected on your checking account. Verify your card & OTP immediately at http://bank-alert-verify.xyz/login or your account will be frozen within 2 hours.',
  },
  {
    label: 'Prize Lure',
    sender: 'RewardsVIP',
    message:
      'Congratulations! You were selected for a $750 electronics gift voucher. Claim before midnight at bit.ly/claim-vip-750.',
  },
  {
    label: 'Safe Message',
    sender: 'Maya Chen',
    message: 'Hey! Are we still on for coffee at 3 PM near the library? Let me know if you want to push it by 15 minutes.',
  },
];

const SAMPLE_URLS = [
  { label: 'Typosquatted Phishing', url: 'http://amaz0n-billing-update.top/confirm-card?id=991' },
  { label: 'Shortened Redirect', url: 'https://bit.ly/3x-urgent-parcel-fee' },
  { label: 'Trusted HTTPS', url: 'https://developer.mozilla.org/en-US/docs/Web/API' },
];

export const SpamShieldModule: React.FC<SpamShieldModuleProps> = ({ onDataChange }) => {
  const [mode, setMode] = useState<'sms' | 'url'>('sms');
  const [sender, setSender] = useState('');
  const [message, setMessage] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [latestResult, setLatestResult] = useState<SpamScanRecord | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [history, setHistory] = useState<SpamScanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'All' | 'Dangerous' | 'Suspicious' | 'Safe'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadHistory = async () => {
    try {
      setLoading(true);
      const res = await api.getSpamHistory();
      setHistory(res.items);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFallbackNotice(null);
    setScanning(true);

    try {
      if (mode === 'sms') {
        if (!message.trim()) {
          setError('Enter an SMS or message body to analyze.');
          setScanning(false);
          return;
        }
        const res = await api.scanMessage({ sender: sender.trim() || 'Manual Input', message: message.trim() });
        setLatestResult(res.item);
        if (res.fallbackReason) setFallbackNotice(res.fallbackReason);
        setHistory((prev) => [res.item, ...prev]);
        onDataChange();
      } else {
        if (!urlInput.trim()) {
          setError('Enter a URL to inspect.');
          setScanning(false);
          return;
        }
        const res = await api.scanUrl({ url: urlInput.trim() });
        setLatestResult(res.item);
        if (res.fallbackReason) setFallbackNotice(res.fallbackReason);
        setHistory((prev) => [res.item, ...prev]);
        onDataChange();
      }
    } catch (err: any) {
      setError(err.message || 'Scan failed. Please try again.');
    } finally {
      setScanning(false);
    }
  };

  const handleUploadSampleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const firstLine = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l.length > 0);
      if (firstLine) {
        setMode('sms');
        setSender(`File: ${file.name}`);
        setMessage(firstLine.slice(0, 1500));
      }
    } catch {
      setError('Unable to read uploaded text file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteSpamScan(id);
      setHistory((prev) => prev.filter((item) => item.id !== id));
      if (latestResult?.id === id) setLatestResult(null);
      onDataChange();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const filteredHistory = history.filter((item) => {
    const matchesFilter = filter === 'All' || item.classification === filter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.content.toLowerCase().includes(q) ||
      item.sender_or_source.toLowerCase().includes(q) ||
      item.explanation.toLowerCase().includes(q);
    return matchesFilter && matchesQuery;
  });

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-6">
      {/* Web Limitation Disclosure */}
      <div className="glass-panel rounded-xl px-5 py-3.5 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
        <Info className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="font-semibold text-slate-900 dark:text-white">Web Platform Notice:</strong> Standard web browsers cannot silently intercept carrier SMS or live phone calls. Paste suspicious messages or URLs below, upload exported `.txt`/`.csv` samples, or forward events to <code className="font-mono text-cyan-700 dark:text-cyan-300">POST /api/spam/scan-message</code> from a companion mobile bridge.
        </p>
      </div>

      {/* Scanner Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">AI Threat Scanner</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Analyzes phishing cues, social engineering urgency, and typosquatted links
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90">
              <button
                type="button"
                onClick={() => {
                  setMode('sms');
                  setError(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'sms'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                SMS / Message
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('url');
                  setError(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'url'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                URL Inspector
              </button>
            </div>
          </div>

          <form onSubmit={handleScan} className="space-y-4">
            {mode === 'sms' ? (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Sender Number or Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={sender}
                    onChange={(e) => setSender(e.target.value)}
                    placeholder="e.g. +1 (855) 901-4421 or DeliveryAlert"
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Message Content
                  </label>
                  <textarea
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Paste suspicious SMS, email snippet, or chat message here..."
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-500 resize-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Load sample:</span>
                  {SAMPLE_SMS.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => {
                        setSender(s.sender);
                        setMessage(s.message);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-cyan-500/15 hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors"
                    >
                      {s.label}
                    </button>
                  ))}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.csv"
                    onChange={handleUploadSampleFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-cyan-500/50 transition-colors"
                  >
                    <Upload className="w-3 h-3" />
                    Import file
                  </button>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Suspicious URL to Inspect
                  </label>
                  <input
                    type="text"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://example-verify-login.xyz/account"
                    className="w-full font-mono rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Try sample URL:</span>
                  {SAMPLE_URLS.map((u) => (
                    <button
                      key={u.label}
                      type="button"
                      onClick={() => setUrlInput(u.url)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-cyan-500/15 hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors"
                    >
                      {u.label}
                    </button>
                  ))}
                </div>
              </>
            )}

            {error && (
              <div className="rounded-xl px-4 py-3 text-xs bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSender('');
                  setMessage('');
                  setUrlInput('');
                  setError(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Clear
              </button>
              <button
                type="submit"
                disabled={scanning}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-60 transition-all shadow-sm"
              >
                {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                {scanning ? 'Analyzing Threat...' : mode === 'sms' ? 'Analyze Message' : 'Inspect URL'}
              </button>
            </div>
          </form>
        </section>

        {/* Latest Analysis Breakdown */}
        <section className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Analysis Result</h3>

          {!latestResult ? (
            <div className="py-12 text-center space-y-2">
              <ShieldAlert className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Ready to scan</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                Submit a message or URL on the left to compute a spam probability score and view detailed indicators.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  {latestResult.classification === 'Dangerous' ? (
                    <ShieldAlert className="w-6 h-6 text-rose-500" />
                  ) : latestResult.classification === 'Suspicious' ? (
                    <AlertTriangle className="w-6 h-6 text-amber-500" />
                  ) : (
                    <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                  )}
                  <div>
                    <div
                      className={`text-base font-bold ${
                        latestResult.classification === 'Dangerous'
                          ? 'text-rose-600 dark:text-rose-400'
                          : latestResult.classification === 'Suspicious'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {latestResult.classification}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Engine: {latestResult.engine === 'gemini-ai' ? 'Gemini AI' : 'Rule-Based Fallback'}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {latestResult.spam_score}%
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Spam Probability</div>
                </div>
              </div>

              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    latestResult.classification === 'Dangerous'
                      ? 'bg-rose-500'
                      : latestResult.classification === 'Suspicious'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${latestResult.spam_score}%` }}
                />
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {latestResult.explanation}
              </p>

              {fallbackNotice && (
                <div className="rounded-xl px-3.5 py-2.5 text-xs bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300">
                  {fallbackNotice}
                </div>
              )}

              {latestResult.indicators?.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Detected Signals
                  </h4>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                    {latestResult.indicators.map((ind, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-cyan-500 mt-0.5">•</span>
                        <span>{ind}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Persistent Scan History */}
      <section className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Scan History</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {filteredHistory.length} of {history.length} persisted scans
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search history..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90">
              {(['All', 'Dangerous', 'Suspicious', 'Safe'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setFilter(tab)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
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
        </div>

        <div className="overflow-x-auto">
          {filteredHistory.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No scan records match the active filter.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pr-4">Type & Source</th>
                  <th className="py-3 px-4">Content & Assessment</th>
                  <th className="py-3 px-4 text-right">Risk Score</th>
                  <th className="py-3 pl-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-sm">
                {filteredHistory.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => setLatestResult(item)}
                    className="hover:bg-slate-100/60 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 pr-4 align-top whitespace-nowrap">
                      <div className="font-medium text-slate-900 dark:text-white">{item.sender_or_source}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {item.scan_type === 'url' ? 'URL Scan' : 'SMS Scan'} ·{' '}
                        {new Date(item.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top max-w-md">
                      <div className="text-xs font-mono text-slate-800 dark:text-slate-200 truncate max-w-md">
                        {item.content}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                        {item.explanation}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                      <div
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          item.classification === 'Dangerous'
                            ? 'text-rose-600 dark:text-rose-400'
                            : item.classification === 'Suspicious'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {item.classification} · {item.spam_score}%
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {item.engine === 'gemini-ai' ? 'Gemini AI' : 'Rule Engine'}
                      </div>
                    </td>
                    <td className="py-3.5 pl-4 align-top text-right whitespace-nowrap">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(item.id);
                        }}
                        aria-label="Delete scan record"
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
};
