import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LayoutDashboard,
  MessageSquareWarning,
  HeartPulse,
  Cpu,
  ShieldCheck,
  Bot,
  Hourglass,
  Zap,
  Lock,
  Settings,
  Bell,
  Sun,
  Moon,
  Menu,
  X,
  ScanSearch,
} from 'lucide-react';
import { api } from './lib/api';
import type { DashboardSummary, NavSection, NotificationItem } from './types';
import { NotificationDrawer } from './components/NotificationDrawer';
import { LoadingSkeleton } from './components/LoadingSkeleton';
import { DashboardModule } from './modules/DashboardModule';
import { SpamShieldModule } from './modules/SpamShieldModule';
import { HealthMonitorModule } from './modules/HealthMonitorModule';
import { DeviceManagerModule } from './modules/DeviceManagerModule';
import { SecurityCenterModule } from './modules/SecurityCenterModule';
import { AiAssistantModule } from './modules/AiAssistantModule';
import { DigitalWellbeingModule } from './modules/DigitalWellbeingModule';
import { SmartAutomationModule } from './modules/SmartAutomationModule';
import { PrivacyCenterModule } from './modules/PrivacyCenterModule';
import { SettingsModule } from './modules/SettingsModule';

const AVATAR_URL = '/src/assets/images/avatar_nexa_user_1796374070894.jpg';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'spam', label: 'Spam Shield', icon: MessageSquareWarning },
  { id: 'health', label: 'Health Monitor', icon: HeartPulse },
  { id: 'device', label: 'Device Manager', icon: Cpu },
  { id: 'security', label: 'Security Center', icon: ShieldCheck },
  { id: 'assistant', label: 'AI Assistant', icon: Bot },
  { id: 'wellbeing', label: 'Digital Wellbeing', icon: Hourglass },
  { id: 'automation', label: 'Smart Automation', icon: Zap },
  { id: 'privacy', label: 'Privacy Center', icon: Lock },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [isDark, setIsDark] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [optimizing, setOptimizing] = useState(false);

  const applyThemeClass = useCallback((dark: boolean) => {
    setIsDark(dark);
    if (dark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  const refreshGlobalData = useCallback(async () => {
    try {
      const [sum, notifs] = await Promise.all([api.getDashboardSummary(), api.getNotifications()]);
      setSummary(sum);
      setNotifications(notifs.items);
      if (sum.settings?.theme) {
        applyThemeClass(sum.settings.theme !== 'light');
      }
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Unable to connect to NEXA iManager backend.');
    } finally {
      setLoading(false);
    }
  }, [applyThemeClass]);

  useEffect(() => {
    refreshGlobalData();
  }, [refreshGlobalData]);

  const handleToggleTheme = async () => {
    const nextDark = !isDark;
    applyThemeClass(nextDark);
    try {
      await api.updateSettings({ settings: { theme: nextDark ? 'dark' : 'light' } });
    } catch {
      // Keep UI responsive even if persist fails transiently
    }
  };

  const handleQuickOptimize = async () => {
    setOptimizing(true);
    try {
      await api.optimizeDevice();
      await refreshGlobalData();
    } finally {
      setOptimizing(false);
    }
  };

  const handleMarkNotifRead = async (id: number) => {
    await api.markNotificationRead(id);
    await refreshGlobalData();
  };

  const handleMarkAllRead = async () => {
    await api.markAllNotificationsRead();
    await refreshGlobalData();
  };

  const handleDeleteNotif = async (id: number) => {
    await api.deleteNotification(id);
    await refreshGlobalData();
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const activeNav = NAV_ITEMS.find((n) => n.id === activeSection) || NAV_ITEMS[0];

  const renderNavLinks = (closeOnSelect = false) => (
    <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary Navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeSection === item.id;
        return (
          <button
            key={item.id}
            onClick={() => {
              setActiveSection(item.id);
              if (closeOnSelect) setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-gradient-to-r from-cyan-500/15 to-blue-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800/60 border border-transparent'
            }`}
          >
            <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-cyan-500' : ''}`} />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );

  const renderUserFooter = () => (
    <div className="p-4 border-t border-slate-200/80 dark:border-slate-800/80">
      <button
        onClick={() => {
          setActiveSection('settings');
          setMobileMenuOpen(false);
        }}
        className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors text-left"
      >
        {!avatarFailed ? (
          <img
            src={AVATAR_URL}
            alt={summary?.user.name || 'User profile'}
            referrerPolicy="no-referrer"
            onError={() => setAvatarFailed(true)}
            className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-300 dark:border-slate-700"
          />
        ) : (
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
            {(summary?.user.name || 'AM').slice(0, 2).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
            {summary?.user.name || 'Alex Morgan'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {summary?.user.plan || 'Personal Intelligence Suite'}
          </div>
        </div>
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-[#060B18] text-slate-900 dark:text-slate-100 relative">
      {/* Subtle Animated Ambient Gradient Backdrop */}
      <div className="nexa-ambient-bg" aria-hidden="true">
        <div className="nexa-ambient-orb-1" />
        <div className="nexa-ambient-orb-2" />
      </div>

      <div className="relative z-10 flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white/85 dark:bg-[#091021]/90 backdrop-blur-md border-r border-slate-200/80 dark:border-slate-800/80">
          <div className="h-16 px-6 flex items-center border-b border-slate-200/80 dark:border-slate-800/80">
            <button
              onClick={() => setActiveSection('dashboard')}
              className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
            >
              NEXA <span className="text-cyan-500">iManager</span>
            </button>
          </div>
          {renderNavLinks(false)}
          {renderUserFooter()}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 w-72 max-w-[82vw] h-full bg-white dark:bg-[#091021] border-r border-slate-200 dark:border-slate-800 flex flex-col">
              <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
                <span className="font-display text-lg font-bold text-slate-900 dark:text-white whitespace-nowrap">
                  NEXA <span className="text-cyan-500">iManager</span>
                </span>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {renderNavLinks(true)}
              {renderUserFooter()}
            </aside>
          </div>
        )}

        {/* Main Content Viewport */}
        <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
          {/* Top Header Bar */}
          <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 bg-white/80 dark:bg-[#060B18]/80 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-sm truncate">
                <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">NEXA iManager</span>
                <span className="text-slate-400 hidden sm:inline" aria-hidden="true">/</span>
                <h1 className="font-display font-semibold text-slate-900 dark:text-white truncate">
                  {activeNav.label}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <button
                onClick={handleToggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80 transition-colors"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                onClick={() => setNotifOpen(true)}
                aria-label="Open notifications"
                className="relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/80 transition-colors whitespace-nowrap"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="font-mono text-xs font-semibold text-cyan-600 dark:text-cyan-400 tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              <button
                onClick={() => setActiveSection('spam')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 transition-all shadow-xs whitespace-nowrap shrink-0"
              >
                <ScanSearch className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Quick Scan</span>
              </button>
            </div>
          </header>

          {/* Module Body */}
          <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
            {error && (
              <div className="mb-6 rounded-xl px-4 py-3 text-sm bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4">
                <span>{error}</span>
                <button
                  onClick={refreshGlobalData}
                  className="text-xs font-semibold underline whitespace-nowrap"
                >
                  Retry
                </button>
              </div>
            )}

            {loading || !summary ? (
              <LoadingSkeleton rows={4} />
            ) : (
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeSection}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                >
                  {activeSection === 'dashboard' && (
                    <DashboardModule
                      data={summary}
                      isDark={isDark}
                      onNavigate={setActiveSection}
                      onQuickOptimize={handleQuickOptimize}
                      optimizing={optimizing}
                    />
                  )}
                  {activeSection === 'spam' && <SpamShieldModule onDataChange={refreshGlobalData} />}
                  {activeSection === 'health' && (
                    <HealthMonitorModule isDark={isDark} onDataChange={refreshGlobalData} />
                  )}
                  {activeSection === 'device' && (
                    <DeviceManagerModule isDark={isDark} onDataChange={refreshGlobalData} />
                  )}
                  {activeSection === 'security' && (
                    <SecurityCenterModule onNavigate={setActiveSection} onDataChange={refreshGlobalData} />
                  )}
                  {activeSection === 'assistant' && <AiAssistantModule />}
                  {activeSection === 'wellbeing' && (
                    <DigitalWellbeingModule isDark={isDark} onDataChange={refreshGlobalData} />
                  )}
                  {activeSection === 'automation' && (
                    <SmartAutomationModule onDataChange={refreshGlobalData} />
                  )}
                  {activeSection === 'privacy' && <PrivacyCenterModule onDataChange={refreshGlobalData} />}
                  {activeSection === 'settings' && (
                    <SettingsModule
                      isDark={isDark}
                      onThemeChange={applyThemeClass}
                      onDataChange={refreshGlobalData}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            )}
          </main>
        </div>
      </div>

      {/* Real-time Notification Drawer */}
      <NotificationDrawer
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        items={notifications}
        onMarkRead={handleMarkNotifRead}
        onMarkAllRead={handleMarkAllRead}
        onDelete={handleDeleteNotif}
      />
    </div>
  );
}
