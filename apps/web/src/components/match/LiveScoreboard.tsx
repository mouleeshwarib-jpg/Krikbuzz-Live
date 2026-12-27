'use client';

import { motion } from 'framer-motion';
import { MapPin, Target } from 'lucide-react';
import type { MatchListItem } from '@/lib/types';
import type { SocketConnectionStatus } from '@/lib/useMatchSocket';
import { ConnectionStatus, MatchStatusBadge } from '@/components/ui/StateViews';
import { BallTimeline } from './BallTimeline';

export function LiveScoreboard({
  match,
  socketStatus,
  compact = false,
}: {
  match: MatchListItem;
  socketStatus?: SocketConnectionStatus;
  compact?: boolean;
}) {
  const sb = match.scoreboard;

  return (
    <motion.section
      layout
      className="relative overflow-hidden rounded-3xl border border-stadium-border bg-gradient-to-br from-stadium-card via-stadium-surface to-[#0a1324] p-5 shadow-2xl sm:p-7"
    >
      {/* Subtle neon stadium glow */}
      <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-accent-neon/10 blur-3xl" />

      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <MatchStatusBadge status={match.status} />
          <span className="rounded-full border border-stadium-border bg-stadium-bg/70 px-2.5 py-0.5 text-xs font-medium text-slate-300">
            {match.format} • Innings {match.currentInnings}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            {match.venue}
          </span>
        </div>
        {socketStatus && <ConnectionStatus status={socketStatus} />}
      </div>

      <h1 className={`relative mt-3 font-bold tracking-tight text-white ${compact ? 'text-xl' : 'text-2xl sm:text-3xl'}`}>
        {match.teamA.flagEmoji} {match.teamA.name} <span className="text-slate-500">vs</span>{' '}
        {match.teamB.flagEmoji} {match.teamB.name}
      </h1>

      {sb ? (
        <div className="relative mt-6 grid gap-6 md:grid-cols-[1.2fr_1fr] md:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-accent-bright">
              {sb.battingTeam.flagEmoji} {sb.battingTeam.name} Batting
            </p>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="font-mono text-5xl font-extrabold tracking-tight text-white sm:text-6xl">
                {sb.runs}/{sb.wickets}
              </span>
              <span className="font-mono text-2xl font-medium text-slate-300">
                ({sb.overs})
              </span>
            </div>

            {match.resultText ? (
              <p className="mt-3 inline-flex items-center rounded-xl border border-accent-neon/30 bg-accent-neon/10 px-3 py-1.5 text-sm font-semibold text-accent-bright">
                {match.resultText}
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-3 text-sm text-slate-300">
                <span className="rounded-lg bg-stadium-bg/70 px-3 py-1 font-mono">
                  CRR <strong className="text-white">{sb.currentRunRate.toFixed(2)}</strong>
                </span>
                {match.target !== null && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-3 py-1 font-mono text-amber-200">
                    <Target className="h-3.5 w-3.5" aria-hidden="true" />
                    Target <strong>{match.target}</strong>
                  </span>
                )}
                {sb.requiredRunRate !== null && (
                  <span className="rounded-lg bg-stadium-bg/70 px-3 py-1 font-mono">
                    RRR <strong className="text-accent-bright">{sb.requiredRunRate.toFixed(2)}</strong>
                  </span>
                )}
                <span className="rounded-lg bg-stadium-bg/70 px-3 py-1 font-mono text-slate-400">
                  Extras {sb.extras.total}
                </span>
              </div>
            )}
          </div>

          {!compact && (
            <div className="grid grid-cols-1 gap-2 rounded-2xl border border-stadium-border bg-stadium-bg/60 p-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-500">Striker *</p>
                <p className="truncate font-semibold text-white">
                  {sb.striker?.name ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-500">Non-Striker</p>
                <p className="truncate font-medium text-slate-300">
                  {sb.nonStriker?.name ?? '—'}
                </p>
              </div>
              <div className="border-t border-stadium-border/70 pt-2 sm:col-span-2">
                <p className="text-[11px] uppercase tracking-wider text-slate-500">Bowling</p>
                <p className="truncate font-semibold text-accent-bright">
                  {sb.bowler?.name ?? '—'}
                </p>
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-5 text-sm text-slate-400">Match has not started yet.</p>
      )}

      {!compact && (
        <div className="relative mt-6 border-t border-stadium-border/70 pt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Recent Balls
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              SEQ #{match.lastSeq}
            </span>
          </div>
          <BallTimeline balls={match.recentBalls} />
        </div>
      )}
    </motion.section>
  );
}
