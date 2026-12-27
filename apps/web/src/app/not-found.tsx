import Link from 'next/link';
import { Radio } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-stadium-bg px-6 text-center text-slate-50">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-accent-neon/30 bg-accent-neon/10 text-accent-bright">
        <Radio className="h-8 w-8" aria-hidden="true" />
      </div>
      <h1 className="mt-6 font-mono text-6xl font-extrabold text-white">404</h1>
      <p className="mt-2 text-lg font-semibold text-slate-200">Stumped! Page not found.</p>
      <p className="mt-1 max-w-md text-sm text-slate-400">
        The match or page you&apos;re looking for doesn&apos;t exist on Krikbuzz Live.
      </p>
      <div className="mt-6 flex gap-3">
        <Link
          href="/"
          className="rounded-xl bg-accent-neon px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-accent-bright"
        >
          Back Home
        </Link>
        <Link
          href="/matches"
          className="rounded-xl border border-stadium-border bg-stadium-surface px-5 py-2.5 text-sm font-semibold text-white hover:border-accent-neon/40"
        >
          Official Live Scores
        </Link>
      </div>
    </main>
  );
}
