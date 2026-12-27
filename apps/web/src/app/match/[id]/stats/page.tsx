'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { MatchSubNav } from '@/components/match/MatchSubNav';
import { LiveScoreboard } from '@/components/match/LiveScoreboard';
import { MatchStatistics } from '@/components/match/MatchStatistics';
import { ErrorState, LoadingSkeleton } from '@/components/ui/StateViews';
import { useLiveMatchData } from '@/lib/useLiveMatchData';

export default function MatchStatsPage() {
  const { id } = useParams<{ id: string }>();
  const { match, balls, loading, error, socketStatus, reload } = useLiveMatchData(id);

  return (
    <AppShell>
      <MatchSubNav matchId={id} />
      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error || !match ? (
        <ErrorState message={error ?? 'Match not found'} onRetry={() => void reload()} />
      ) : (
        <div className="space-y-6">
          <LiveScoreboard match={match} socketStatus={socketStatus} compact />
          <MatchStatistics match={match} balls={balls} />
        </div>
      )}
    </AppShell>
  );
}
