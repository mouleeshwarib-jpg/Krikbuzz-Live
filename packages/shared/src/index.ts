// ============================================
// Krikbuzz Live — Shared Domain & API Types
// ============================================

export type UserRole = 'fan' | 'admin';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string | null;
}

export interface AuthResponse {
  token: string;
  user: PublicUser;
}

export interface ApiErrorResponse {
  error: string;
  message: string;
  details?: unknown;
}

export interface HealthResponse {
  status: 'ok';
}

export type PredictionBucket = '0-5' | '6-10' | '11+';

export const PREDICTION_BUCKETS: readonly PredictionBucket[] = [
  '0-5',
  '6-10',
  '11+',
] as const;

export type ExtraType = 'none' | 'wide' | 'no-ball' | 'bye' | 'leg-bye';

export type MatchStatus = 'scheduled' | 'live' | 'completed';

export interface BallPayload {
  over: number;
  ball: number;
  runs: number;
  extras: number;
  extraType?: ExtraType;
  wicket: boolean;
  wicketType?: string | null;
  innings?: number;
  batsmanName?: string | null;
  bowlerName?: string | null;
  isLegal?: boolean;
  commentary?: string | null;
  timestamp?: string;
}

export interface WsBallEvent {
  type: 'ball';
  seq: number;
  matchId: string;
  ball: BallPayload;
}

export interface WsCommentaryEvent {
  type: 'commentary';
  seq: number;
  matchId: string;
  commentary: string;
  source: 'ai' | 'fallback';
}

export interface WsChatEvent {
  type: 'chat';
  matchId: string;
  message: {
    id: string;
    userId: string;
    username: string;
    avatarUrl?: string | null;
    text: string;
    createdAt: string;
  };
}

export interface WsLeaderboardEvent {
  type: 'leaderboard';
  matchId: string;
  innings: number;
  over: number;
}

export interface WsSnapshotEvent {
  type: 'snapshot';
  matchId: string;
  lastSeq: number;
}

export type WsEvent =
  | WsBallEvent
  | WsCommentaryEvent
  | WsChatEvent
  | WsLeaderboardEvent
  | WsSnapshotEvent;

export interface LeaderboardEntryDTO {
  rank: number;
  userId: string;
  username: string;
  avatarUrl?: string | null;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
  accuracyPercentage: number;
}

export const API_ROUTES = {
  HEALTH: '/api/health',
  AUTH_SIGNUP: '/api/auth/signup',
  AUTH_LOGIN: '/api/auth/login',
  MATCHES: '/api/matches',
  WS: '/ws',
} as const;
