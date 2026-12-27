import { env } from '../../config/env.js';
import { matchCache } from '../cache/matchCache.js';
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
  quota?: { hitsToday?: number; hitsLimit?: number };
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
  source: 'cricketdata' | 'datasportsapi';
}

export interface ExternalMatchesResponse {
  configured: boolean;
  provider: 'cricketdata.org' | 'datasportsapi.com';
  cached: boolean;
  fetchedAt: string;
  quota?: {
    hitsToday?: number;
    hitsLimit?: number;
  };
  matches: ExternalLiveMatchDTO[];
  message?: string;
}

interface RawCricApiMatch {
  id: string;
  name?: string;
  matchType?: string;
  status?: string;
  venue?: string;
  dateTimeGMT?: string;
  matchStarted?: boolean;
  matchEnded?: boolean;
  teams?: string[];
  teamInfo?: { name?: string; shortname?: string; img?: string }[];
  score?: { r?: number; w?: number; o?: number; inning?: string }[];
  tossWinner?: string;
  tossChoice?: string;
}

interface RawCricApiResponse<T> {
  status?: string;
  reason?: string;
  data?: T;
  info?: { hitsToday?: number; hitsLimit?: number };
}

export function isCricketDataConfigured(): boolean {
  return Boolean(env.CRICKETDATA_API_KEY && env.CRICKETDATA_API_KEY.trim().length > 0);
}

function classifyLifecycle(m: RawCricApiMatch): 'live' | 'upcoming' | 'completed' {
  if (m.matchEnded) return 'completed';
  if (m.matchStarted) return 'live';
  return 'upcoming';
}

export function normalizeExternalMatch(raw: RawCricApiMatch): ExternalLiveMatchDTO {
  const lifecycle = classifyLifecycle(raw);
  return {
    id: raw.id,
    name: raw.name ?? 'Cricket Match',
    matchType: (raw.matchType ?? 'match').toUpperCase(),
    statusText: raw.status ?? (lifecycle === 'upcoming' ? 'Scheduled' : 'In progress'),
    venue: raw.venue ?? 'Venue TBA',
    dateTimeGMT: raw.dateTimeGMT ?? null,
    matchStarted: Boolean(raw.matchStarted),
    matchEnded: Boolean(raw.matchEnded),
    lifecycle,
    teams: Array.isArray(raw.teams) ? raw.teams : [],
    teamInfo: Array.isArray(raw.teamInfo)
      ? raw.teamInfo.map((t) => ({
          name: t.name ?? '',
          shortName: t.shortname ?? (t.name?.slice(0, 3).toUpperCase() ?? ''),
          img: t.img ?? null,
        }))
      : [],
    score: Array.isArray(raw.score)
      ? raw.score.map((s) => ({
          runs: Number(s.r ?? 0),
          wickets: Number(s.w ?? 0),
          overs: Number(s.o ?? 0),
          inning: s.inning ?? '',
        }))
      : [],
    tossWinner: raw.tossWinner ?? null,
    tossChoice: raw.tossChoice ?? null,
    source: 'cricketdata',
  };
}

function redactKey(text: string): string {
  const key = env.CRICKETDATA_API_KEY?.trim();
  return key ? text.replaceAll(key, '***') : text;
}

const LIST_CACHE_KEY = 'external:cricketdata:currentMatches';
const MAX_PAGES = 3;

function isMajorMatch(m: ExternalLiveMatchDTO): boolean {
  return /\b(t20i|odi|test|india|australia|england|south africa|new zealand|pakistan|sri lanka|west indies|bangladesh|afghanistan)\b/i.test(
    `${m.name} ${m.teams.join(' ')}`
  );
}

export async function fetchOfficialLiveMatches(): Promise<ExternalMatchesResponse> {
  if (!isCricketDataConfigured()) {
    return {
      configured: false,
      provider: 'cricketdata.org',
      cached: false,
      fetchedAt: new Date().toISOString(),
      matches: [],
      message: 'Add CRICKETDATA_API_KEY to .env to stream official live cricket scores.',
    };
  }

  const cached = await matchCache.get<ExternalMatchesResponse>(LIST_CACHE_KEY);
  if (cached) {
    return { ...cached, cached: true };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  try {
    const base = env.CRICKETDATA_BASE_URL.replace(/\/+$/, '');
    const apiKey = encodeURIComponent(env.CRICKETDATA_API_KEY!.trim());

    // Fetch offset=0 first, then additional pages (offset=25, 50) so live international
    // matches on page 2/3 are never missed.
    const firstRes = await fetch(`${base}/currentMatches?apikey=${apiKey}&offset=0`, {
      signal: controller.signal,
    });

    if (!firstRes.ok) {
      return {
        configured: true,
        provider: 'cricketdata.org',
        cached: false,
        fetchedAt: new Date().toISOString(),
        matches: [],
        message: `CricketData.org responded with HTTP ${firstRes.status}.`,
      };
    }

    const firstBody = (await firstRes.json()) as RawCricApiResponse<RawCricApiMatch[]> & {
      info?: { hitsToday?: number; hitsLimit?: number; totalRows?: number };
    };

    if (firstBody.status !== 'success' || !Array.isArray(firstBody.data)) {
      return {
        configured: true,
        provider: 'cricketdata.org',
        cached: false,
        fetchedAt: new Date().toISOString(),
        matches: [],
        message: redactKey(firstBody.reason ?? 'CricketData.org did not return live match data.'),
      };
    }

    const allRaw: RawCricApiMatch[] = [...firstBody.data];
    let latestInfo = firstBody.info;
    const totalRows = Number(firstBody.info?.totalRows ?? allRaw.length);

    const extraOffsets: number[] = [];
    for (let page = 1; page < MAX_PAGES; page += 1) {
      const offset = page * 25;
      if (offset < totalRows) extraOffsets.push(offset);
    }

    if (extraOffsets.length > 0) {
      const extraResults = await Promise.all(
        extraOffsets.map(async (offset) => {
          try {
            const r = await fetch(`${base}/currentMatches?apikey=${apiKey}&offset=${offset}`, {
              signal: controller.signal,
            });
            if (!r.ok) return null;
            return (await r.json()) as RawCricApiResponse<RawCricApiMatch[]>;
          } catch {
            return null;
          }
        })
      );

      for (const pageBody of extraResults) {
        if (pageBody?.status === 'success' && Array.isArray(pageBody.data)) {
          allRaw.push(...pageBody.data);
          if (pageBody.info) latestInfo = pageBody.info;
        }
      }
    }

    // Deduplicate by match ID
    const uniqueById = new Map<string, ExternalLiveMatchDTO>();
    for (const raw of allRaw) {
      if (raw?.id && !uniqueById.has(raw.id)) {
        uniqueById.set(raw.id, normalizeExternalMatch(raw));
      }
    }

    // Sort live matches first (major international matches prioritized), then upcoming, then completed.
    const order = { live: 0, upcoming: 1, completed: 2 } as const;
    const normalized = [...uniqueById.values()].sort((a, b) => {
      const lifecycleDiff = order[a.lifecycle] - order[b.lifecycle];
      if (lifecycleDiff !== 0) return lifecycleDiff;
      const majorDiff = Number(isMajorMatch(b)) - Number(isMajorMatch(a));
      if (majorDiff !== 0) return majorDiff;
      return (b.dateTimeGMT ?? '').localeCompare(a.dateTimeGMT ?? '');
    });

    const payload: ExternalMatchesResponse = {
      configured: true,
      provider: 'cricketdata.org',
      cached: false,
      fetchedAt: new Date().toISOString(),
      quota: latestInfo
        ? { hitsToday: latestInfo.hitsToday, hitsLimit: latestInfo.hitsLimit }
        : undefined,
      matches: normalized,
    };

    await matchCache.set(LIST_CACHE_KEY, payload, env.CRICKETDATA_CACHE_TTL_MS);
    return payload;
  } catch (err) {
    return {
      configured: true,
      provider: 'cricketdata.org',
      cached: false,
      fetchedAt: new Date().toISOString(),
      matches: [],
      message: redactKey(err instanceof Error ? err.message : 'Unable to reach CricketData.org'),
    };
  } finally {
    clearTimeout(timeout);
  }
}

interface RawScorecardBatting {
  batsman?: { name?: string };
  dismissal?: string;
  'dismissal-text'?: string;
  r?: number;
  b?: number;
  '4s'?: number;
  '6s'?: number;
  sr?: number;
}

interface RawScorecardBowling {
  bowler?: { name?: string };
  o?: number;
  m?: number;
  r?: number;
  w?: number;
  nb?: number;
  wd?: number;
  eco?: number;
}

interface RawScorecardCatching {
  catcher?: { name?: string };
  catch?: number;
  stumped?: number;
  runout?: number;
}

interface RawScorecardInnings {
  inning?: string;
  batting?: RawScorecardBatting[];
  bowling?: RawScorecardBowling[];
  catching?: RawScorecardCatching[];
  extras?: { r?: number; b?: number; lb?: number; w?: number; nb?: number; p?: number };
  totals?: { R?: number; W?: number; O?: number; RR?: number };
}

function oversToBalls(overs: number): number {
  if (!Number.isFinite(overs) || overs <= 0) return 0;
  const whole = Math.floor(overs);
  const part = Math.round((overs - whole) * 10);
  return whole * 6 + Math.min(5, Math.max(0, part));
}

function cleanInning(inning: string): string {
  return inning.replace(/,([^,]+)(?=\s+Inning)/i, '').trim();
}

export async function fetchOfficialMatchScorecard(
  externalId: string
): Promise<ExternalMatchScorecardResponse> {
  if (externalId.startsWith('ds:')) {
    return fetchDataSportsScorecard(externalId.slice(3));
  }

  if (!isCricketDataConfigured()) {
    return {
      configured: false,
      cached: false,
      fetchedAt: new Date().toISOString(),
      match: null,
      scorecard: [],
      message: 'CRICKETDATA_API_KEY is not configured.',
    };
  }

  const cacheKey = `external:cricketdata:scorecard:${externalId}`;
  const cached = await matchCache.get<ExternalMatchScorecardResponse>(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const base = env.CRICKETDATA_BASE_URL.replace(/\/+$/, '');
    const url = `${base}/match_scorecard?apikey=${encodeURIComponent(
      env.CRICKETDATA_API_KEY!.trim()
    )}&id=${encodeURIComponent(externalId)}`;

    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      return {
        configured: true,
        cached: false,
        fetchedAt: new Date().toISOString(),
        match: null,
        scorecard: [],
        message: `CricketData.org responded with HTTP ${res.status}.`,
      };
    }

    const body = (await res.json()) as RawCricApiResponse<
      RawCricApiMatch & { scorecard?: RawScorecardInnings[] }
    >;

    if (body.status !== 'success' || !body.data) {
      return {
        configured: true,
        cached: false,
        fetchedAt: new Date().toISOString(),
        match: null,
        scorecard: [],
        message: redactKey(body.reason ?? 'Scorecard unavailable for this match.'),
      };
    }

    const match = normalizeExternalMatch(body.data);
    const rawCards = Array.isArray(body.data.scorecard) ? body.data.scorecard : [];

    const scorecard: ExternalScorecardInningsDTO[] = rawCards.map((card, idx) => {
      const batting: ExternalBattingRow[] = (card.batting ?? []).map((b) => {
        const dismissalText = (b['dismissal-text'] ?? b.dismissal ?? 'not out').trim();
        const isNotOut = /not out|batting/i.test(dismissalText) || !b.dismissal;
        return {
          batsmanName: b.batsman?.name ?? 'Batter',
          dismissalText,
          isNotOut,
          runs: Number(b.r ?? 0),
          balls: Number(b.b ?? 0),
          fours: Number(b['4s'] ?? 0),
          sixes: Number(b['6s'] ?? 0),
          strikeRate: Number(b.sr ?? 0),
        };
      });

      const bowling: ExternalBowlingRow[] = (card.bowling ?? []).map((bw) => ({
        bowlerName: bw.bowler?.name ?? 'Bowler',
        overs: Number(bw.o ?? 0),
        maidens: Number(bw.m ?? 0),
        runs: Number(bw.r ?? 0),
        wickets: Number(bw.w ?? 0),
        noBalls: Number(bw.nb ?? 0),
        wides: Number(bw.wd ?? 0),
        economy: Number(bw.eco ?? 0),
      }));

      const catching: ExternalCatchingRow[] = (card.catching ?? []).map((c) => ({
        playerName: c.catcher?.name ?? 'Fielder',
        catches: Number(c.catch ?? 0),
        stumped: Number(c.stumped ?? 0),
        runOuts: Number(c.runout ?? 0),
      }));

      const summaryScore = match.score[idx];
      const batRunsSum = batting.reduce((acc, row) => acc + row.runs, 0);
      const totalRuns = Number(card.totals?.R ?? summaryScore?.runs ?? batRunsSum);
      const totalWickets = Number(card.totals?.W ?? summaryScore?.wickets ?? 0);
      const totalOvers = Number(card.totals?.O ?? summaryScore?.overs ?? 0);
      const legalBalls = oversToBalls(totalOvers);
      const runRate =
        card.totals?.RR !== undefined
          ? Number(card.totals.RR)
          : legalBalls > 0
            ? Math.round(((totalRuns * 6) / legalBalls) * 100) / 100
            : 0;

      const hasExtrasObj = card.extras && typeof card.extras.r === 'number';
      const extrasTotal = hasExtrasObj
        ? Number(card.extras!.r ?? 0)
        : Math.max(0, totalRuns - batRunsSum);

      return {
        inning: cleanInning(card.inning ?? summaryScore?.inning ?? `Innings ${idx + 1}`),
        batting,
        bowling,
        catching,
        extras: {
          total: extrasTotal,
          byes: hasExtrasObj ? Number(card.extras?.b ?? 0) : undefined,
          legByes: hasExtrasObj ? Number(card.extras?.lb ?? 0) : undefined,
          wides: hasExtrasObj ? Number(card.extras?.w ?? 0) : undefined,
          noBalls: hasExtrasObj ? Number(card.extras?.nb ?? 0) : undefined,
          penalty: hasExtrasObj ? Number(card.extras?.p ?? 0) : undefined,
          derived: !hasExtrasObj,
        },
        totalRuns,
        totalWickets,
        totalOvers,
        runRate,
      };
    });

    const payload: ExternalMatchScorecardResponse = {
      configured: true,
      cached: false,
      fetchedAt: new Date().toISOString(),
      quota: body.info
        ? { hitsToday: body.info.hitsToday, hitsLimit: body.info.hitsLimit }
        : undefined,
      match,
      scorecard,
    };

    await matchCache.set(cacheKey, payload, Math.max(45_000, env.CRICKETDATA_CACHE_TTL_MS));
    return payload;
  } catch (err) {
    return {
      configured: true,
      cached: false,
      fetchedAt: new Date().toISOString(),
      match: null,
      scorecard: [],
      message: redactKey(err instanceof Error ? err.message : 'Unable to fetch match scorecard.'),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchOfficialMatchInfo(
  externalId: string
): Promise<{ configured: boolean; match: ExternalLiveMatchDTO | null; cached: boolean; message?: string }> {
  if (externalId.startsWith('ds:')) {
    const feed = await fetchDataSportsLiveMatches();
    const match = feed.matches.find((m) => m.id === externalId) ?? null;
    return { configured: feed.configured, match, cached: feed.cached };
  }

  if (!isCricketDataConfigured()) {
    return {
      configured: false,
      match: null,
      cached: false,
      message: 'CRICKETDATA_API_KEY is not configured.',
    };
  }

  const cacheKey = `external:cricketdata:match:${externalId}`;
  const cached = await matchCache.get<ExternalLiveMatchDTO>(cacheKey);
  if (cached) {
    return { configured: true, match: cached, cached: true };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);

  try {
    const base = env.CRICKETDATA_BASE_URL.replace(/\/+$/, '');
    const url = `${base}/match_info?apikey=${encodeURIComponent(
      env.CRICKETDATA_API_KEY!.trim()
    )}&id=${encodeURIComponent(externalId)}`;

    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      return {
        configured: true,
        match: null,
        cached: false,
        message: `CricketData.org responded with HTTP ${res.status}.`,
      };
    }

    const body = (await res.json()) as RawCricApiResponse<RawCricApiMatch>;
    if (body.status !== 'success' || !body.data) {
      return {
        configured: true,
        match: null,
        cached: false,
        message: redactKey(body.reason ?? 'Match info unavailable.'),
      };
    }

    const match = normalizeExternalMatch(body.data);
    await matchCache.set(cacheKey, match, Math.max(30_000, env.CRICKETDATA_CACHE_TTL_MS));
    return { configured: true, match, cached: false };
  } catch (err) {
    return {
      configured: true,
      match: null,
      cached: false,
      message: redactKey(err instanceof Error ? err.message : 'Unable to reach CricketData.org'),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function getLiveScoreProviderStatus() {
  return {
    selectedProvider: env.LIVE_SCORE_PROVIDER,
    datasportsapiConfigured: isDataSportsApiConfigured(),
    cricketdataConfigured: isCricketDataConfigured(),
  };
}

function matchFingerprint(m: ExternalLiveMatchDTO): string {
  const sortedTeams = m.teams
    .map((t) => t.toLowerCase().replace(/[^a-z0-9]/g, ''))
    .sort()
    .join('|');
  return sortedTeams;
}

/**
 * Unified official live-score fetcher respecting LIVE_SCORE_PROVIDER:
 * - 'datasportsapi': uses DataSportsAPI v2 only
 * - 'cricketdata': uses CricketData.org only
 * - 'auto' (default): MERGES both configured providers, deduplicating matches and
 *   pinning LIVE major international matches (like Google live score) at the very top!
 */
export async function getOfficialLiveMatches(): Promise<ExternalMatchesResponse> {
  const mode = env.LIVE_SCORE_PROVIDER;

  if (mode === 'datasportsapi') {
    return fetchDataSportsLiveMatches();
  }
  if (mode === 'cricketdata') {
    return fetchOfficialLiveMatches();
  }

  const hasDs = isDataSportsApiConfigured();
  const hasCd = isCricketDataConfigured();

  if (!hasDs && !hasCd) {
    return {
      configured: false,
      provider: 'datasportsapi.com',
      cached: false,
      fetchedAt: new Date().toISOString(),
      matches: [],
      message:
        'Add DATASPORTSAPI_KEY or CRICKETDATA_API_KEY to .env to stream official live cricket scores.',
    };
  }

  const [dsRes, cdRes] = await Promise.all([
    hasDs ? fetchDataSportsLiveMatches() : Promise.resolve(null),
    hasCd ? fetchOfficialLiveMatches() : Promise.resolve(null),
  ]);

  // Merge: DataSportsAPI first (fresher live domestic scores + exact W/O), then
  // CricketData.org (adds international Tests/ODIs/T20Is missing from DataSportsAPI).
  const byTeams = new Map<string, ExternalLiveMatchDTO>();
  for (const m of dsRes?.matches ?? []) {
    byTeams.set(matchFingerprint(m), m);
  }
  for (const m of cdRes?.matches ?? []) {
    const fp = matchFingerprint(m);
    if (!byTeams.has(fp)) {
      byTeams.set(fp, m);
    }
  }

  const order = { live: 0, upcoming: 1, completed: 2 } as const;
  const isIntl = (m: ExternalLiveMatchDTO) =>
    /\b(test|t20i|odi|women tour|tour of)\b/i.test(m.name);

  const merged = [...byTeams.values()].sort((a, b) => {
    const lifecycleDiff = order[a.lifecycle] - order[b.lifecycle];
    if (lifecycleDiff !== 0) return lifecycleDiff;
    const intlDiff = Number(isIntl(b)) - Number(isIntl(a));
    if (intlDiff !== 0) return intlDiff;
    return (b.dateTimeGMT ?? '').localeCompare(a.dateTimeGMT ?? '');
  });

  const primaryProvider =
    (cdRes?.matches.length ?? 0) > 0 && (dsRes?.matches.length ?? 0) === 0
      ? 'cricketdata.org'
      : 'datasportsapi.com';

  return {
    configured: true,
    provider: primaryProvider,
    cached: Boolean((dsRes?.cached ?? true) && (cdRes?.cached ?? true)),
    fetchedAt: new Date().toISOString(),
    quota: cdRes?.quota,
    matches: merged,
    message:
      merged.length === 0 ? (dsRes?.message ?? cdRes?.message) : undefined,
  };
}
