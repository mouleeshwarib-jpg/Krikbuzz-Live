'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Globe,
  MapPin,
  MessageSquare,
  Radio,
  Sparkles,
  Target,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  cleanInningLabel,
  OfficialLiveScores,
  type ExternalFeedResponse,
  type ExternalMatch,
} from '@/components/match/OfficialLiveScores';
import { LoadingSkeleton } from '@/components/ui/StateViews';

const FEATURES = [
  {
    icon: Globe,
    title: 'Official Live Scores',
    desc: 'Real-world T20I, ODI, and Test matches sourced directly from CricketData.org with auto-refresh.',
  },
  {
    icon: Sparkles,
    title: 'AI-Powered Intelligence',
    desc: 'Gemini 3.5 Flash Lite commentary and strictly grounded match Q&A that never invents stats.',
  },
  {
    icon: Target,
    title: 'Over Predictions & Leaderboard',
    desc: 'Pick 0–5, 6–10, or 11+ runs before each over locks. Earn 10 pts exact, 3 pts adjacent.',
  },
  {
    icon: MessageSquare,
    title: 'Moderated Fan Community',
    desc: 'Real-time fan chat protected by rate limiting and pre-broadcast Gemini AI moderation.',
  },
];

export default function LandingPage() {
  const [featured, setFeatured] = useState<ExternalMatch | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<ExternalFeedResponse>('/api/matches/external', { token: null })
      .then((res) => {
        const live = res.matches.find((m) => m.lifecycle === 'live');
        setFeatured(live ?? res.matches[0] ?? null);
      })
      .catch(() => setFeatured(null))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-stadium-bg bg-[radial-gradient(ellipse_at_top,_rgba(34,197,94,0.14),_transparent_55%)] text-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-stadium-border/70 bg-stadium-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight text-white">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-neon/15 ring-1 ring-accent-neon/40">
              <Activity className="h-5 w-5 text-accent-bright" aria-hidden="true" />
            </div>
            <span className="text-lg">
              Krikbuzz <span className="text-accent-bright">Live</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-300 md:flex">
            <Link href="/matches" className="hover:text-white">Live Scores</Link>
            <Link href="/profile" className="hover:text-white">Profile</Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-xl border border-stadium-border px-3.5 py-2 text-xs font-semibold text-white transition hover:border-accent-neon/40 sm:text-sm"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="rounded-xl bg-accent-neon px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-accent-bright sm:text-sm"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
        {/* Hero showing the REAL #1 Official Live Match */}
        <section className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-accent-neon/35 bg-accent-neon/10 px-3.5 py-1 text-xs font-semibold text-accent-bright">
              <span className="live-dot h-2 w-2 rounded-full bg-accent-bright" aria-hidden="true" />
              Official Real-Time Cricket Scores
            </div>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl lg:text-6xl">
              Live Cricket. <span className="text-accent-bright">Official Scores.</span>{' '}
              AI Powered.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Follow real international T20I, ODI, and Test matches live from CricketData.org —
              powered by Gemini AI commentary, grounded match insights, and real-time fan chat.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/matches"
                className="inline-flex items-center gap-2 rounded-xl bg-accent-neon px-6 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-accent-neon/20 transition hover:bg-accent-bright"
              >
                View All Live Scores
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-xl border border-stadium-border bg-stadium-surface px-6 py-3 text-sm font-semibold text-white transition hover:border-accent-neon/40"
              >
                <Radio className="h-4 w-4 text-accent-bright" aria-hidden="true" />
                Join Krikbuzz Live
              </Link>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.08 }}
          >
            {loading ? (
              <LoadingSkeleton rows={2} />
            ) : featured ? (
              <Link
                href={`/matches/official/${encodeURIComponent(featured.id)}`}
                className="block rounded-3xl border border-accent-neon/50 bg-gradient-to-br from-stadium-card via-stadium-surface to-[#0a1324] p-6 shadow-2xl shadow-accent-neon/10 transition hover:border-accent-bright"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-neon/40 bg-accent-neon/15 px-3 py-1 text-xs font-semibold uppercase text-accent-bright">
                    <span className="live-dot h-2 w-2 rounded-full bg-accent-bright" aria-hidden="true" />
                    {featured.lifecycle === 'live' ? 'Official Live' : featured.lifecycle}
                  </span>
                  <span className="font-mono text-xs text-slate-400">{featured.matchType}</span>
                </div>

                <h2 className="mt-4 text-xl font-bold text-white sm:text-2xl">
                  {featured.name}
                </h2>
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-400">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {featured.venue}
                </p>

                {featured.score.length > 0 && (
                  <div className="mt-5 space-y-2.5 rounded-2xl border border-stadium-border bg-stadium-bg/75 p-4">
                    {featured.score.map((s, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-3">
                        <span className="truncate text-sm text-slate-300">
                          {cleanInningLabel(s.inning)}
                        </span>
                        <span className="shrink-0 font-mono text-2xl font-extrabold text-white">
                          {s.runs}/{s.wickets}{' '}
                          <span className="text-sm font-normal text-slate-400">({s.overs})</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <p className="mt-4 text-sm font-semibold text-accent-bright">
                  {featured.statusText}
                </p>
              </Link>
            ) : (
              <div className="rounded-3xl border border-stadium-border bg-stadium-surface/90 p-8 text-center">
                <Globe className="mx-auto h-10 w-10 text-accent-bright" aria-hidden="true" />
                <p className="mt-3 text-lg font-bold text-white">Official Live Cricket Feed</p>
                <p className="mt-1 text-sm text-slate-400">
                  Start the API server to load live official match scores from CricketData.org.
                </p>
              </div>
            )}
          </motion.div>
        </section>

        {/* Official Real-World Live Scores (NO demo matches) */}
        <div className="mt-16">
          <OfficialLiveScores limit={12} defaultFilter="live" />
        </div>

        {/* Features */}
        <section className="mt-20">
          <h2 className="text-2xl font-bold text-white">Built for Modern Cricket Fans</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="rounded-2xl border border-stadium-border bg-stadium-surface/85 p-5"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-neon/15 text-accent-bright">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-bold text-white">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="mt-16 border-t border-stadium-border bg-stadium-surface/60 py-8 text-center text-xs text-slate-400">
        <p>© 2026 Krikbuzz Live — Official Real-Time Cricket Scores powered by CricketData.org &amp; Gemini AI.</p>
      </footer>
    </div>
  );
}
