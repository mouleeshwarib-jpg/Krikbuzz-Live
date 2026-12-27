'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { MatchSubNav } from '@/components/match/MatchSubNav';
import { LiveScoreboard } from '@/components/match/LiveScoreboard';
import { AskMatchAssistant } from '@/components/match/AskMatchAssistant';
import { ErrorState, LoadingSkeleton } from '@/components/ui/StateViews';
import { useLiveMatchData } from '@/lib/useLiveMatchData';

export default function MatchAskPage() {
  const { id } = useParams<{ id: string }>();
  const { match, loading, error, socketStatus, reload } = useLiveMatchData(id);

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
          <AskMatchAssistant matchId={id} />
        </div>
      )}
    </AppShell>
  );
}
