'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Bot,
  RefreshCw,
  Server,
  Shield,
  ShieldAlert,
  Target,
  Users,
  Wifi,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/AuthProvider';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/ui/StateViews';
import { apiFetch } from '@/lib/api';

interface AdminOverview {
  serverHealth: {
    status: string;
    nodeEnv: string;
    nodeVersion: string;
    uptimeSeconds: number;
    memoryRssMb: number;
    heapUsedMb: number;
    database: string;
    redisConfigured: boolean;
  };
  aiStatus: {
    geminiConfigured: boolean;
    model: string;
    mode: string;
    aiCommentaryCount: number;
    fallbackCommentaryCount: number;
    totalCommentaryCount: number;
  };
  websocket: {
    totalConnections: number;
    connectionsByMatch: Record<string, number>;
  };
  simulators: {
    matchId: string;
    isRunning: boolean;
    lockOwner: string | null;
    intervalMs: number;
    lastTickAt: string | null;
    totalBallsSimulated: number;
  }[];
  counts: { users: number; matches: number; liveMatches: number };
  moderation: {
    approvedCount: number;
    blockedCount: number;
    recentBlocked: {
      id: string;
      matchId: string;
      text: string;
      reason: string | null;
      username: string;
      userEmail: string;
      createdAt: string;
    }[];
  };
  predictions: {
    total: number;
    scored: number;
    pending: number;
    correct: number;
    accuracyPercentage: number;
  };
  matches: {
    id: string;
    title: string;
    format: string;
    status: 'scheduled' | 'live' | 'completed';
    currentInnings: number;
    lastSeq: number;
  }[];
  recentActions: {
    id: string;
    action: string;
    matchId: string | null;
    adminName: string;
    createdAt: string;
  }[];
}

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
}

export default function AdminDashboardPage() {
  const { user, token, loading: authLoading } = useAuth();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!token || user?.role !== 'admin') {
      setLoading(false);
      return;
    }
    try {
      const [ov, usr] = await Promise.all([
        apiFetch<AdminOverview>('/api/admin/overview', { token }),
        apiFetch<{ users: AdminUserRow[] }>('/api/admin/users', { token }),
      ]);
      setOverview(ov);
      setUsers(usr.users);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin metrics');
    } finally {
      setLoading(false);
    }
  }, [token, user?.role]);

  useEffect(() => {
    if (!authLoading) {
      void loadData();
    }
  }, [authLoading, loadData]);

  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Shield className="h-6 w-6 text-accent-bright" aria-hidden="true" />
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Admin Dashboard</h1>
        </div>
        {user?.role === 'admin' && (
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-2 rounded-xl border border-stadium-border bg-stadium-surface px-3.5 py-2 text-xs font-semibold text-white hover:border-accent-neon/40"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh Metrics
          </button>
        )}
      </div>

      {authLoading || loading ? (
        <LoadingSkeleton rows={4} />
      ) : !user || user.role !== 'admin' ? (
        <EmptyState
          title="Admin access required"
          description="Only server-assigned admin accounts can monitor the platform and control simulators."
          action={
            <Link
              href="/login"
              className="rounded-xl bg-accent-neon px-5 py-2.5 text-sm font-bold text-slate-950"
            >
              Sign in as Admin
            </Link>
          }
        />
      ) : error || !overview ? (
        <ErrorState message={error ?? 'No metrics available'} onRetry={() => void loadData()} />
      ) : (
        <div className="space-y-6">
          {/* Top KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Users</span>
                <Users className="h-4 w-4 text-accent-bright" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-3xl font-bold text-white">{overview.counts.users}</p>
            </div>
            <div className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>WS Connections</span>
                <Wifi className="h-4 w-4 text-accent-bright" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-3xl font-bold text-white">
                {overview.websocket.totalConnections}
              </p>
            </div>
            <div className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Blocked Chats</span>
                <ShieldAlert className="h-4 w-4 text-red-400" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-3xl font-bold text-white">
                {overview.moderation.blockedCount}
              </p>
            </div>
            <div className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Predictions</span>
                <Target className="h-4 w-4 text-accent-bright" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-3xl font-bold text-white">
                {overview.predictions.total}
              </p>
              <p className="text-[11px] text-slate-400">
                Accuracy {overview.predictions.accuracyPercentage.toFixed(1)}%
              </p>
            </div>
          </div>

          {/* Server Health & AI Status */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <Server className="h-4 w-4 text-accent-bright" aria-hidden="true" />
                Server Health
              </h2>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-stadium-bg/70 p-3">
                  <dt className="text-slate-400">Uptime</dt>
                  <dd className="mt-1 font-mono font-bold text-white">
                    {overview.serverHealth.uptimeSeconds}s
                  </dd>
                </div>
                <div className="rounded-xl bg-stadium-bg/70 p-3">
                  <dt className="text-slate-400">Heap / RSS</dt>
                  <dd className="mt-1 font-mono font-bold text-white">
                    {overview.serverHealth.heapUsedMb} / {overview.serverHealth.memoryRssMb} MB
                  </dd>
                </div>
                <div className="rounded-xl bg-stadium-bg/70 p-3">
                  <dt className="text-slate-400">Database</dt>
                  <dd className="mt-1 font-mono font-bold text-accent-bright">
                    {overview.serverHealth.database}
                  </dd>
                </div>
                <div className="rounded-xl bg-stadium-bg/70 p-3">
                  <dt className="text-slate-400">Redis</dt>
                  <dd className="mt-1 font-mono font-bold text-slate-200">
                    {overview.serverHealth.redisConfigured ? 'Configured' : 'In-Memory'}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <Bot className="h-4 w-4 text-accent-bright" aria-hidden="true" />
                AI Service Status
              </h2>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-stadium-bg/70 p-3">
                  <dt className="text-slate-400">Gemini Key</dt>
                  <dd className="mt-1 font-mono font-bold text-white">
                    {overview.aiStatus.geminiConfigured ? 'Active' : 'Fallback Mode'}
                  </dd>
                </div>
                <div className="rounded-xl bg-stadium-bg/70 p-3">
                  <dt className="text-slate-400">Model</dt>
                  <dd className="mt-1 truncate font-mono font-bold text-accent-bright">
                    {overview.aiStatus.model}
                  </dd>
                </div>
                <div className="rounded-xl bg-stadium-bg/70 p-3">
                  <dt className="text-slate-400">AI Commentary</dt>
                  <dd className="mt-1 font-mono font-bold text-white">
                    {overview.aiStatus.aiCommentaryCount}
                  </dd>
                </div>
                <div className="rounded-xl bg-stadium-bg/70 p-3">
                  <dt className="text-slate-400">Fallback Commentary</dt>
                  <dd className="mt-1 font-mono font-bold text-slate-200">
                    {overview.aiStatus.fallbackCommentaryCount}
                  </dd>
                </div>
              </dl>
            </section>
          </div>

          {/* Official Live Feed Link */}
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stadium-border bg-stadium-surface/90 p-5">
            <div className="flex items-center gap-2.5">
              <Activity className="h-5 w-5 text-accent-bright" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-bold text-white">Official Live Cricket Feed</h2>
                <p className="text-xs text-slate-400">
                  Real-world match scores are streamed from CricketData.org (no demo scores shown).
                </p>
              </div>
            </div>
            <Link
              href="/matches"
              className="rounded-xl bg-accent-neon px-4 py-2 text-xs font-bold text-slate-950 hover:bg-accent-bright"
            >
              Open Live Scores →
            </Link>
          </section>

          {/* Users & Blocked Chat Moderation */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="overflow-x-auto rounded-2xl border border-stadium-border bg-stadium-surface/90">
              <h2 className="border-b border-stadium-border px-5 py-3 text-sm font-bold text-white">
                Registered Users ({users.length})
              </h2>
              <table className="w-full text-left text-xs">
                <thead className="bg-stadium-bg/70 text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Name</th>
                    <th className="px-4 py-2.5">Email</th>
                    <th className="px-4 py-2.5">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stadium-border/60">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-2.5 font-medium text-white">{u.name}</td>
                      <td className="px-4 py-2.5 text-slate-400">{u.email}</td>
                      <td className="px-4 py-2.5 font-mono uppercase text-accent-bright">{u.role}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="overflow-x-auto rounded-2xl border border-stadium-border bg-stadium-surface/90">
              <h2 className="border-b border-stadium-border px-5 py-3 text-sm font-bold text-white">
                Recent Moderation Blocks ({overview.moderation.recentBlocked.length})
              </h2>
              {overview.moderation.recentBlocked.length === 0 ? (
                <p className="px-5 py-6 text-xs text-slate-500">No blocked messages recorded.</p>
              ) : (
                <div className="divide-y divide-stadium-border/60">
                  {overview.moderation.recentBlocked.map((b) => (
                    <div key={b.id} className="px-4 py-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{b.username}</span>
                        <span className="text-[10px] text-slate-500">
                          {new Date(b.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="mt-1 text-red-300">{b.reason ?? 'Blocked'}</p>
                      <p className="mt-0.5 truncate text-slate-500">&ldquo;{b.text}&rdquo;</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </AppShell>
  );
}
