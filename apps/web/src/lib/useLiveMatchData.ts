'use client';

import { useCallback, useEffect, useState } from 'react';
import type { WsEvent } from '@krikbuzz/shared';
import { apiFetch } from './api';
import { useMatchSocket } from './useMatchSocket';
import type {
  BallItem,
  ChatMessageItem,
  CommentaryItem,
  LeaderboardEntryDTO,
  MatchDetails,
  UserPredictionItem,
} from './types';
import { useAuth } from '@/components/AuthProvider';

export function useLiveMatchData(matchId: string) {
  const { token } = useAuth();
  const [match, setMatch] = useState<MatchDetails | null>(null);
  const [balls, setBalls] = useState<BallItem[]>([]);
  const [commentary, setCommentary] = useState<CommentaryItem[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntryDTO[]>([]);
  const [myPredictions, setMyPredictions] = useState<UserPredictionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSnapshot = useCallback(async () => {
    try {
      const [matchRes, ballsRes, commRes, chatRes, lbRes] = await Promise.all([
        apiFetch<{ match: MatchDetails }>(`/api/matches/${matchId}`, { token: null }),
        apiFetch<{ balls: BallItem[] }>(`/api/matches/${matchId}/balls?since=0`, { token: null }),
        apiFetch<{ commentary: CommentaryItem[] }>(`/api/matches/${matchId}/commentary?limit=40`, { token: null }),
        apiFetch<{ messages: ChatMessageItem[] }>(`/api/matches/${matchId}/chat?limit=60`, { token: null }),
        apiFetch<{ leaderboard: LeaderboardEntryDTO[] }>(`/api/matches/${matchId}/leaderboard`, { token: null }),
      ]);

      setMatch(matchRes.match);
      setBalls(ballsRes.balls);
      setCommentary(commRes.commentary);
      setChatMessages(chatRes.messages);
      setLeaderboard(lbRes.leaderboard);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load match data');
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  const refreshScorecardOnly = useCallback(async () => {
    try {
      const matchRes = await apiFetch<{ match: MatchDetails }>(`/api/matches/${matchId}`, {
        token: null,
      });
      setMatch(matchRes.match);
    } catch {
      // Keep existing scorecard on transient error
    }
  }, [matchId]);

  const refreshLeaderboard = useCallback(async () => {
    try {
      const lbRes = await apiFetch<{ leaderboard: LeaderboardEntryDTO[] }>(
        `/api/matches/${matchId}/leaderboard`,
        { token: null }
      );
      setLeaderboard(lbRes.leaderboard);
    } catch {
      // Ignore transient error
    }
  }, [matchId]);

  const loadMyPredictions = useCallback(async () => {
    if (!token) {
      setMyPredictions([]);
      return;
    }
    try {
      const res = await apiFetch<{ predictions: UserPredictionItem[] }>(
        `/api/matches/${matchId}/predictions/me`,
        { token }
      );
      setMyPredictions(res.predictions);
    } catch {
      // Ignore
    }
  }, [matchId, token]);

  useEffect(() => {
    setLoading(true);
    void loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    void loadMyPredictions();
  }, [loadMyPredictions]);

  const handleWsEvent = useCallback(
    (event: WsEvent) => {
      if (event.type === 'ball') {
        const incoming: BallItem = {
          seq: event.seq,
          matchId: event.matchId,
          over: event.ball.over,
          ball: event.ball.ball,
          runs: event.ball.runs,
          extras: event.ball.extras,
          extraType: event.ball.extraType,
          totalRuns: event.ball.runs + event.ball.extras,
          isLegal: event.ball.isLegal,
          wicket: event.ball.wicket,
          wicketType: event.ball.wicketType,
          innings: event.ball.innings,
          batsmanName: event.ball.batsmanName,
          bowlerName: event.ball.bowlerName,
          createdAt: event.ball.timestamp,
        };
        setBalls((prev) =>
          prev.some((b) => b.seq === incoming.seq) ? prev : [...prev, incoming]
        );
        // Resync authoritative scoreboard from backend
        void refreshScorecardOnly();
      } else if (event.type === 'commentary') {
        setCommentary((prev) => {
          if (prev.some((c) => c.seq === event.seq)) return prev;
          const matchingBall = balls.find((b) => b.seq === event.seq);
          const item: CommentaryItem = {
            seq: event.seq,
            matchId: event.matchId,
            over: matchingBall?.over ?? 0,
            ball: matchingBall?.ball ?? 0,
            innings: matchingBall?.innings ?? match?.currentInnings ?? 1,
            runs: matchingBall?.runs ?? 0,
            extras: matchingBall?.extras ?? 0,
            extraType: String(matchingBall?.extraType ?? 'none'),
            wicket: matchingBall?.wicket ?? false,
            wicketType: matchingBall?.wicketType ?? null,
            batsmanName: matchingBall?.batsmanName ?? null,
            bowlerName: matchingBall?.bowlerName ?? null,
            commentary: event.commentary,
            source: event.source,
            createdAt: new Date().toISOString(),
          };
          return [item, ...prev].slice(0, 80);
        });
      } else if (event.type === 'chat') {
        setChatMessages((prev) =>
          prev.some((m) => m.id === event.message.id) ? prev : [...prev, event.message]
        );
      } else if (event.type === 'leaderboard') {
        void refreshLeaderboard();
        void loadMyPredictions();
      }
    },
    [balls, loadMyPredictions, match?.currentInnings, refreshLeaderboard, refreshScorecardOnly]
  );

  const { status: socketStatus } = useMatchSocket({
    matchId,
    initialSeq: match?.lastSeq ?? 0,
    enabled: !loading && Boolean(match),
    onEvent: handleWsEvent,
    onReconnect: () => {
      void refreshScorecardOnly();
      void refreshLeaderboard();
    },
  });

  return {
    match,
    balls,
    commentary,
    chatMessages,
    setChatMessages,
    leaderboard,
    myPredictions,
    setMyPredictions,
    loading,
    error,
    socketStatus,
    reload: loadSnapshot,
  };
}
