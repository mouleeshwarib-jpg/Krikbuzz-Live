'use client';

import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import type { MatchListItem } from '@/lib/types';
import { MatchStatusBadge } from '@/components/ui/StateViews';
import { BallTimeline } from './BallTimeline';

export function LiveMatchCard({ match }: { match: MatchListItem }) {
  const sb = match.scoreboard;

  return (
    <Link
      href={`/match/${match.id}`}
      className="group flex flex-col justify-between rounded-2xl border border-stadium-border bg-stadium-surface/90 p-5 transition hover:-translate-y-0.5 hover:border-accent-neon/50 hover:shadow-xl hover:shadow-accent-neon/5"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <MatchStatusBadge status={match.status} />
          <span className="font-mono text-xs text-slate-400">{match.format}</span>
        </div>

        <h3 className="mt-3 text-lg font-bold text-white group-hover:text-accent-bright">
          {match.teamA.flagEmoji} {match.teamA.name} vs {match.teamB.flagEmoji} {match.teamB.name}
        </h3>
        <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-400">
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          {match.venue}
        </p>

        {sb ? (
          <div className="mt-4 flex items-end justify-between rounded-xl border border-stadium-border/70 bg-stadium-bg/70 px-4 py-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                {sb.battingTeam.code} Batting
              </p>
              <p className="font-mono text-2xl font-bold text-white">
                {sb.runs}/{sb.wickets}{' '}
                <span className="text-sm font-normal text-slate-400">({sb.overs})</span>
              </p>
            </div>
            <div className="text-right font-mono text-xs text-slate-400">
              <p>
                CRR <span className="font-semibold text-white">{sb.currentRunRate.toFixed(2)}</span>
              </p>
              {match.target !== null && (
                <p className="text-amber-300">Target {match.target}</p>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-stadium-border/70 bg-stadium-bg/50 px-4 py-3 text-sm text-slate-400">
            Starts {new Date(match.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </div>
        )}

        {match.resultText && (
          <p className="mt-3 text-sm font-semibold text-accent-bright">{match.resultText}</p>
        )}

        {match.recentBalls.length > 0 && (
          <div className="mt-4">
            <BallTimeline balls={match.recentBalls.slice(-6)} />
          </div>
        )}
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-stadium-border/60 pt-3 text-xs font-semibold text-accent-bright">
        <span>Open Match Centre</span>
        <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" aria-hidden="true" />
      </div>
    </Link>
  );
}
