'use client';

import { Trophy } from 'lucide-react';
import type { LeaderboardEntryDTO } from '@/lib/types';
import { EmptyState } from '@/components/ui/StateViews';

export function LeaderboardTable({ entries }: { entries: LeaderboardEntryDTO[] }) {
  if (entries.length === 0) {
    return (
      <EmptyState
        title="No leaderboard entries yet"
        description="Predictions are scored at the end of every over. Make a pick before an over starts to claim #1!"
      />
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-stadium-border bg-stadium-surface/90">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="border-b border-stadium-border bg-stadium-bg/70 text-xs uppercase tracking-wider text-slate-400">
          <tr>
            <th className="px-4 py-3">Rank</th>
            <th className="px-4 py-3">Fan</th>
            <th className="px-4 py-3 text-right">Points</th>
            <th className="px-4 py-3 text-right">Correct</th>
            <th className="px-4 py-3 text-right">Total</th>
            <th className="px-4 py-3 text-right">Accuracy</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stadium-border/60">
          {entries.map((row) => (
            <tr key={row.userId} className="transition hover:bg-stadium-card/60">
              <td className="px-4 py-3 font-mono font-bold text-white">
                {row.rank === 1 ? (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Trophy className="h-4 w-4" aria-hidden="true" />1
                  </span>
                ) : (
                  row.rank
                )}
              </td>
              <td className="px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-neon/20 text-xs font-bold text-accent-bright">
                    {row.username.slice(0, 1).toUpperCase()}
                  </div>
                  <span className="font-medium text-white">{row.username}</span>
                </div>
              </td>
              <td className="px-4 py-3 text-right font-mono font-bold text-accent-bright">
                {row.totalPoints}
              </td>
              <td className="px-4 py-3 text-right font-mono text-slate-200">
                {row.correctPredictions}
              </td>
              <td className="px-4 py-3 text-right font-mono text-slate-400">
                {row.totalPredictions}
              </td>
              <td className="px-4 py-3 text-right font-mono text-slate-200">
                {row.accuracyPercentage.toFixed(1)}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
