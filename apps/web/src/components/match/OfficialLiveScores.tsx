'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ExternalLink, Globe, MapPin, RefreshCw } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { EmptyState, LoadingSkeleton } from '@/components/ui/StateViews';

export interface ExternalMatch {
  id: string;
  name: string;
  matchType: string;
  statusText: string;
  venue: string;
  dateTimeGMT: string | null;
  lifecycle: 'live' | 'upcoming' | 'completed';
  teams: string[];
  teamInfo: { name: string; shortName: string; img?: string | null }[];
  score: { runs: number; wickets: number; overs: number; inning: string }[];
  tossWinner?: string | null;
  tossChoice?: string | null;
}

export interface ExternalFeedResponse {
  configured: boolean;
  provider: string;
  cached: boolean;
  fetchedAt: string;
  quota?: { hitsToday?: number; hitsLimit?: number };
  matches: ExternalMatch[];
  message?: string;
}

export function cleanInningLabel(inning: string): string {
  return inning.replace(/,([^,]+)(?=\s+Inning)/i, '').trim();
}

export function OfficialLiveScores({
  limit = 50,
  defaultFilter = 'live',
}: {
  limit?: number;
  defaultFilter?: 'all' | 'live' | 'completed';
}) {
  const [data, setData] = useState<ExternalFeedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'all' | 'live' | 'completed'>(defaultFilter);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await apiFetch<ExternalFeedResponse>('/api/matches/external', {
        token: null,
      });
      setData(res);
    } catch {
      setData({
        configured: true,
        provider: 'cricketdata.org',
        cached: false,
        fetchedAt: new Date().toISOString(),
        matches: [],
        message: 'Unable to reach API server for live scores.',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
    const interval = setInterval(() => void load(true), 60_000);
    return () => clearInterval(interval);
  }, [load]);

  const filteredMatches =
    data?.matches.filter((m) => filter === 'all' || m.lifecycle === filter).slice(0, limit) ?? [];

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-white sm:text-2xl">
            <Globe className="h-5 w-5 text-accent-bright" aria-hidden="true" />
            Live Official Cricket Scores
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Real-world matches powered by{' '}
            {data?.provider === 'datasportsapi.com' ? 'DataSportsAPI' : 'CricketData.org'} •
            Auto-refreshes every 60s
          </p>
        </div>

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
            className="inline-flex items-center gap-1.5 rounded-xl border border-stadium-border bg-stadium-surface px-3 py-1.5 text-xs font-semibold text-white transition hover:border-accent-neon/40 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : !data?.configured ? (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-5 text-sm">
          <p className="font-semibold text-amber-200">
            Connect CricketData.org to stream official live cricket scores
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            Add your free API key to <code className="font-mono text-amber-100">CRICKETDATA_API_KEY</code>{' '}
            in <code className="font-mono text-amber-100">.env</code> and{' '}
            <code className="font-mono text-amber-100">apps/api/.env</code>, then restart the API server.
          </p>
          <a
            href="https://cricketdata.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-400/20 px-3 py-1.5 text-xs font-semibold text-amber-200 ring-1 ring-amber-400/30 hover:bg-amber-400/30"
          >
            Get Free Key on CricketData.org
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      ) : data.matches.length === 0 ? (
        <EmptyState
          title="No official matches available"
          description={data.message ?? 'CricketData.org returned no matches right now. Try refreshing shortly.'}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex gap-2" role="tablist" aria-label="Filter official matches">
              {(['live', 'all', 'completed'] as const).map((tab) => {
                const count =
                  tab === 'all'
                    ? data.matches.length
                    : data.matches.filter((m) => m.lifecycle === tab).length;
                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={filter === tab}
                    onClick={() => setFilter(tab)}
                    className={`rounded-lg border px-3 py-1.5 font-semibold capitalize transition ${
                      filter === tab
                        ? 'border-accent-neon/50 bg-accent-neon/15 text-accent-bright'
                        : 'border-stadium-border bg-stadium-surface text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab} ({count})
                  </button>
                );
              })}
            </div>
            <span className="font-mono text-[11px] text-slate-500">
              Updated {new Date(data.fetchedAt).toLocaleTimeString()}
              {data.cached ? ' • cached' : ' • fresh'}
            </span>
          </div>

          {filteredMatches.length === 0 ? (
            <EmptyState
              title={`No ${filter} matches right now`}
              description="Switch to the All or Completed tab to view recent official results."
              action={
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="rounded-xl bg-accent-neon px-4 py-2 text-xs font-bold text-slate-950"
                >
                  Show All Official Matches
                </button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredMatches.map((m) => (
                <Link
                  key={m.id}
                  href={`/matches/official/${encodeURIComponent(m.id)}`}
                  className={`group flex flex-col justify-between rounded-2xl border bg-stadium-surface/90 p-5 transition hover:-translate-y-0.5 hover:border-accent-neon/60 ${
                    m.lifecycle === 'live'
                      ? 'border-accent-neon/60 shadow-lg shadow-accent-neon/10'
                      : 'border-stadium-border'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                          m.lifecycle === 'live'
                            ? 'border border-accent-neon/40 bg-accent-neon/15 text-accent-bright'
                            : m.lifecycle === 'completed'
                              ? 'border border-slate-600/50 bg-slate-800/70 text-slate-300'
                              : 'border border-sky-500/30 bg-sky-500/10 text-sky-300'
                        }`}
                      >
                        {m.lifecycle === 'live' && (
                          <span className="live-dot h-2 w-2 rounded-full bg-accent-bright" aria-hidden="true" />
                        )}
                        {m.lifecycle === 'live' ? 'Live Now' : m.lifecycle}
                      </span>
                      <span className="font-mono text-xs text-slate-400">{m.matchType}</span>
                    </div>

                    <h3 className="mt-3 text-base font-bold text-white group-hover:text-accent-bright">
                      {m.name}
                    </h3>
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-400">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{m.venue}</span>
                    </p>

                    {m.score.length > 0 ? (
                      <div className="mt-4 space-y-2 rounded-xl border border-stadium-border/70 bg-stadium-bg/70 p-3">
                        {m.score.map((s, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate text-slate-300">{cleanInningLabel(s.inning)}</span>
                            <span className="shrink-0 font-mono font-bold text-white">
                              {s.runs}/{s.wickets}{' '}
                              <span className="font-normal text-slate-400">({s.overs})</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-4 rounded-xl border border-stadium-border/70 bg-stadium-bg/50 px-3 py-2.5 text-xs text-slate-400">
                        {m.dateTimeGMT
                          ? `Starts ${new Date(m.dateTimeGMT).toLocaleString()}`
                          : 'Match not yet started'}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-stadium-border/60 pt-3 text-xs font-semibold text-accent-bright">
                    <span className="truncate">{m.statusText}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 transition group-hover:translate-x-0.5" aria-hidden="true" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
