'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Home,
  LogIn,
  Radio,
  Shield,
  User,
} from 'lucide-react';
import { useAuth } from './AuthProvider';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/matches', label: 'Live Scores', icon: Radio },
];

const MOBILE_NAV = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/matches', label: 'Live Scores', icon: Radio },
  { href: '/profile', label: 'Profile', icon: User },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-stadium-bg text-slate-50">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-stadium-border bg-stadium-surface/95 backdrop-blur-md lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-stadium-border px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-neon/15 ring-1 ring-accent-neon/40">
            <Activity className="h-5 w-5 text-accent-bright" aria-hidden="true" />
          </div>
          <div>
            <Link href="/" className="text-base font-bold tracking-tight text-white">
              Krikbuzz <span className="text-accent-bright">Live</span>
            </Link>
            <p className="text-[11px] text-slate-400">AI Match Centre</p>
          </div>
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/' ? pathname === '/' : pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-accent-neon/15 text-accent-bright ring-1 ring-accent-neon/30'
                    : 'text-slate-300 hover:bg-stadium-card hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}

          {user?.role === 'admin' && (
            <Link
              href="/admin"
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                pathname === '/admin'
                  ? 'bg-accent-neon/15 text-accent-bright ring-1 ring-accent-neon/30'
                  : 'text-slate-300 hover:bg-stadium-card hover:text-white'
              }`}
            >
              <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
              Admin Dashboard
            </Link>
          )}
        </nav>

        <div className="border-t border-stadium-border p-3">
          {user ? (
            <Link
              href="/profile"
              className="flex items-center gap-3 rounded-xl border border-stadium-border bg-stadium-card px-3 py-2.5 text-sm transition hover:border-accent-neon/40"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-neon/20 font-semibold text-accent-bright">
                {user.name.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-white">{user.name}</p>
                <p className="truncate text-xs uppercase tracking-wider text-slate-400">
                  {user.role}
                </p>
              </div>
            </Link>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/login"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-stadium-border bg-stadium-card px-3 py-2 text-xs font-semibold text-white hover:border-accent-neon/40"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Log in
              </Link>
              <Link
                href="/signup"
                className="flex items-center justify-center rounded-xl bg-accent-neon px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-accent-bright"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-stadium-border bg-stadium-surface/90 px-4 backdrop-blur-md lg:hidden">
        <Link href="/" className="flex items-center gap-2 font-bold tracking-tight text-white">
          <Activity className="h-5 w-5 text-accent-bright" aria-hidden="true" />
          Krikbuzz <span className="text-accent-bright">Live</span>
        </Link>
        <div className="flex items-center gap-2">
          {user ? (
            <Link
              href="/profile"
              aria-label="Profile"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-neon/20 text-xs font-semibold text-accent-bright ring-1 ring-accent-neon/40"
            >
              {user.name.slice(0, 1).toUpperCase()}
            </Link>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1 rounded-lg bg-accent-neon px-3 py-1.5 text-xs font-semibold text-slate-950"
            >
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              Sign in
            </Link>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="pb-24 lg:pl-64 lg:pb-10">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">{children}</div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-stadium-border bg-stadium-surface/95 px-2 py-2 backdrop-blur-md lg:hidden"
      >
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                active ? 'text-accent-bright' : 'text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
