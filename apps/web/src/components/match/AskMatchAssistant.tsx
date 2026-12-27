'use client';

import { useState } from 'react';
import { Bot, Send, Sparkles } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';

interface QAEntry {
  id: number;
  question: string;
  answer: string;
  source: 'facts' | 'ai' | 'refusal';
}

const SUGGESTIONS = [
  'Who is the top scorer?',
  'How many wickets have fallen?',
  'What is the current run rate?',
  'How many runs were scored in the last over?',
  'Who is bowling now?',
  'What is the current partnership?',
  'How many boundaries have been scored?',
];

export function AskMatchAssistant({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [entries, setEntries] = useState<QAEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        answer: string;
        source: 'facts' | 'ai' | 'refusal';
      }>(`/api/matches/${matchId}/ask`, {
        method: 'POST',
        token: null,
        body: JSON.stringify({ question: trimmed }),
      });

      setEntries((prev) => [
        { id: Date.now(), question: trimmed, answer: res.answer, source: res.source },
        ...prev,
      ]);
      setQuestion('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to ask match assistant.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-stadium-border bg-stadium-surface/90 p-5">
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-neon/15 text-accent-bright">
          <Bot className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-base font-bold text-white">Ask the Match AI</h2>
          <p className="text-xs text-slate-400">
            Strictly grounded in live PostgreSQL match facts — never invents stats.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            disabled={loading}
            onClick={() => void ask(s)}
            className="rounded-full border border-stadium-border bg-stadium-bg/70 px-3 py-1 text-xs text-slate-300 transition hover:border-accent-neon/40 hover:text-accent-bright disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={300}
          placeholder="Ask about score, wickets, run rate, partnership..."
          aria-label="Ask a question about this match"
          className="flex-1 rounded-xl border border-stadium-border bg-stadium-bg px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-accent-neon focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-accent-neon px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright disabled:opacity-50"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          Ask
        </button>
      </form>

      {error && <p className="text-sm text-red-400">{error}</p>}

      {loading && (
        <div className="animate-pulse rounded-xl border border-stadium-border bg-stadium-bg/60 p-4 text-sm text-slate-400">
          Checking verified match records...
        </div>
      )}

      <div className="space-y-3">
        {entries.map((entry) => (
          <div
            key={entry.id}
            className="rounded-xl border border-stadium-border bg-stadium-bg/70 p-4"
          >
            <p className="text-xs font-semibold text-slate-400">Q: {entry.question}</p>
            <p className="mt-1.5 text-sm font-medium text-white">{entry.answer}</p>
            <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-stadium-border bg-stadium-surface px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-400">
              <Sparkles className="h-2.5 w-2.5 text-accent-bright" aria-hidden="true" />
              {entry.source === 'ai'
                ? 'Gemini AI (Verified)'
                : entry.source === 'refusal'
                  ? 'No Data Guard'
                  : 'Verified DB Facts'}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
