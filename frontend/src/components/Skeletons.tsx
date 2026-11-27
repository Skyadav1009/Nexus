import React from 'react';

export const EventCardSkeleton: React.FC = () => (
  <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse">
    <div className="aspect-[4/3] bg-slate-200 dark:bg-slate-800" />
    <div className="p-5 space-y-3">
      <div className="h-3 w-32 rounded bg-slate-200 dark:bg-slate-800" />
      <div className="h-5 w-4/5 rounded bg-slate-200 dark:bg-slate-800" />
      <div className="h-3 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
      <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
      <div className="pt-2">
        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800" />
      </div>
    </div>
  </div>
);

export const TableRowSkeleton: React.FC<{ cols?: number }> = ({ cols = 5 }) => (
  <tr className="animate-pulse">
    {Array.from({ length: cols }).map((_, idx) => (
      <td key={idx} className="px-4 py-3.5">
        <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-800" />
      </td>
    ))}
  </tr>
);
