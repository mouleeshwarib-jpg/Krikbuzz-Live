'use client';

import { AlertTriangle, Inbox, Radio, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import type { MatchStatus } from '@krikbuzz/shared';
import type { SocketConnectionStatus } from '@/lib/useMatchSocket';

export function LoadingSkeleton({
  rows = 3,
  className = '',
}: {
  rows?: number;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-label="Loading content"
      className={`space-y-3 ${className}`}
    >
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="h-20 animate-pulse rounded-2xl border border-stadium-border/60 bg-stadium-card/70"
        />
      ))}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-2xl border border-red-500/30 bg-red-950/20 px-6 py-10 text-center"
    >
      <AlertTriangle className="h-8 w-8 text-red-400" aria-hidden="true" />
      <h3 className="mt-3 text-base font-semibold text-white">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-300">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-2 rounded-xl border border-stadium-border bg-stadium-card px-4 py-2 text-sm font-medium text-white transition hover:border-accent-neon/50"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-stadium-border bg-stadium-surface/60 px-6 py-12 text-center">
      <Inbox className="h-8 w-8 text-slate-500" aria-hidden="true" />
      <h3 className="mt-3 text-base font-semibold text-white">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-400">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function MatchStatusBadge({ status }: { status: MatchStatus }) {
  if (status === 'live') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-neon/40 bg-accent-neon/15 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-accent-bright">
        <span className="live-dot h-2 w-2 rounded-full bg-accent-bright" aria-hidden="true" />
        Live
      </span>
    );
  }
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-600/50 bg-slate-800/70 px-2.5 py-0.5 text-xs font-medium text-slate-300">
        Completed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-xs font-medium text-sky-300">
      <Radio className="h-3 w-3" aria-hidden="true" />
      Upcoming
    </span>
  );
}

export function ConnectionStatus({ status }: { status: SocketConnectionStatus }) {
  if (status === 'connected') {
    return (
      <span
        aria-live="polite"
        className="inline-flex items-center gap-1.5 rounded-full border border-accent-neon/30 bg-accent-neon/10 px-2.5 py-1 text-xs font-medium text-accent-bright"
      >
        <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
        Realtime Connected
      </span>
    );
  }
  if (status === 'connecting' || status === 'reconnecting') {
    return (
      <span
        aria-live="polite"
        className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300"
      >
        <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        {status === 'reconnecting' ? 'Reconnecting...' : 'Connecting...'}
      </span>
    );
  }
  return (
    <span
      aria-live="polite"
      className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-400"
    >
      <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
      Offline
    </span>
  );
}
