'use client';

import { Sparkles } from 'lucide-react';
import { formatBallChipLabel } from '@/lib/api';
import type { CommentaryItem } from '@/lib/types';
import { EmptyState } from '@/components/ui/StateViews';

export function BallCommentary({ items }: { items: CommentaryItem[] }) {
  if (items.length === 0) {
    return (
      <EmptyState
        title="No commentary yet"
        description="Live ball-by-ball commentary appears here automatically as deliveries are bowled."
      />
    );
  }

  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const label = formatBallChipLabel(item);
        const badgeColor = item.wicket
          ? 'border-red-500/50 bg-red-500/20 text-red-200'
          : item.runs === 6
            ? 'border-purple-400/50 bg-purple-500/20 text-purple-100'
            : item.runs === 4
              ? 'border-accent-neon/50 bg-accent-neon/20 text-accent-bright'
              : 'border-stadium-border bg-stadium-bg text-slate-200';

        return (
          <article
            key={item.seq}
            className="flex gap-3.5 rounded-2xl border border-stadium-border bg-stadium-surface/80 p-4 transition hover:border-slate-700"
          >
            <div className="flex shrink-0 flex-col items-center gap-1">
              <span className="font-mono text-xs font-semibold text-slate-400">
                {item.over}.{item.ball}
              </span>
              <span
                className={`inline-flex h-8 min-w-8 items-center justify-center rounded-full border px-2 font-mono text-xs font-bold ${badgeColor}`}
              >
                {label}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-relaxed text-slate-100">{item.commentary}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                {item.bowlerName && item.batsmanName && (
                  <span>
                    {item.bowlerName} to {item.batsmanName}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-full border border-stadium-border bg-stadium-bg/70 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  <Sparkles className="h-2.5 w-2.5 text-accent-bright" aria-hidden="true" />
                  {item.source === 'ai' ? 'Gemini AI' : 'Grounded'}
                </span>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
