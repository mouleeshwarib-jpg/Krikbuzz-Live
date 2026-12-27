'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { MatchSubNav } from '@/components/match/MatchSubNav';
import { LiveScoreboard } from '@/components/match/LiveScoreboard';
import { BallCommentary } from '@/components/match/BallCommentary';
import { PredictionCard } from '@/components/match/PredictionCard';
import { LeaderboardTable } from '@/components/match/LeaderboardTable';
import { FanChatPanel } from '@/components/match/FanChatPanel';
import { ErrorState, LoadingSkeleton } from '@/components/ui/StateViews';
import { useLiveMatchData } from '@/lib/useLiveMatchData';

export default function MatchCentrePage() {
  const { id } = useParams<{ id: string }>();
  const {
    match,
    commentary,
    chatMessages,
    setChatMessages,
    leaderboard,
    myPredictions,
    setMyPredictions,
    loading,
    error,
    socketStatus,
    reload,
  } = useLiveMatchData(id);

  const nextOver = match?.scoreboard
    ? Math.floor(match.scoreboard.legalBalls / 6) + (match.scoreboard.legalBalls % 6 > 0 ? 2 : 1)
    : 1;
  const clampedNextOver = Math.min(match?.oversPerInnings ?? 20, nextOver);
  const existingPred = myPredictions.find(
    (p) => p.innings === (match?.currentInnings ?? 1) && p.over === clampedNextOver
  );

  return (
    <AppShell>
      <MatchSubNav matchId={id} />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error || !match ? (
        <ErrorState message={error ?? 'Match not found'} onRetry={() => void reload()} />
      ) : (
        <div className="space-y-6">
          <LiveScoreboard match={match} socketStatus={socketStatus} />

          <div className="grid gap-6 xl:grid-cols-[1.45fr_1fr]">
            <div className="space-y-6">
              <PredictionCard
                matchId={id}
                innings={match.currentInnings}
                nextOver={clampedNextOver}
                existingPrediction={existingPred}
                onSubmitted={(pred) => setMyPredictions((prev) => [pred, ...prev])}
              />

              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-white">Latest Commentary</h2>
                  <Link
                    href={`/match/${id}/commentary`}
                    className="text-xs font-semibold text-accent-bright hover:underline"
                  >
                    Full feed →
                  </Link>
                </div>
                <BallCommentary items={commentary.slice(0, 6)} />
              </section>
            </div>

            <div className="space-y-6">
              <FanChatPanel
                matchId={id}
                messages={chatMessages}
                onNewMessage={(msg) =>
                  setChatMessages((prev) =>
                    prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
                  )
                }
              />

              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-white">Top Predictors</h2>
                  <Link
                    href={`/match/${id}/leaderboard`}
                    className="text-xs font-semibold text-accent-bright hover:underline"
                  >
                    View all →
                  </Link>
                </div>
                <LeaderboardTable entries={leaderboard.slice(0, 5)} />
              </section>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
