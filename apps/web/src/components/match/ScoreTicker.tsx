'use client';

import Link from 'next/link';
import type { MatchListItem } from '@/lib/types';
import { MatchStatusBadge } from '@/components/ui/StateViews';

export function ScoreTicker({ matches }: { matches: MatchListItem[] }) {
  if (matches.length === 0) return null;

  return (
    <div className="flex gap-3 overflow-x-auto pb-2" aria-label="Live score ticker">
      {matches.map((m) => (
        <Link
          key={m.id}
          href={`/match/${m.id}`}
          className="flex min-w-[230px] shrink-0 items-center justify-between rounded-xl border border-stadium-border bg-stadium-surface/90 px-3.5 py-2.5 transition hover:border-accent-neon/40"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <MatchStatusBadge status={m.status} />
              <span className="text-[11px] text-slate-400">{m.format}</span>
            </div>
            <p className="mt-1 truncate text-sm font-semibold text-white">
              {m.teamA.code} vs {m.teamB.code}
            </p>
          </div>
          {m.scoreboard && (
            <div className="text-right font-mono">
              <p className="text-sm font-bold text-white">
                {m.scoreboard.runs}/{m.scoreboard.wickets}
              </p>
              <p className="text-[11px] text-slate-400">({m.scoreboard.overs})</p>
            </div>
          )}
        </Link>
      ))}
    </div>
  );
}
