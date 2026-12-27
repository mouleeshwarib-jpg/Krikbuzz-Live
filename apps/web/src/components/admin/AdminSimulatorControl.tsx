'use client';

import { useState } from 'react';
import { Play, Square, Zap } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/ToastProvider';

export function AdminSimulatorControl({
  matchId,
  isRunning,
  lastTickAt,
  totalBallsSimulated,
  lockOwner,
  onChanged,
}: {
  matchId: string;
  isRunning: boolean;
  lastTickAt: string | null;
  totalBallsSimulated: number;
  lockOwner: string | null;
  onChanged?: () => void;
}) {
  const { token } = useAuth();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  const runAction = async (action: 'start' | 'stop' | 'tick') => {
    if (!token) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ status: string }>(`/api/matches/${matchId}/simulate`, {
        method: 'POST',
        token,
        body: JSON.stringify({ action }),
      });
      showToast(`Simulator "${matchId}" → ${res.status}`, 'success');
      onChanged?.();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Simulator request failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-white">Match Simulator: {matchId}</h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                isRunning
                  ? 'border border-accent-neon/40 bg-accent-neon/15 text-accent-bright'
                  : 'border border-slate-600 bg-slate-800 text-slate-300'
              }`}
            >
              {isRunning ? 'Running' : 'Stopped'}
            </span>
          </div>
          <p className="mt-1 font-mono text-xs text-slate-400">
            Simulated: {totalBallsSimulated} balls • Owner: {lockOwner ?? 'unlocked'} • Last tick:{' '}
            {lastTickAt ? new Date(lastTickAt).toLocaleTimeString() : 'never'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction('start')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent-neon px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-accent-bright disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Start
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction('stop')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-950/40 px-3.5 py-2 text-xs font-semibold text-red-200 hover:bg-red-950/70 disabled:opacity-50"
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
            Stop
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction('tick')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stadium-border bg-stadium-card px-3.5 py-2 text-xs font-semibold text-white hover:border-accent-neon/40 disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5 text-accent-bright" aria-hidden="true" />
            +1 Ball
          </button>
        </div>
      </div>
    </div>
  );
}
