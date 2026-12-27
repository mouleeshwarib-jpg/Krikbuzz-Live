'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Calendar,
  Flame,
  Globe,
  MapPin,
  RefreshCw,
  Shield,
  Target,
  Trophy,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '@/components/AppShell';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/ui/StateViews';
import { apiFetch } from '@/lib/api';
import { cleanInningLabel, type ExternalMatch } from '@/components/match/OfficialLiveScores';

interface BattingRow {
  batsmanName: string;
  dismissalText: string;
  isNotOut: boolean;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
}

interface BowlingRow {
  bowlerName: string;
  overs: number;
  maidens: number;
  runs: number;
  wickets: number;
  noBalls: number;
  wides: number;
  economy: number;
}

interface CatchingRow {
  playerName: string;
  catches: number;
  stumped: number;
  runOuts: number;
}

interface ScorecardInnings {
  inning: string;
  batting: BattingRow[];
  bowling: BowlingRow[];
  catching: CatchingRow[];
  extras: {
    total: number;
    byes?: number;
    legByes?: number;
    wides?: number;
    noBalls?: number;
    penalty?: number;
    derived: boolean;
  };
  totalRuns: number;
  totalWickets: number;
  totalOvers: number;
  runRate: number;
}

interface ScorecardResponse {
  configured: boolean;
  cached: boolean;
  fetchedAt: string;
  quota?: { hitsToday?: number; hitsLimit?: number };
  match: ExternalMatch | null;
  scorecard: ScorecardInnings[];
  message?: string;
}

export default function OfficialMatchDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<ScorecardResponse | null>(null);
  const [activeInningsIdx, setActiveInningsIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        const res = await apiFetch<ScorecardResponse>(
          `/api/matches/external/${encodeURIComponent(id)}/scorecard`,
          { token: null }
        );
        if (!res.match) {
          setError(res.message ?? 'Official match scorecard unavailable.');
        } else {
          setData(res);
          setError(null);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to fetch match scorecard.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id]
  );

  useEffect(() => {
    void load(false);
    const interval = setInterval(() => void load(true), 60_000);
    return () => clearInterval(interval);
  }, [load]);

  const match = data?.match ?? null;
  const scorecard = data?.scorecard ?? [];
  const activeInnings = scorecard[activeInningsIdx] ?? scorecard[0] ?? null;

  const totalFours = activeInnings?.batting.reduce((s, b) => s + b.fours, 0) ?? 0;
  const totalSixes = activeInnings?.batting.reduce((s, b) => s + b.sixes, 0) ?? 0;
  const totalMaidens = activeInnings?.bowling.reduce((s, bw) => s + bw.maidens, 0) ?? 0;

  const chartData =
    activeInnings?.batting
      .slice()
      .sort((a, b) => b.runs - a.runs)
      .slice(0, 6)
      .map((b) => ({
        name: b.batsmanName.split(' ').slice(-1)[0] ?? b.batsmanName,
        runs: b.runs,
      })) ?? [];

  return (
    <AppShell>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/matches"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Live Scores
        </Link>
        <div className="flex items-center gap-2.5">
          {data?.quota?.hitsToday !== undefined && data?.quota?.hitsLimit !== undefined && (
            <span className="hidden rounded-full border border-stadium-border bg-stadium-surface px-2.5 py-1 font-mono text-[11px] text-slate-400 sm:inline-flex">
              Quota {data.quota.hitsToday}/{data.quota.hitsLimit}
            </span>
          )}
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void load(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stadium-border bg-stadium-surface px-3 py-1.5 text-xs font-semibold text-white hover:border-accent-neon/40 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : error || !match ? (
        <ErrorState message={error ?? 'Match not found'} onRetry={() => void load(false)} />
      ) : (
        <div className="space-y-6">
          {/* Hero Score Card */}
          <section className="relative overflow-hidden rounded-3xl border border-stadium-border bg-gradient-to-br from-stadium-card via-stadium-surface to-[#0a1324] p-6 shadow-2xl sm:p-8">
            <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-accent-neon/10 blur-3xl" />

            <div className="relative flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold uppercase ${
                  match.lifecycle === 'live'
                    ? 'border border-accent-neon/40 bg-accent-neon/15 text-accent-bright'
                    : 'border border-slate-600/50 bg-slate-800/70 text-slate-300'
                }`}
              >
                {match.lifecycle === 'live' && (
                  <span className="live-dot h-2 w-2 rounded-full bg-accent-bright" aria-hidden="true" />
                )}
                {match.lifecycle === 'live' ? 'Official Live' : match.lifecycle}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-stadium-border bg-stadium-bg/70 px-2.5 py-1 text-xs text-slate-300">
                <Globe className="h-3.5 w-3.5 text-accent-bright" aria-hidden="true" />
                {match.matchType} • CricketData.org
              </span>
              {data?.fetchedAt && (
                <span className="ml-auto font-mono text-[11px] text-slate-500">
                  Updated {new Date(data.fetchedAt).toLocaleTimeString()}
                  {data.cached ? ' • cached' : ' • fresh'}
                </span>
              )}
            </div>

            <h1 className="relative mt-4 text-2xl font-extrabold text-white sm:text-3xl">
              {match.name}
            </h1>

            <div className="relative mt-2 flex flex-wrap gap-4 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {match.venue}
              </span>
              {match.dateTimeGMT && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  {new Date(match.dateTimeGMT).toLocaleString()}
                </span>
              )}
            </div>

            {match.tossWinner && (
              <p className="relative mt-4 inline-flex items-center gap-2 rounded-xl border border-stadium-border bg-stadium-bg/60 px-3.5 py-2 text-xs text-slate-300">
                <Trophy className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                Toss: <strong className="text-white">{match.tossWinner}</strong> opted to{' '}
                <strong className="text-accent-bright">{match.tossChoice ?? 'play'}</strong>
              </p>
            )}

            <div className="relative mt-6 grid gap-4 sm:grid-cols-2">
              {match.score.length > 0 ? (
                match.score.map((s, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border border-stadium-border bg-stadium-bg/75 p-5"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {cleanInningLabel(s.inning)}
                    </p>
                    <p className="mt-2 font-mono text-4xl font-extrabold text-white">
                      {s.runs}/{s.wickets}{' '}
                      <span className="text-xl font-normal text-slate-400">({s.overs} ov)</span>
                    </p>
                  </div>
                ))
              ) : (
                <p className="rounded-2xl border border-stadium-border bg-stadium-bg/60 p-5 text-sm text-slate-400 sm:col-span-2">
                  Scorecard updates will appear here once play begins.
                </p>
              )}
            </div>

            <p className="relative mt-6 inline-flex items-center rounded-xl border border-accent-neon/35 bg-accent-neon/10 px-4 py-2 text-sm font-semibold text-accent-bright">
              {match.statusText}
            </p>
          </section>

          {/* Detailed Innings Scorecard */}
          {scorecard.length === 0 ? (
            <EmptyState
              title="Detailed scorecard not yet published"
              description="CricketData.org hasn't posted ball-by-ball player stats for this match yet. Check back after the next refresh."
            />
          ) : (
            <>
              {/* Innings Selector Tabs */}
              {scorecard.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Innings">
                  {scorecard.map((card, idx) => (
                    <button
                      key={card.inning}
                      type="button"
                      role="tab"
                      aria-selected={activeInningsIdx === idx}
                      onClick={() => setActiveInningsIdx(idx)}
                      className={`shrink-0 rounded-xl border px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                        activeInningsIdx === idx
                          ? 'border-accent-neon/50 bg-accent-neon/15 text-accent-bright'
                          : 'border-stadium-border bg-stadium-surface text-slate-300 hover:text-white'
                      }`}
                    >
                      {card.inning} ({card.totalRuns}/{card.totalWickets})
                    </button>
                  ))}
                </div>
              )}

              {activeInnings && (
                <div className="space-y-6">
                  {/* KPI Run Details Strip */}
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <div className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-4">
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">Run Rate</p>
                      <p className="mt-1 font-mono text-2xl font-bold text-accent-bright">
                        {activeInnings.runRate.toFixed(2)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-4">
                      <p className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-slate-400">
                        <Flame className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                        Fours / Sixes
                      </p>
                      <p className="mt-1 font-mono text-2xl font-bold text-white">
                        {totalFours} <span className="text-slate-500">/</span> {totalSixes}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-4">
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">Extras</p>
                      <p className="mt-1 font-mono text-2xl font-bold text-white">
                        {activeInnings.extras.total}
                      </p>
                      {!activeInnings.extras.derived ? (
                        <p className="text-[10px] text-slate-400">
                          b {activeInnings.extras.byes ?? 0}, lb {activeInnings.extras.legByes ?? 0}, w{' '}
                          {activeInnings.extras.wides ?? 0}, nb {activeInnings.extras.noBalls ?? 0}
                        </p>
                      ) : (
                        <p className="text-[10px] text-slate-500">Total − bat runs</p>
                      )}
                    </div>
                    <div className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-4">
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">Overs</p>
                      <p className="mt-1 font-mono text-2xl font-bold text-white">
                        {activeInnings.totalOvers}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-4">
                      <p className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-slate-400">
                        <Target className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                        Maidens
                      </p>
                      <p className="mt-1 font-mono text-2xl font-bold text-white">{totalMaidens}</p>
                    </div>
                  </div>

                  {/* Full Batting Scorecard */}
                  <section className="overflow-x-auto rounded-2xl border border-stadium-border bg-stadium-surface/90">
                    <div className="flex items-center justify-between border-b border-stadium-border px-5 py-3.5">
                      <h2 className="text-sm font-bold text-white sm:text-base">
                        Batting — {activeInnings.inning}
                      </h2>
                      <span className="font-mono text-xs text-accent-bright">
                        Total: {activeInnings.totalRuns}/{activeInnings.totalWickets} ({activeInnings.totalOvers} ov)
                      </span>
                    </div>
                    <table className="w-full min-w-[600px] text-left text-xs sm:text-sm">
                      <thead className="bg-stadium-bg/70 text-[11px] uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="px-5 py-3">Batter</th>
                          <th className="px-3 py-3 text-right">R</th>
                          <th className="px-3 py-3 text-right">B</th>
                          <th className="px-3 py-3 text-right">4s</th>
                          <th className="px-3 py-3 text-right">6s</th>
                          <th className="px-5 py-3 text-right">SR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stadium-border/60">
                        {activeInnings.batting.map((b, idx) => (
                          <tr key={`${b.batsmanName}-${idx}`} className="hover:bg-stadium-card/50">
                            <td className="px-5 py-3">
                              <p
                                className={`font-semibold ${
                                  b.isNotOut ? 'text-accent-bright' : 'text-white'
                                }`}
                              >
                                {b.batsmanName}
                                {b.isNotOut ? ' *' : ''}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-400">
                                {b.dismissalText}
                              </p>
                            </td>
                            <td className="px-3 py-3 text-right font-mono text-base font-bold text-white">
                              {b.runs}
                            </td>
                            <td className="px-3 py-3 text-right font-mono text-slate-300">
                              {b.balls}
                            </td>
                            <td className="px-3 py-3 text-right font-mono text-slate-300">
                              {b.fours}
                            </td>
                            <td className="px-3 py-3 text-right font-mono text-slate-300">
                              {b.sixes}
                            </td>
                            <td className="px-5 py-3 text-right font-mono text-accent-bright">
                              {b.strikeRate.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-stadium-bg/40 font-mono text-xs">
                          <td className="px-5 py-2.5 text-slate-300">Extras</td>
                          <td className="px-3 py-2.5 text-right font-bold text-white">
                            {activeInnings.extras.total}
                          </td>
                          <td colSpan={4} className="px-3 py-2.5 text-slate-400">
                            {!activeInnings.extras.derived
                              ? `(b ${activeInnings.extras.byes ?? 0}, lb ${activeInnings.extras.legByes ?? 0}, w ${activeInnings.extras.wides ?? 0}, nb ${activeInnings.extras.noBalls ?? 0}, p ${activeInnings.extras.penalty ?? 0})`
                              : '(Extras calculated from innings total − batter runs)'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </section>

                  {/* Full Bowling Scorecard */}
                  <section className="overflow-x-auto rounded-2xl border border-stadium-border bg-stadium-surface/90">
                    <div className="border-b border-stadium-border px-5 py-3.5">
                      <h2 className="text-sm font-bold text-white sm:text-base">Bowling</h2>
                    </div>
                    <table className="w-full min-w-[560px] text-left text-xs sm:text-sm">
                      <thead className="bg-stadium-bg/70 text-[11px] uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="px-5 py-3">Bowler</th>
                          <th className="px-3 py-3 text-right">O</th>
                          <th className="px-3 py-3 text-right">M</th>
                          <th className="px-3 py-3 text-right">R</th>
                          <th className="px-3 py-3 text-right">W</th>
                          <th className="px-3 py-3 text-right">NB</th>
                          <th className="px-3 py-3 text-right">WD</th>
                          <th className="px-5 py-3 text-right">Econ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stadium-border/60">
                        {activeInnings.bowling.map((bw, idx) => (
                          <tr key={`${bw.bowlerName}-${idx}`} className="hover:bg-stadium-card/50">
                            <td className="px-5 py-3 font-semibold text-white">{bw.bowlerName}</td>
                            <td className="px-3 py-3 text-right font-mono text-slate-300">{bw.overs}</td>
                            <td className="px-3 py-3 text-right font-mono text-slate-300">{bw.maidens}</td>
                            <td className="px-3 py-3 text-right font-mono text-slate-200">{bw.runs}</td>
                            <td className="px-3 py-3 text-right font-mono text-base font-bold text-accent-bright">
                              {bw.wickets}
                            </td>
                            <td className="px-3 py-3 text-right font-mono text-slate-400">{bw.noBalls}</td>
                            <td className="px-3 py-3 text-right font-mono text-slate-400">{bw.wides}</td>
                            <td className="px-5 py-3 text-right font-mono text-slate-200">
                              {bw.economy.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>

                  {/* Top Scorers Chart & Fielding Summary */}
                  <div className="grid gap-6 lg:grid-cols-2">
                    {chartData.length > 0 && (
                      <section className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-5">
                        <h2 className="mb-4 text-sm font-bold text-white">Top Run Scorers</h2>
                        <div className="h-56 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chartData}>
                              <CartesianGrid stroke="#1f2b47" strokeDasharray="3 3" />
                              <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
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
                    )}

                    {activeInnings.catching.length > 0 && (
                      <section className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-5">
                        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
                          <Shield className="h-4 w-4 text-accent-bright" aria-hidden="true" />
                          Fielding &amp; Catching
                        </h2>
                        <div className="divide-y divide-stadium-border/60 text-xs sm:text-sm">
                          {activeInnings.catching.map((c, idx) => (
                            <div
                              key={`${c.playerName}-${idx}`}
                              className="flex items-center justify-between py-2.5"
                            >
                              <span className="font-medium text-white">{c.playerName}</span>
                              <span className="font-mono text-slate-300">
                                {c.catches}c • {c.stumped}st • {c.runOuts}ro
                              </span>
                            </div>
                          ))}
                        </div>
                      </section>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </AppShell>
  );
}
