import React from 'react';

interface CircularGaugeProps {
  value: number;
  max?: number;
  size?: number;
  strokeWidth?: number;
  accent?: 'cyan' | 'blue' | 'violet' | 'emerald' | 'amber' | 'rose';
  label: string;
  sublabel?: string;
  displayValue?: string;
  glow?: boolean;
}

const ACCENT_MAP = {
  cyan: { start: '#06B6D4', end: '#3B82F6', shadow: 'rgba(6, 182, 212, 0.35)' },
  blue: { start: '#3B82F6', end: '#6366F1', shadow: 'rgba(59, 130, 246, 0.35)' },
  violet: { start: '#8B5CF6', end: '#06B6D4', shadow: 'rgba(139, 92, 246, 0.35)' },
  emerald: { start: '#10B981', end: '#06B6D4', shadow: 'rgba(16, 185, 129, 0.35)' },
  amber: { start: '#F59E0B', end: '#F97316', shadow: 'rgba(245, 158, 11, 0.35)' },
  rose: { start: '#F43F5E', end: '#E11D48', shadow: 'rgba(244, 63, 94, 0.35)' },
};

export const CircularGauge: React.FC<CircularGaugeProps> = ({
  value,
  max = 100,
  size = 136,
  strokeWidth = 10,
  accent = 'cyan',
  label,
  sublabel,
  displayValue,
  glow = false,
}) => {
  const id = React.useId();
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  const offset = circumference * (1 - pct);
  const colors = ACCENT_MAP[accent];

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <defs>
            <linearGradient id={`gauge-${id}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={colors.start} />
              <stop offset="100%" stopColor={colors.end} />
            </linearGradient>
          </defs>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-slate-200 dark:text-slate-800/80"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={`url(#gauge-${id})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{
              transition: 'stroke-dashoffset 700ms cubic-bezier(0.16, 1, 0.3, 1)',
              filter: glow ? `drop-shadow(0 0 8px ${colors.shadow})` : undefined,
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
          <span className="font-mono text-2xl font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
            {displayValue ?? `${Math.round(pct * 100)}%`}
          </span>
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-full">
            {label}
          </span>
        </div>
      </div>
      {sublabel && (
        <span className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">{sublabel}</span>
      )}
    </div>
  );
};
