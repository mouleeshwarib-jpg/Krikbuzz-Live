'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BallItem, MatchDetails } from '@/lib/types';
import { EmptyState } from '@/components/ui/StateViews';

const DIST_COLORS = ['#64748b', '#38bdf8', '#22c55e', '#a855f7', '#ef4444'];

export function MatchStatistics({
  match,
  balls,
}: {
  match: MatchDetails;
  balls: BallItem[];
}) {
  // Compute runs per over for the momentum bar chart
  const overMap = new Map<number, { over: string; runs: number; wickets: number }>();
  for (const b of balls) {
    if (match.currentInnings && b.innings && b.innings !== match.currentInnings) continue;
    const row = overMap.get(b.over) ?? { over: `Ov ${b.over}`, runs: 0, wickets: 0 };
    row.runs += b.totalRuns ?? b.runs + b.extras;
    if (b.wicket) row.wickets += 1;
    overMap.set(b.over, row);
  }
  const overData = [...overMap.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);

  // Run distribution
  const dist = { dots: 0, singles: 0, fours: 0, sixes: 0, wickets: 0 };
  for (const b of balls) {
    if (b.wicket) dist.wickets += 1;
    else if (b.runs === 6) dist.sixes += 1;
    else if (b.runs === 4) dist.fours += 1;
    else if (b.runs === 0 && b.extras === 0) dist.dots += 1;
    else dist.singles += 1;
  }
  const distData = [
    { name: 'Dots', value: dist.dots },
    { name: '1-3 / Extras', value: dist.singles },
    { name: 'Fours', value: dist.fours },
    { name: 'Sixes', value: dist.sixes },
    { name: 'Wickets', value: dist.wickets },
  ].filter((d) => d.value > 0);

  // Simple transparent heuristic estimate (clearly labeled as an estimate!)
  const sb = match.scoreboard;
  let winEstimateA = 50;
  if (sb) {
    if (match.target !== null) {
      const need = match.target - sb.runs;
      const ballsLeft = Math.max(1, match.oversPerInnings * 6 - sb.legalBalls);
      const rrr = (need * 6) / ballsLeft;
      winEstimateA = Math.max(5, Math.min(95, Math.round(62 - (rrr - 8) * 6 - sb.wickets * 4)));
    } else {
      winEstimateA = Math.max(15, Math.min(85, Math.round(48 + (sb.currentRunRate - 7.5) * 4 - sb.wickets * 3)));
    }
  }
  const winEstimateB = 100 - winEstimateA;

  return (
    <div className="space-y-6">
      {/* Win Probability Estimate */}
      {sb && match.status !== 'completed' && (
        <section className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">Win Probability (Estimate)</h2>
            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-200">
              Statistical Estimate — Not a Guaranteed Fact
            </span>
          </div>
          <div className="mt-4 flex justify-between text-xs font-semibold">
            <span className="text-accent-bright">
              {sb.battingTeam.name}: {winEstimateA}%
            </span>
            <span className="text-sky-300">
              {sb.bowlingTeam.name}: {winEstimateB}%
            </span>
          </div>
          <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-stadium-bg">
            <div
              className="bg-accent-neon transition-all duration-500"
              style={{ width: `${winEstimateA}%` }}
            />
            <div
              className="bg-sky-500 transition-all duration-500"
              style={{ width: `${winEstimateB}%` }}
            />
          </div>
        </section>
      )}

      {balls.length === 0 ? (
        <EmptyState
          title="No match analytics yet"
          description="Charts and scorecards will populate automatically once deliveries are recorded."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-5">
            <h2 className="mb-4 text-sm font-bold text-white">Runs Per Over (Momentum)</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overData}>
                  <CartesianGrid stroke="#1f2b47" strokeDasharray="3 3" />
                  <XAxis dataKey="over" stroke="#94a3b8" fontSize={12} />
                  <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0e1525',
                      borderColor: '#1f2b47',
                      borderRadius: '12px',
                      color: '#f8fafc',
                    }}
                  />
                  <Bar dataKey="runs" fill="#22c55e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-5">
            <h2 className="mb-4 text-sm font-bold text-white">Delivery Distribution</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={distData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={86}
                    paddingAngle={3}
                  >
                    {distData.map((entry, idx) => (
                      <Cell key={entry.name} fill={DIST_COLORS[idx % DIST_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0e1525',
                      borderColor: '#1f2b47',
                      borderRadius: '12px',
                      color: '#f8fafc',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {/* Batting & Bowling Scorecards */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="overflow-x-auto rounded-2xl border border-stadium-border bg-stadium-surface/90">
          <h2 className="border-b border-stadium-border px-5 py-3 text-sm font-bold text-white">
            Batting Stats
          </h2>
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-stadium-bg/60 text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Batter</th>
                <th className="px-3 py-2.5 text-right">R</th>
                <th className="px-3 py-2.5 text-right">B</th>
                <th className="px-3 py-2.5 text-right">4s</th>
                <th className="px-3 py-2.5 text-right">6s</th>
                <th className="px-4 py-2.5 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stadium-border/60">
              {match.battingStats.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    No batting data recorded yet.
                  </td>
                </tr>
              ) : (
                match.battingStats.map((p) => (
                  <tr key={p.playerId}>
                    <td className="px-4 py-2.5 font-medium text-white">
                      {p.name}{' '}
                      <span className="text-[11px] text-slate-500">
                        {p.isOut ? 'out' : '*'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-white">{p.runs}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-300">{p.balls}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-300">{p.fours}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-300">{p.sixes}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-accent-bright">{p.strikeRate.toFixed(1)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>

        <section className="overflow-x-auto rounded-2xl border border-stadium-border bg-stadium-surface/90">
          <h2 className="border-b border-stadium-border px-5 py-3 text-sm font-bold text-white">
            Bowling Stats
          </h2>
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-stadium-bg/60 text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Bowler</th>
                <th className="px-3 py-2.5 text-right">O</th>
                <th className="px-3 py-2.5 text-right">R</th>
                <th className="px-3 py-2.5 text-right">W</th>
                <th className="px-4 py-2.5 text-right">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stadium-border/60">
              {match.bowlingStats.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    No bowling data recorded yet.
                  </td>
                </tr>
              ) : (
                match.bowlingStats.map((bw) => (
                  <tr key={bw.playerId}>
                    <td className="px-4 py-2.5 font-medium text-white">{bw.name}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-300">{bw.overs}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-300">{bw.runsConceded}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-accent-bright">{bw.wickets}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-200">{bw.economy.toFixed(2)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
