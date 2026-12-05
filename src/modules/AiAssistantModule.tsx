import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, Trash2, Loader2, User } from 'lucide-react';
import { api } from '../lib/api';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import type { AssistantMessage } from '../types';

const QUICK_PROMPTS = [
  'Summarize my current security score and open alerts',
  'Explain what makes the recent flagged SMS dangerous',
  'Give me a summary of my daily steps and health activity',
  'How can I free up storage and improve battery life?',
  'Suggest focus habits based on my screen time today',
];

export const AiAssistantModule: React.FC = () => {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  const loadHistory = async () => {
    try {
      setLoading(true);
      const res = await api.getAssistantHistory();
      setMessages(res.messages);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;

    setError(null);
    setFallbackNotice(null);
    setInput('');
    setSending(true);

    const optimisticUser: AssistantMessage = {
      id: Date.now(),
      role: 'user',
      content: trimmed,
      engine: 'user',
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await api.sendAssistantMessage(trimmed);
      setMessages((prev) => [...prev, res.message]);
      if (res.fallbackReason) {
        setFallbackNotice(res.fallbackReason);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to reach assistant endpoint.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendPrompt(input);
  };

  const handleClear = async () => {
    await api.clearAssistantHistory();
    setFallbackNotice(null);
    await loadHistory();
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Main Conversational Panel */}
      <section className="lg:col-span-8 glass-panel rounded-2xl flex flex-col h-[calc(100vh-11.5rem)] min-h-[540px]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-violet-600 flex items-center justify-center text-white shadow-sm">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">NEXA AI Personal Assistant</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Context-aware across your security alerts, spam scans, health, device storage, and screen time
              </p>
            </div>
          </div>
          <button
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear chat
          </button>
        </div>

        {/* Message Feed */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
            >
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  msg.role === 'user'
                    ? 'bg-slate-900 dark:bg-slate-700 text-white'
                    : 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400'
                }`}
              >
                {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800/85 text-slate-800 dark:text-slate-100'
                }`}
              >
                <div>{msg.content}</div>
                {msg.role === 'assistant' && msg.engine !== 'system' && (
                  <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 text-[11px] text-slate-500 dark:text-slate-400">
                    {msg.engine === 'gemini-ai' ? 'Powered by Gemini AI' : 'Local Rule-Based Fallback Engine'}
                  </div>
                )}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
                <Loader2 className="w-4 h-4 animate-spin" />
              </div>
              <div className="rounded-2xl px-4 py-3 text-sm bg-slate-100 dark:bg-slate-800/85 text-slate-600 dark:text-slate-300">
                Analyzing your live device telemetry...
              </div>
            </div>
          )}
          <div ref={scrollEndRef} />
        </div>

        {/* Notices & Composer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          {fallbackNotice && (
            <div className="rounded-xl px-3.5 py-2 text-xs bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300">
              {fallbackNotice}
            </div>
          )}
          {error && (
            <div className="rounded-xl px-3.5 py-2 text-xs bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
          <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about security risks, suspicious SMS, health stats, or productivity..."
              className="flex-1 rounded-xl px-4 py-2.5 text-sm bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 transition-all shrink-0"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </div>
      </section>

      {/* Suggested Context Prompts Sidebar */}
      <aside className="lg:col-span-4 glass-panel rounded-2xl p-6 space-y-5 flex flex-col justify-between">
        <div className="space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Suggested Inquiries</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              One-click questions grounded in your SQLite device records
            </p>
          </div>
          <div className="space-y-2.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                onClick={() => sendPrompt(q)}
                disabled={sending}
                className="w-full text-left px-4 py-3 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/80 dark:bg-slate-800/60 hover:bg-cyan-500/15 hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-4 text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
          <p className="font-medium text-slate-700 dark:text-slate-300">Data Scope Connected</p>
          <p>
            Security score & alerts · Spam Shield archive · Daily activity & demo heart rate · Storage & battery state · Screen-time totals
          </p>
        </div>
      </aside>
    </div>
  );
};
