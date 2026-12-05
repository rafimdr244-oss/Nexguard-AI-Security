import React from 'react';

export const LoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading module data">
      <div className="h-36 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-28 rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
        ))}
      </div>
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-14 rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
        ))}
      </div>
    </div>
  );
};
