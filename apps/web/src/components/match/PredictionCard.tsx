'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Lock, Target } from 'lucide-react';
import type { PredictionBucket } from '@krikbuzz/shared';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/ToastProvider';
import type { UserPredictionItem } from '@/lib/types';

const BUCKETS: { value: PredictionBucket; label: string; hint: string }[] = [
  { value: '0-5', label: '0–5 runs', hint: 'Tight over' },
  { value: '6-10', label: '6–10 runs', hint: 'Balanced over' },
  { value: '11+', label: '11+ runs', hint: 'Big over' },
];

export function PredictionCard({
  matchId,
  innings,
  nextOver,
  existingPrediction,
  onSubmitted,
}: {
  matchId: string;
  innings: number;
  nextOver: number;
  existingPrediction?: UserPredictionItem | null;
  onSubmitted?: (pred: UserPredictionItem) => void;
}) {
  const { user, token } = useAuth();
  const { showToast } = useToast();
  const [selected, setSelected] = useState<PredictionBucket>('6-10');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!token) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ prediction: UserPredictionItem }>(
        `/api/matches/${matchId}/predictions`,
        {
          method: 'POST',
          token,
          body: JSON.stringify({
            innings,
            over: nextOver,
            bucket: selected,
          }),
        }
      );
      showToast(`Prediction locked: ${selected} runs for over ${nextOver}!`, 'success');
      onSubmitted?.(res.prediction);
    } catch (err) {
      if (err instanceof ApiError) {
        showToast(err.message, err.status === 409 ? 'warning' : 'error');
      } else {
        showToast('Failed to submit prediction', 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-neon/15 text-accent-bright">
            <Target className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">Predict Over {nextOver}</h2>
            <p className="text-[11px] text-slate-400">
              Innings {innings} • Exact 10 pts · Adjacent 3 pts
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-200">
          <Lock className="h-3 w-3" aria-hidden="true" />
          Locks on ball 1
        </span>
      </div>

      {!user ? (
        <div className="mt-4 rounded-xl border border-stadium-border bg-stadium-bg/70 p-4 text-center text-sm text-slate-300">
          <p>Sign in to predict runs in over {nextOver} and climb the live leaderboard.</p>
          <Link
            href="/login"
            className="mt-3 inline-flex rounded-lg bg-accent-neon px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-accent-bright"
          >
            Log in to Predict
          </Link>
        </div>
      ) : existingPrediction ? (
        <div className="mt-4 rounded-xl border border-accent-neon/30 bg-accent-neon/10 p-4 text-sm text-accent-bright">
          You predicted <strong>{existingPrediction.bucket} runs</strong> for Innings{' '}
          {existingPrediction.innings}, Over {existingPrediction.over}.
          {existingPrediction.pointsAwarded !== null && (
            <span className="ml-2 font-mono text-white">
              +{existingPrediction.pointsAwarded} pts
            </span>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {BUCKETS.map((b) => {
              const active = selected === b.value;
              return (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => setSelected(b.value)}
                  className={`rounded-xl border px-3 py-3 text-center transition ${
                    active
                      ? 'border-accent-neon bg-accent-neon/20 text-white ring-1 ring-accent-neon/40'
                      : 'border-stadium-border bg-stadium-bg/70 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <p className="font-mono text-sm font-bold">{b.label}</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">{b.hint}</p>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmit()}
            className="w-full rounded-xl bg-accent-neon px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Locking prediction...' : `Submit Prediction for Over ${nextOver}`}
          </button>
        </div>
      )}
    </section>
  );
}
