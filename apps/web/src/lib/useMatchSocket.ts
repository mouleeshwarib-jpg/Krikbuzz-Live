'use client';

import { useEffect, useRef, useState } from 'react';
import type { WsEvent } from '@krikbuzz/shared';
import { WS_BASE_URL } from './config';

export type SocketConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

interface UseMatchSocketOptions {
  matchId: string;
  initialSeq?: number;
  enabled?: boolean;
  onEvent: (event: WsEvent) => void;
  onReconnect?: (lastSeq: number) => void;
}

/**
 * Auto-reconnecting match WebSocket client hook.
 * Always submits `?matchId=<id>&since=<lastSeq>` on reconnect so missed balls
 * are replayed in strict ascending sequence order without gaps or duplicates.
 */
export function useMatchSocket({
  matchId,
  initialSeq = 0,
  enabled = true,
  onEvent,
  onReconnect,
}: UseMatchSocketOptions) {
  const [status, setStatus] = useState<SocketConnectionStatus>('disconnected');
  const lastSeqRef = useRef(initialSeq);
  const onEventRef = useRef(onEvent);
  const onReconnectRef = useRef(onReconnect);

  onEventRef.current = onEvent;
  onReconnectRef.current = onReconnect;

  useEffect(() => {
    if (initialSeq > lastSeqRef.current) {
      lastSeqRef.current = initialSeq;
    }
  }, [initialSeq]);

  useEffect(() => {
    if (!enabled || !matchId) return;

    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    let cancelled = false;

    const connect = (isReconnect: boolean) => {
      if (cancelled) return;
      setStatus(isReconnect ? 'reconnecting' : 'connecting');

      const url = `${WS_BASE_URL}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`;
      socket = new WebSocket(url);

      socket.onopen = () => {
        if (cancelled) return;
        attempt = 0;
        setStatus('connected');
        if (isReconnect) {
          onReconnectRef.current?.(lastSeqRef.current);
        }
      };

      socket.onmessage = (msg) => {
        if (cancelled) return;
        try {
          const event = JSON.parse(String(msg.data)) as WsEvent;
          if (event.type === 'ball') {
            if (event.seq <= lastSeqRef.current) {
              return; // Dedupe safely
            }
            lastSeqRef.current = event.seq;
          }
          onEventRef.current(event);
        } catch {
          // Ignore malformed frame
        }
      };

      socket.onclose = () => {
        if (cancelled) return;
        setStatus('reconnecting');
        const delayMs = Math.min(10_000, 1000 * 2 ** attempt);
        attempt += 1;
        reconnectTimer = setTimeout(() => connect(true), delayMs);
      };

      socket.onerror = () => {
        socket?.close();
      };
    };

    connect(false);

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
      setStatus('disconnected');
    };
  }, [matchId, enabled]);

  return { status, getLastSeq: () => lastSeqRef.current };
}
