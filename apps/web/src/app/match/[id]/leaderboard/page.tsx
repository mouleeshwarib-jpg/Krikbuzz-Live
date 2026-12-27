'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { MatchSubNav } from '@/components/match/MatchSubNav';
import { LiveScoreboard } from '@/components/match/LiveScoreboard';
import { LeaderboardTable } from '@/components/match/LeaderboardTable';
import { ErrorState, LoadingSkeleton } from '@/components/ui/StateViews';
import { useLiveMatchData } from '@/lib/useLiveMatchData';

export default function MatchLeaderboardPage() {
  const { id } = useParams<{ id: string }>();
  const { match, leaderboard, loading, error, socketStatus, reload } = useLiveMatchData(id);

  return (
    <AppShell>
      <MatchSubNav matchId={id} />
      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : error || !match ? (
        <ErrorState message={error ?? 'Match not found'} onRetry={() => void reload()} />
      ) : (
        <div className="space-y-6">
          <LiveScoreboard match={match} socketStatus={socketStatus} compact />
          <section className="space-y-3">
            <h1 className="text-xl font-bold text-white">Live Match Leaderboard</h1>
            <p className="text-xs text-slate-400">
              Updates automatically whenever an over completes and predictions are scored.
            </p>
            <LeaderboardTable entries={leaderboard} />
          </section>
        </div>
      )}
    </AppShell>
  );
}
