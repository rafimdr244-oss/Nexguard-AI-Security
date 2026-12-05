import React from 'react';
import { Bell, CheckCheck, ShieldAlert, AlertTriangle, CheckCircle2, Info, Trash2, X } from 'lucide-react';
import type { NotificationItem } from '../types';

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
  items: NotificationItem[];
  onMarkRead: (id: number) => void;
  onMarkAllRead: () => void;
  onDelete: (id: number) => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  open,
  onClose,
  items,
  onMarkRead,
  onMarkAllRead,
  onDelete,
}) => {
  if (!open) return null;

  const unreadCount = items.filter((n) => !n.is_read).length;

  const renderIcon = (severity: NotificationItem['severity']) => {
    switch (severity) {
      case 'danger':
        return <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />;
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />;
      default:
        return <Info className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        aria-label="Notification Center"
        className="relative z-10 w-full max-w-md h-full bg-white dark:bg-[#0B1222] border-l border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Notifications</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {unreadCount} unread · {items.length} total
            </p>
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Close notifications"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200/80 dark:divide-slate-800/80">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center px-8 py-16">
              <Bell className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-3" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">All caught up</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                New security alerts, storage reminders, and activity milestones appear here in real time.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className={`px-6 py-4 transition-colors ${
                  item.is_read
                    ? 'bg-transparent opacity-80'
                    : 'bg-cyan-500/[0.04] dark:bg-cyan-500/[0.06]'
                }`}
              >
                <div className="flex items-start gap-3">
                  {renderIcon(item.severity)}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {item.title}
                      </p>
                      <button
                        onClick={() => onDelete(item.id)}
                        aria-label="Dismiss notification"
                        className="p-1 text-slate-400 hover:text-rose-500 transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {item.message}
                    </p>
                    <div className="flex items-center justify-between mt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        {item.category} · {new Date(item.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                      {!item.is_read && (
                        <button
                          onClick={() => onMarkRead(item.id)}
                          className="text-cyan-600 dark:text-cyan-400 font-medium hover:underline"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};
