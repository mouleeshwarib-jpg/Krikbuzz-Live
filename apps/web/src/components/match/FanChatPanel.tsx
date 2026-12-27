'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Send, ShieldCheck } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/ToastProvider';
import type { ChatMessageItem } from '@/lib/types';

export function FanChatPanel({
  matchId,
  messages,
  onNewMessage,
}: {
  matchId: string;
  messages: ChatMessageItem[];
  onNewMessage?: (msg: ChatMessageItem) => void;
}) {
  const { user, token } = useAuth();
  const { showToast } = useToast();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !text.trim()) return;

    setSending(true);
    try {
      const res = await apiFetch<{ message: ChatMessageItem }>(
        `/api/matches/${matchId}/chat`,
        {
          method: 'POST',
          token,
          body: JSON.stringify({ text: text.trim() }),
        }
      );
      setText('');
      onNewMessage?.(res.message);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 422) {
          showToast(`Blocked by moderation: ${err.message}`, 'error');
        } else if (err.status === 429) {
          showToast(err.message, 'warning');
        } else {
          showToast(err.message, 'error');
        }
      } else {
        showToast('Unable to send message', 'error');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="flex h-[460px] flex-col rounded-2xl border border-stadium-border bg-stadium-surface/90">
      <div className="flex items-center justify-between border-b border-stadium-border px-4 py-3">
        <div>
          <h2 className="text-sm font-bold text-white">Live Fan Chat</h2>
          <p className="text-[11px] text-slate-400">Max 5 messages / 10s • Pre-broadcast moderation</p>
        </div>
        <ShieldCheck className="h-4 w-4 text-accent-bright" aria-label="AI moderated" />
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {messages.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-500">
            No messages yet. Start the match banter!
          </p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="flex items-start gap-2.5">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stadium-card text-[11px] font-bold text-accent-bright ring-1 ring-stadium-border">
                {m.username.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-xs font-semibold text-white">{m.username}</span>
                  <span className="text-[10px] text-slate-500">
                    {new Date(m.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-0.5 break-words text-sm text-slate-200">{m.text}</p>
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-stadium-border p-3">
        {user ? (
          <form onSubmit={(e) => void handleSend(e)} className="flex gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              placeholder="Cheer your team..."
              aria-label="Chat message"
              className="flex-1 rounded-xl border border-stadium-border bg-stadium-bg px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-accent-neon focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send message"
              className="inline-flex items-center justify-center rounded-xl bg-accent-neon px-4 py-2 text-slate-950 transition hover:bg-accent-bright disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
            <span>Sign in to join the live fan chat.</span>
            <Link
              href="/login"
              className="rounded-lg bg-accent-neon px-3 py-1.5 font-semibold text-slate-950 hover:bg-accent-bright"
            >
              Log in
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
