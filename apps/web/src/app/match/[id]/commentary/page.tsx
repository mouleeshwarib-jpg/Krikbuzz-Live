'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { MatchSubNav } from '@/components/match/MatchSubNav';
import { LiveScoreboard } from '@/components/match/LiveScoreboard';
import { BallCommentary } from '@/components/match/BallCommentary';
import { ErrorState, LoadingSkeleton } from '@/components/ui/StateViews';
import { useLiveMatchData } from '@/lib/useLiveMatchData';

export default function MatchCommentaryPage() {
  const { id } = useParams<{ id: string }>();
  const { match, commentary, loading, error, socketStatus, reload } = useLiveMatchData(id);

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
          <section className="space-y-3">
            <h1 className="text-xl font-bold text-white">Ball-by-Ball Commentary</h1>
            <BallCommentary items={commentary} />
          </section>
        </div>
      )}
    </AppShell>
  );
}
