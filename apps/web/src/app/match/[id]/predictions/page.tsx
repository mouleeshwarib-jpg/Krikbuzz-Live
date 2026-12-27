'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { MatchSubNav } from '@/components/match/MatchSubNav';
import { LiveScoreboard } from '@/components/match/LiveScoreboard';
import { PredictionCard } from '@/components/match/PredictionCard';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/ui/StateViews';
import { useLiveMatchData } from '@/lib/useLiveMatchData';

export default function MatchPredictionsPage() {
  const { id } = useParams<{ id: string }>();
  const {
    match,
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
        <LoadingSkeleton rows={3} />
      ) : error || !match ? (
        <ErrorState message={error ?? 'Match not found'} onRetry={() => void reload()} />
      ) : (
        <div className="space-y-6">
          <LiveScoreboard match={match} socketStatus={socketStatus} compact />

          <PredictionCard
            matchId={id}
            innings={match.currentInnings}
            nextOver={clampedNextOver}
            existingPrediction={existingPred}
            onSubmitted={(pred) => setMyPredictions((prev) => [pred, ...prev])}
          />

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-white">My Prediction History</h2>
            {myPredictions.length === 0 ? (
              <EmptyState
                title="No predictions yet"
                description="Sign in and submit your pick for an upcoming over to start earning points!"
              />
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-stadium-border bg-stadium-surface/90">
                <table className="w-full min-w-[480px] text-left text-sm">
                  <thead className="border-b border-stadium-border bg-stadium-bg/70 text-xs uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Innings / Over</th>
                      <th className="px-4 py-3">Your Pick</th>
                      <th className="px-4 py-3">Actual</th>
                      <th className="px-4 py-3 text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stadium-border/60">
                    {myPredictions.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3 font-mono text-white">
                          Inn {p.innings} • Over {p.over}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-accent-bright">
                          {p.bucket}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-300">
                          {p.actualRuns !== null ? `${p.actualRuns} (${p.actualBucket})` : 'Pending'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-white">
                          {p.pointsAwarded !== null ? `+${p.pointsAwarded}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
