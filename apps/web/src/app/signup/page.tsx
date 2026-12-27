'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Activity, UserPlus } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/ToastProvider';
import { ApiError } from '@/lib/api';

export default function SignupPage() {
  const router = useRouter();
  const { signup } = useAuth();
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const user = await signup(name, email, password);
      showToast(`Account created! Welcome, ${user.name}.`, 'success');
      router.push('/matches');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create account');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-stadium-bg bg-[radial-gradient(ellipse_at_top,_rgba(34,197,94,0.12),_transparent_55%)] px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-stadium-border bg-stadium-surface/95 p-7 shadow-2xl">
        <Link href="/" className="inline-flex items-center gap-2 font-bold text-white">
          <Activity className="h-5 w-5 text-accent-bright" aria-hidden="true" />
          Krikbuzz <span className="text-accent-bright">Live</span>
        </Link>
        <h1 className="mt-5 text-2xl font-bold text-white">Create your fan account</h1>
        <p className="mt-1 text-sm text-slate-400">
          Join live predictions, chat with fans, and compete on the leaderboard.
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
          <div>
            <label htmlFor="name" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Full Name
            </label>
            <input
              id="name"
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-stadium-border bg-stadium-bg px-3.5 py-2.5 text-sm text-white focus:border-accent-neon focus:outline-none"
              placeholder="Virat Fan"
            />
          </div>
          <div>
            <label htmlFor="email" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-stadium-border bg-stadium-bg px-3.5 py-2.5 text-sm text-white focus:border-accent-neon focus:outline-none"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label htmlFor="password" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Password (min 6 chars)
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-stadium-border bg-stadium-bg px-3.5 py-2.5 text-sm text-white focus:border-accent-neon focus:outline-none"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-red-500/30 bg-red-950/40 px-3 py-2 text-xs text-red-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent-neon px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-accent-bright disabled:opacity-60"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            {submitting ? 'Creating account...' : 'Sign up'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-400">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-accent-bright hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </main>
  );
}
