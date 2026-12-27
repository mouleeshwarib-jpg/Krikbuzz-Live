'use client';

import { AppShell } from '@/components/AppShell';
import { OfficialLiveScores } from '@/components/match/OfficialLiveScores';

export default function MatchesDashboardPage() {
  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white sm:text-3xl">Official Live Scores</h1>
        <p className="mt-1 text-sm text-slate-400">
          Real-world international and domestic matches streaming live from CricketData.org.
        </p>
      </div>

      <OfficialLiveScores limit={60} defaultFilter="live" />
    </AppShell>
  );
}
