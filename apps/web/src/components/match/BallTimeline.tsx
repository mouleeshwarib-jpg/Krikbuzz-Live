'use client';

import { motion } from 'framer-motion';
import { formatBallChipLabel } from '@/lib/api';
import type { BallItem } from '@/lib/types';

function chipClasses(ball: BallItem): string {
  if (ball.wicket) {
    return 'border-red-500/50 bg-red-500/20 text-red-200 ring-1 ring-red-500/30';
  }
  if (ball.runs === 6) {
    return 'border-purple-400/50 bg-purple-500/25 text-purple-100 ring-1 ring-purple-400/30';
  }
  if (ball.runs === 4) {
    return 'border-accent-neon/60 bg-accent-neon/20 text-accent-bright ring-1 ring-accent-neon/30';
  }
  const ext = String(ball.extraType ?? 'none').replace('-', '_');
  if (ext === 'wide' || ext === 'no_ball') {
    return 'border-amber-500/40 bg-amber-500/15 text-amber-200';
  }
  if (ball.runs === 0 && ball.extras === 0) {
    return 'border-slate-700 bg-slate-800/80 text-slate-300';
  }
  return 'border-sky-500/30 bg-sky-500/10 text-sky-100';
}

export function BallTimeline({ balls }: { balls: BallItem[] }) {
  if (balls.length === 0) {
    return <p className="text-xs text-slate-500">Waiting for the first delivery...</p>;
  }

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      aria-label="Recent deliveries"
    >
      {balls.slice(-12).map((b) => {
        const label = formatBallChipLabel(b);
        return (
          <motion.span
            key={b.seq}
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 400, damping: 24 }}
            title={`Over ${b.over}.${b.ball}${b.batsmanName ? ` • ${b.batsmanName}` : ''}`}
            className={`inline-flex h-9 min-w-9 items-center justify-center rounded-full border px-2 font-mono text-xs font-bold ${chipClasses(b)}`}
          >
            {label}
          </motion.span>
        );
      })}
    </div>
  );
}
