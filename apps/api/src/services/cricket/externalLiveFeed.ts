import {
  fetchDataSportsLiveMatches,
  fetchDataSportsScorecard,
  isDataSportsApiConfigured,
} from './dataSportsApiClient.js';

export interface ExternalTeamInfo {
  name: string;
  shortName: string;
  img?: string | null;
}

export interface ExternalScoreEntry {
  runs: number;
  wickets: number;
  overs: number;
  inning: string;
}

export interface ExternalBattingRow {
  batsmanName: string;
  dismissalText: string;
  isNotOut: boolean;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
}

export interface ExternalBowlingRow {
  bowlerName: string;
  overs: number;
  maidens: number;
  runs: number;
  wickets: number;
  noBalls: number;
  wides: number;
  economy: number;
}

export interface ExternalCatchingRow {
  playerName: string;
  catches: number;
  stumped: number;
  runOuts: number;
}

export interface ExternalScorecardInningsDTO {
  inning: string;
  batting: ExternalBattingRow[];
  bowling: ExternalBowlingRow[];
  catching: ExternalCatchingRow[];
  extras: {
    total: number;
    byes?: number;
    legByes?: number;
    wides?: number;
    noBalls?: number;
    penalty?: number;
    derived: boolean;
  };
  totalRuns: number;
  totalWickets: number;
  totalOvers: number;
  runRate: number;
}

export interface ExternalMatchScorecardResponse {
  configured: boolean;
  cached: boolean;
  fetchedAt: string;
  match: ExternalLiveMatchDTO | null;
  scorecard: ExternalScorecardInningsDTO[];
  message?: string;
}

export interface ExternalLiveMatchDTO {
  id: string;
  name: string;
  matchType: string;
  statusText: string;
  venue: string;
  dateTimeGMT: string | null;
  matchStarted: boolean;
  matchEnded: boolean;
  lifecycle: 'live' | 'upcoming' | 'completed';
  teams: string[];
  teamInfo: ExternalTeamInfo[];
  score: ExternalScoreEntry[];
  tossWinner?: string | null;
  tossChoice?: string | null;
  source: 'datasportsapi';
}

export interface ExternalMatchesResponse {
  configured: boolean;
  provider: 'datasportsapi.com';
  cached: boolean;
  fetchedAt: string;
  matches: ExternalLiveMatchDTO[];
  message?: string;
}

function stripDsPrefix(externalId: string): string {
  return externalId.startsWith('ds:') ? externalId.slice(3) : externalId;
}

export function getLiveScoreProviderStatus() {
  return {
    provider: 'datasportsapi.com',
    datasportsapiConfigured: isDataSportsApiConfigured(),
  };
}

export async function getOfficialLiveMatches(): Promise<ExternalMatchesResponse> {
  return fetchDataSportsLiveMatches();
}

export async function fetchOfficialMatchInfo(
  externalId: string
): Promise<{ configured: boolean; match: ExternalLiveMatchDTO | null; cached: boolean; message?: string }> {
  const normalizedId = externalId.startsWith('ds:') ? externalId : `ds:${externalId}`;
  const feed = await fetchDataSportsLiveMatches();
  const match = feed.matches.find((m) => m.id === normalizedId) ?? null;
  return {
    configured: feed.configured,
    match,
    cached: feed.cached,
    message: match ? undefined : feed.message ?? 'Match not found in current DataSportsAPI live feed.',
  };
}

export async function fetchOfficialMatchScorecard(
  externalId: string
): Promise<ExternalMatchScorecardResponse> {
  return fetchDataSportsScorecard(stripDsPrefix(externalId));
}
