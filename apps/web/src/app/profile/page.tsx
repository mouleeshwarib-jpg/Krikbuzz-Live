'use client';

import Link from 'next/link';
import { LogOut, Shield, Trophy } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/AuthProvider';
import { EmptyState, LoadingSkeleton } from '@/components/ui/StateViews';

export default function ProfilePage() {
  const { user, loading, logout } = useAuth();

  return (
    <AppShell>
      <h1 className="mb-6 text-2xl font-bold text-white sm:text-3xl">Your Profile</h1>

      {loading ? (
        <LoadingSkeleton rows={2} />
      ) : !user ? (
        <EmptyState
          title="You are not signed in"
          description="Log in or sign up to view your profile, predictions, and leaderboard rank."
          action={
            <Link
              href="/login"
              className="rounded-xl bg-accent-neon px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-accent-bright"
            >
              Log in
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <section className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-6">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-accent-neon/20 text-xl font-bold text-accent-bright ring-2 ring-accent-neon/40">
                {user.name.slice(0, 1).toUpperCase()}
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">{user.name}</h2>
                <p className="text-sm text-slate-400">{user.email}</p>
                <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-accent-neon/30 bg-accent-neon/10 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-accent-bright">
                  <Shield className="h-3 w-3" aria-hidden="true" />
                  {user.role}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={logout}
              className="mt-6 inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-950/30 px-4 py-2 text-sm font-semibold text-red-200 transition hover:bg-red-950/60"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Log out
            </button>
          </section>

          <section className="rounded-2xl border border-stadium-border bg-stadium-surface/90 p-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Trophy className="h-5 w-5 text-accent-bright" aria-hidden="true" />
              Quick Links
            </h2>
            <div className="mt-4 grid gap-3">
              <Link
                href="/matches"
                className="rounded-xl border border-stadium-border bg-stadium-bg/70 px-4 py-3 text-sm font-medium text-white hover:border-accent-neon/40"
              >
                Browse Official Live Scores →
              </Link>
              {user.role === 'admin' && (
                <Link
                  href="/admin"
                  className="rounded-xl border border-accent-neon/40 bg-accent-neon/10 px-4 py-3 text-sm font-semibold text-accent-bright"
                >
                  Open Admin Dashboard →
                </Link>
              )}
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
