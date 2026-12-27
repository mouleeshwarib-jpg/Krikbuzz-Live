'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  BarChart3,
  Bot,
  MessageSquare,
  ScrollText,
  Target,
  Trophy,
} from 'lucide-react';

export function MatchSubNav({ matchId }: { matchId: string }) {
  const pathname = usePathname();
  const base = `/match/${matchId}`;

  const tabs = [
    { href: base, label: 'Match Centre', icon: Activity },
    { href: `${base}/commentary`, label: 'Commentary', icon: ScrollText },
    { href: `${base}/predictions`, label: 'Predictions', icon: Target },
    { href: `${base}/leaderboard`, label: 'Leaderboard', icon: Trophy },
    { href: `${base}/chat`, label: 'Fan Chat', icon: MessageSquare },
    { href: `${base}/ask`, label: 'Ask AI', icon: Bot },
    { href: `${base}/stats`, label: 'Stats', icon: BarChart3 },
  ];

  return (
    <div className="mb-6 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Match sections">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            role="tab"
            aria-selected={active}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
              active
                ? 'border-accent-neon/50 bg-accent-neon/15 text-accent-bright'
                : 'border-stadium-border bg-stadium-surface/80 text-slate-300 hover:border-slate-600 hover:text-white'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
