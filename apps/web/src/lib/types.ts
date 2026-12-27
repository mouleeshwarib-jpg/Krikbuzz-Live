import type { ExtraType, LeaderboardEntryDTO, MatchStatus, PredictionBucket } from '@krikbuzz/shared';

export interface TeamInfo {
  id: string;
  code: string;
  name: string;
  shortName: string;
  flagEmoji: string;
  primaryColor?: string | null;
}

export interface BallItem {
  id?: string;
  seq: number;
  matchId: string;
  innings?: number;
  over: number;
  ball: number;
  runs: number;
  extras: number;
  extraType?: ExtraType | string;
  totalRuns?: number;
  isLegal?: boolean;
  wicket: boolean;
  wicketType?: string | null;
  batsmanName?: string | null;
  bowlerName?: string | null;
  commentary?: string | null;
  label?: string;
  createdAt?: string;
}

export interface MatchListItem {
  id: string;
  title: string;
  format: string;
  oversPerInnings: number;
  venue: string;
  status: MatchStatus;
  currentInnings: number;
  target: number | null;
  lastSeq: number;
  resultText: string | null;
  startTime: string;
  teamA: TeamInfo;
  teamB: TeamInfo;
  simulator: {
    isRunning: boolean;
    lastTickAt: string | null;
    totalBallsSimulated: number;
  } | null;
  scoreboard: {
    inningsNumber: number;
    battingTeam: TeamInfo;
    bowlingTeam: TeamInfo;
    runs: number;
    wickets: number;
    legalBalls: number;
    overs: string;
    currentRunRate: number;
    requiredRunRate: number | null;
    extras: {
      total: number;
      wides: number;
      noBalls: number;
      byes: number;
      legByes: number;
    };
    striker: { id: string; name: string } | null;
    nonStriker: { id: string; name: string } | null;
    bowler: { id: string; name: string } | null;
    isCompleted: boolean;
  } | null;
  inningsSummary: {
    inningsNumber: number;
    battingTeamCode: string;
    battingTeamName: string;
    runs: number;
    wickets: number;
    overs: string;
    isCompleted: boolean;
  }[];
  recentBalls: BallItem[];
}

export interface BatterStat {
  playerId: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  strikeRate: number;
}

export interface BowlerStat {
  playerId: string;
  name: string;
  legalBalls: number;
  runsConceded: number;
  wickets: number;
  overs: string;
  economy: number;
}

export interface MatchDetails extends MatchListItem {
  battingStats: BatterStat[];
  bowlingStats: BowlerStat[];
}

export interface UserPredictionItem {
  id: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  actualRuns: number | null;
  actualBucket: PredictionBucket | null;
  pointsAwarded: number | null;
  isCorrect: boolean | null;
  scoredAt: string | null;
  createdAt: string;
}

export interface ChatMessageItem {
  id: string;
  userId: string;
  username: string;
  avatarUrl?: string | null;
  text: string;
  createdAt: string;
}

export interface CommentaryItem {
  seq: number;
  matchId: string;
  over: number;
  ball: number;
  innings: number;
  runs: number;
  extras: number;
  extraType: string;
  wicket: boolean;
  wicketType?: string | null;
  batsmanName?: string | null;
  bowlerName?: string | null;
  commentary: string;
  source: 'ai' | 'fallback';
  createdAt: string;
}

export type { LeaderboardEntryDTO, PredictionBucket };
