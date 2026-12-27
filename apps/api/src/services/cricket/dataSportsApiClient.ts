import { env } from '../../config/env.js';
import { matchCache } from '../cache/matchCache.js';
import type {
  ExternalBattingRow,
  ExternalBowlingRow,
  ExternalLiveMatchDTO,
  ExternalMatchesResponse,
  ExternalMatchScorecardResponse,
  ExternalScorecardInningsDTO,
  ExternalScoreEntry,
} from './externalLiveFeed.js';

interface RawDataSportsTeam {
  id?: string | number;
  name?: string;
  shortName?: string;
  shortCode?: string;
  code?: string;
  image?: string | null;
  logo?: string | null;
}

interface RawDataSportsInningScore {
  runs?: number;
  wickets?: number;
  overs?: number;
  runRate?: number;
  target?: number | null;
  requiredRunRate?: number | null;
  superOver?: boolean;
}

interface RawDataSportsScore {
  current?: string | number;
  overs?: number;
  innings?: Record<string, RawDataSportsInningScore>;
  periods?: Record<string, RawDataSportsInningScore>;
}

export interface RawDataSportsMatch {
  id: string | number;
  sport?: string;
  startTime?: string;
  updatedAt?: string;
  status?: {
    type?: string;
    phase?: string;
    description?: string;
    label?: string;
    period?: string;
  };
  home?: RawDataSportsTeam;
  away?: RawDataSportsTeam;
  homeScore?: RawDataSportsScore;
  awayScore?: RawDataSportsScore;
  league?: {
    name?: string;
    category?: string;
  };
  venue?: {
    name?: string;
    city?: string;
  };
  toss?: {
    winner?: string;
    decision?: string;
    choice?: string;
  };
}

interface RawDataSportsScorecardBatting {
  batter?: { name?: string };
  state?: string;
  dismissal?: string | null;
  description?: string | null;
  bowler?: { name?: string } | null;
  fielder?: { name?: string } | null;
  runs?: number;
  balls?: number;
  fours?: number;
  sixes?: number;
  strikeRate?: number;
}

interface RawDataSportsScorecardBowling {
  bowler?: { name?: string };
  overs?: number;
  maidens?: number;
  runs?: number;
  wickets?: number;
  wides?: number;
  noBalls?: number;
  economy?: number;
}

interface RawDataSportsScorecardInnings {
  inning?: string;
  battingTeam?: { name?: string };
  runs?: number;
  wickets?: number;
  overs?: number;
  extras?: {
    total?: number;
    wides?: number;
    noBalls?: number;
    byes?: number;
    legByes?: number;
    penalties?: number;
  };
  batting?: RawDataSportsScorecardBatting[];
  bowling?: RawDataSportsScorecardBowling[];
}

export function isDataSportsApiConfigured(): boolean {
  return Boolean(env.DATASPORTSAPI_KEY && env.DATASPORTSAPI_KEY.trim().length > 0);
}

function redactKey(text: string): string {
  const key = env.DATASPORTSAPI_KEY?.trim();
  return key ? text.replaceAll(key, '***') : text;
}

function oversToBalls(overs: number): number {
  if (!Number.isFinite(overs) || overs <= 0) return 0;
  const whole = Math.floor(overs);
  const part = Math.round((overs - whole) * 10);
  return whole * 6 + Math.min(5, Math.max(0, part));
}

function parseScoreString(raw: string | number | undefined): { runs: number; wickets: number } | null {
  if (raw === undefined || raw === null) return null;
  const str = String(raw).trim();
  if (!str || str === '0') return null;
  const m = str.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (m) {
    return { runs: Number(m[1]), wickets: Number(m[2]) };
  }
  const num = Number(str);
  return Number.isFinite(num) && num > 0 ? { runs: num, wickets: 0 } : null;
}

function formatInningKey(key: string): string {
  const m = key.match(/(\d+)/);
  return m ? `Inning ${m[1]}` : key;
}

function extractTeamScores(
  teamName: string,
  scoreObj: RawDataSportsScore | undefined
): ExternalScoreEntry[] {
  if (!scoreObj) return [];
  const entries: ExternalScoreEntry[] = [];

  // Primary DataSportsAPI v2 structure: scoreObj.innings
  const sourceMap =
    scoreObj.innings && Object.keys(scoreObj.innings).length > 0
      ? scoreObj.innings
      : scoreObj.periods;

  if (sourceMap && typeof sourceMap === 'object') {
    for (const [key, inn] of Object.entries(sourceMap)) {
      if (
        inn &&
        (inn.runs !== undefined || inn.wickets !== undefined || inn.overs !== undefined)
      ) {
        entries.push({
          runs: Number(inn.runs ?? 0),
          wickets: Number(inn.wickets ?? 0),
          overs: Number(inn.overs ?? 0),
          inning: `${teamName} ${formatInningKey(key)}`.trim(),
        });
      }
    }
  }

  if (entries.length === 0) {
    const parsed = parseScoreString(scoreObj.current);
    if (parsed) {
      entries.push({
        runs: parsed.runs,
        wickets: parsed.wickets,
        overs: Number(scoreObj.overs ?? 0),
        inning: `${teamName} Inning 1`,
      });
    }
  }

  return entries;
}

function classifyLifecycle(
  status: RawDataSportsMatch['status']
): 'live' | 'upcoming' | 'completed' {
  const combined = `${status?.type ?? ''} ${status?.phase ?? ''} ${status?.label ?? ''}`.toLowerCase();
  if (/\b(finished|complete|completed|ended|closed|ft|abandoned|cancelled|canceled)\b/.test(combined)) {
    return 'completed';
  }
  if (/\b(live|inprogress|in_progress|break|ongoing|playing|willcontinue|stumps|lunch|tea)\b/.test(combined)) {
    return 'live';
  }
  return 'upcoming';
}

function buildDismissalText(b: RawDataSportsScorecardBatting): { text: string; isNotOut: boolean } {
  const state = (b.state ?? '').toLowerCase();
  if (state === 'notout' || state === 'not_out' || state === 'batting' || !b.dismissal) {
    return { text: 'not out', isNotOut: true };
  }
  const type = (b.dismissal ?? b.description ?? 'out').toLowerCase();
  const bowler = b.bowler?.name;
  const fielder = b.fielder?.name;
  if (type === 'caught' && fielder && bowler) return { text: `c ${fielder} b ${bowler}`, isNotOut: false };
  if (type === 'caught' && bowler) return { text: `c & b ${bowler}`, isNotOut: false };
  if (type === 'bowled' && bowler) return { text: `b ${bowler}`, isNotOut: false };
  if (type === 'lbw' && bowler) return { text: `lbw b ${bowler}`, isNotOut: false };
  if (type === 'stumped' && fielder && bowler) return { text: `st ${fielder} b ${bowler}`, isNotOut: false };
  if (type === 'runout' || type === 'run out') {
    return { text: fielder ? `run out (${fielder})` : 'run out', isNotOut: false };
  }
  return { text: bowler ? `${b.description ?? b.dismissal} b ${bowler}` : (b.description ?? b.dismissal ?? 'out'), isNotOut: false };
}

export function normalizeDataSportsMatch(raw: RawDataSportsMatch): ExternalLiveMatchDTO {
  const homeName = raw.home?.name?.trim() || 'Home Team';
  const awayName = raw.away?.name?.trim() || 'Away Team';
  const lifecycle = classifyLifecycle(raw.status);
  const leagueName = raw.league?.name?.trim();
  const venueParts = [raw.venue?.name, raw.venue?.city].filter(Boolean).join(', ');
  const score = [
    ...extractTeamScores(homeName, raw.homeScore),
    ...extractTeamScores(awayName, raw.awayScore),
  ];

  let tossWinner: string | null = null;
  if (raw.toss?.winner === 'home') tossWinner = homeName;
  else if (raw.toss?.winner === 'away') tossWinner = awayName;
  else if (raw.toss?.winner) tossWinner = raw.toss.winner;

  const tossChoice = raw.toss?.decision ?? raw.toss?.choice ?? null;

  return {
    id: `ds:${raw.id}`,
    name: leagueName ? `${homeName} vs ${awayName}, ${leagueName}` : `${homeName} vs ${awayName}`,
    matchType: (
      raw.league?.name?.match(/\b(T20I|T20|ODI|TEST|LIST A)\b/i)?.[1] ??
      (leagueName?.toLowerCase().includes('vijay hazare') ? 'LIST A' : 'CRICKET')
    ).toUpperCase(),
    statusText:
      raw.status?.description?.trim() ||
      raw.status?.label?.trim() ||
      (lifecycle === 'live' ? 'Live' : lifecycle === 'completed' ? 'Completed' : 'Upcoming'),
    venue: venueParts || 'Venue TBA',
    dateTimeGMT: raw.startTime ?? null,
    matchStarted: lifecycle !== 'upcoming',
    matchEnded: lifecycle === 'completed',
    lifecycle,
    teams: [homeName, awayName],
    teamInfo: [
      {
        name: homeName,
        shortName: raw.home?.shortName ?? raw.home?.shortCode ?? raw.home?.code ?? homeName.slice(0, 3).toUpperCase(),
        img: raw.home?.image ?? raw.home?.logo ?? null,
      },
      {
        name: awayName,
        shortName: raw.away?.shortName ?? raw.away?.shortCode ?? raw.away?.code ?? awayName.slice(0, 3).toUpperCase(),
        img: raw.away?.image ?? raw.away?.logo ?? null,
      },
    ],
    score,
    tossWinner,
    tossChoice,
    source: 'datasportsapi',
  };
}

const DS_LIST_CACHE_KEY = 'external:datasportsapi:allCricketScores';
const DS_LIVE_CACHE_KEY = 'external:datasportsapi:liveOnly';
const DS_FIXTURES_CACHE_KEY = 'external:datasportsapi:fixturesWindow';

const FIXTURES_TTL_MS = 15 * 60_000; // 15 min — schedule changes slowly; cuts API calls ~95%
const RATE_LIMIT_BACKOFF_MS = 120_000; // 2 min cooldown after HTTP 429

let lastGoodListResponse: ExternalMatchesResponse | null = null;
let lastGoodFixturesRaw: RawDataSportsMatch[] = [];
const lastGoodScorecards = new Map<string, ExternalMatchScorecardResponse>();
let rateLimitedUntilMs = 0;

function formatIsoDate(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

function parseRetryAfterMs(headerVal: string | null): number {
  if (!headerVal) return RATE_LIMIT_BACKOFF_MS;
  const seconds = Number(headerVal);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(10 * 60_000, Math.max(30_000, seconds * 1000));
  }
  return RATE_LIMIT_BACKOFF_MS;
}

function sortAndBuildResponse(rawList: RawDataSportsMatch[], cached: boolean): ExternalMatchesResponse {
  const byId = new Map<string, RawDataSportsMatch>();
  for (const raw of rawList) {
    if (!raw?.id) continue;
    const key = String(raw.id);
    if (!byId.has(key)) {
      byId.set(key, raw);
    }
  }

  const order = { live: 0, upcoming: 1, completed: 2 } as const;
  const isIntl = (m: ExternalLiveMatchDTO) =>
    /\b(test|t20i|odi|trophy|international|big bash|bbl|women|india|australia|england|south africa|new zealand|pakistan|sri lanka|west indies|bangladesh)\b/i.test(
      m.name
    ) && !/vijay hazare/i.test(m.name);

  const matches = [...byId.values()].map(normalizeDataSportsMatch).sort((a, b) => {
    const lifecycleDiff = order[a.lifecycle] - order[b.lifecycle];
    if (lifecycleDiff !== 0) return lifecycleDiff;
    const intlDiff = Number(isIntl(b)) - Number(isIntl(a));
    if (intlDiff !== 0) return intlDiff;
    if (a.lifecycle === 'upcoming') {
      return (a.dateTimeGMT ?? '').localeCompare(b.dateTimeGMT ?? '');
    }
    return (b.dateTimeGMT ?? '').localeCompare(a.dateTimeGMT ?? '');
  });

  return {
    configured: true,
    provider: 'datasportsapi.com',
    cached,
    fetchedAt: new Date().toISOString(),
    matches,
  };
}

/**
 * Reset internal rate-limit and stale-cache memory (used by unit tests).
 */
export function resetDataSportsCacheState(): void {
  lastGoodListResponse = null;
  lastGoodFixturesRaw = [];
  lastGoodScorecards.clear();
  rateLimitedUntilMs = 0;
}

export async function fetchDataSportsLiveMatches(): Promise<ExternalMatchesResponse> {
  if (!isDataSportsApiConfigured()) {
    return {
      configured: false,
      provider: 'datasportsapi.com',
      cached: false,
      fetchedAt: new Date().toISOString(),
      matches: [],
      message: 'Add DATASPORTSAPI_KEY to .env to stream live scores via DataSportsAPI.',
    };
  }

  const cached = await matchCache.get<ExternalMatchesResponse>(DS_LIST_CACHE_KEY);
  if (cached) {
    return { ...cached, cached: true };
  }

  // If currently in HTTP 429 cooldown, serve stale good data without hitting upstream again.
  if (Date.now() < rateLimitedUntilMs) {
    if (lastGoodListResponse && lastGoodListResponse.matches.length > 0) {
      return {
        ...lastGoodListResponse,
        cached: true,
        message: 'Showing last synced scores while waiting for DataSportsAPI rate limit reset.',
      };
    }
    const waitSec = Math.ceil((rateLimitedUntilMs - Date.now()) / 1000);
    return {
      configured: true,
      provider: 'datasportsapi.com',
      cached: true,
      fetchedAt: new Date().toISOString(),
      matches: [],
      message: `DataSportsAPI rate limit reached (HTTP 429). Retrying automatically in ${waitSec}s.`,
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  const headers = {
    Authorization: `Bearer ${env.DATASPORTSAPI_KEY!.trim()}`,
    Accept: 'application/json',
  };

  try {
    const base = env.DATASPORTSAPI_BASE_URL.replace(/\/+$/, '');

    // 1. Fetch live scores (1 lightweight call per TTL window — default 60s)
    let liveRaw: RawDataSportsMatch[] = [];
    let liveHitRateLimit = false;
    let liveErrStatus = 0;

    const cachedLive = await matchCache.get<RawDataSportsMatch[]>(DS_LIVE_CACHE_KEY);
    if (cachedLive) {
      liveRaw = cachedLive;
    } else {
      const liveRes = await fetch(`${base}/livescores?sport=cricket`, {
        headers,
        signal: controller.signal,
      });

      if (liveRes.status === 429) {
        liveHitRateLimit = true;
        rateLimitedUntilMs = Date.now() + parseRetryAfterMs(liveRes.headers.get('retry-after'));
      } else if (liveRes.ok) {
        const j = (await liveRes.json()) as { data?: RawDataSportsMatch[] };
        liveRaw = Array.isArray(j.data) ? j.data : [];
        await matchCache.set(DS_LIVE_CACHE_KEY, liveRaw, env.DATASPORTSAPI_CACHE_TTL_MS);
      } else {
        liveErrStatus = liveRes.status;
      }
    }

    // 2. Fetch fixture window (yesterday/today/tomorrow) only once every 15 minutes
    //    sequentially to avoid burst HTTP 429s!
    let fixturesRaw: RawDataSportsMatch[] = lastGoodFixturesRaw;
    const cachedFixtures = await matchCache.get<RawDataSportsMatch[]>(DS_FIXTURES_CACHE_KEY);

    if (cachedFixtures) {
      fixturesRaw = cachedFixtures;
    } else if (!liveHitRateLimit && Date.now() >= rateLimitedUntilMs) {
      const dates = [formatIsoDate(0), formatIsoDate(-1), formatIsoDate(1)];
      const collected: RawDataSportsMatch[] = [];
      let gotAnyFixture = false;

      for (const date of dates) {
        try {
          const r = await fetch(`${base}/fixtures?sport=cricket&date=${date}&limit=50`, {
            headers,
            signal: controller.signal,
          });
          if (r.status === 429) {
            rateLimitedUntilMs = Date.now() + parseRetryAfterMs(r.headers.get('retry-after'));
            break;
          }
          if (r.ok) {
            const j = (await r.json()) as { data?: RawDataSportsMatch[] };
            if (Array.isArray(j.data)) {
              collected.push(...j.data);
              gotAnyFixture = true;
            }
          }
        } catch {
          break;
        }
      }

      if (gotAnyFixture) {
        fixturesRaw = collected;
        lastGoodFixturesRaw = collected;
        await matchCache.set(DS_FIXTURES_CACHE_KEY, collected, FIXTURES_TTL_MS);
      }
    }

    // Prioritize liveRaw entries before fixturesRaw for freshest scores.
    const combined = [...liveRaw, ...fixturesRaw];

    if (combined.length === 0) {
      if (lastGoodListResponse && lastGoodListResponse.matches.length > 0) {
        return {
          ...lastGoodListResponse,
          cached: true,
          message: liveHitRateLimit
            ? 'Showing last synced scores (DataSportsAPI rate limit active).'
            : undefined,
        };
      }
      return {
        configured: true,
        provider: 'datasportsapi.com',
        cached: false,
        fetchedAt: new Date().toISOString(),
        matches: [],
        message: liveHitRateLimit
          ? 'DataSportsAPI rate limit reached (HTTP 429). Please wait 1–2 minutes and click Refresh.'
          : liveErrStatus > 0
            ? `DataSportsAPI responded with HTTP ${liveErrStatus}.`
            : 'No cricket matches returned right now.',
      };
    }

    const payload = sortAndBuildResponse(combined, false);
    lastGoodListResponse = payload;
    await matchCache.set(DS_LIST_CACHE_KEY, payload, env.DATASPORTSAPI_CACHE_TTL_MS);
    return payload;
  } catch (err) {
    if (lastGoodListResponse && lastGoodListResponse.matches.length > 0) {
      return {
        ...lastGoodListResponse,
        cached: true,
        message: 'Showing last synced scores (temporary connection issue).',
      };
    }
    return {
      configured: true,
      provider: 'datasportsapi.com',
      cached: false,
      fetchedAt: new Date().toISOString(),
      matches: [],
      message: redactKey(err instanceof Error ? err.message : 'Unable to reach DataSportsAPI.'),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchDataSportsScorecard(
  rawId: string
): Promise<ExternalMatchScorecardResponse> {
  if (!isDataSportsApiConfigured()) {
    return {
      configured: false,
      cached: false,
      fetchedAt: new Date().toISOString(),
      match: null,
      scorecard: [],
      message: 'DATASPORTSAPI_KEY is not configured.',
    };
  }

  const cacheKey = `external:datasportsapi:scorecard:${rawId}`;
  const cached = await matchCache.get<ExternalMatchScorecardResponse>(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  const headers = {
    Authorization: `Bearer ${env.DATASPORTSAPI_KEY!.trim()}`,
    Accept: 'application/json',
  };

  try {
    const base = env.DATASPORTSAPI_BASE_URL.replace(/\/+$/, '');
    const [fixtureRes, scRes] = await Promise.all([
      fetch(`${base}/fixtures/${encodeURIComponent(rawId)}`, { headers, signal: controller.signal }),
      fetch(`${base}/fixtures/${encodeURIComponent(rawId)}/scorecard`, { headers, signal: controller.signal }),
    ]);

    if (!fixtureRes.ok) {
      return {
        configured: true,
        cached: false,
        fetchedAt: new Date().toISOString(),
        match: null,
        scorecard: [],
        message: `DataSportsAPI responded with HTTP ${fixtureRes.status}.`,
      };
    }

    const fixtureJson = (await fixtureRes.json()) as { data?: RawDataSportsMatch };
    const match = fixtureJson.data ? normalizeDataSportsMatch(fixtureJson.data) : null;

    let scorecard: ExternalScorecardInningsDTO[] = [];
    if (scRes.ok) {
      const scJson = (await scRes.json()) as { data?: { innings?: RawDataSportsScorecardInnings[] } };
      const rawInnings = Array.isArray(scJson.data?.innings) ? scJson.data!.innings : [];

      scorecard = rawInnings.map((inn, idx) => {
        const batting: ExternalBattingRow[] = (inn.batting ?? []).map((b) => {
          const dismissal = buildDismissalText(b);
          return {
            batsmanName: b.batter?.name ?? 'Batter',
            dismissalText: dismissal.text,
            isNotOut: dismissal.isNotOut,
            runs: Number(b.runs ?? 0),
            balls: Number(b.balls ?? 0),
            fours: Number(b.fours ?? 0),
            sixes: Number(b.sixes ?? 0),
            strikeRate: Number(b.strikeRate ?? 0),
          };
        });

        const bowling: ExternalBowlingRow[] = (inn.bowling ?? []).map((bw) => ({
          bowlerName: bw.bowler?.name ?? 'Bowler',
          overs: Number(bw.overs ?? 0),
          maidens: Number(bw.maidens ?? 0),
          runs: Number(bw.runs ?? 0),
          wickets: Number(bw.wickets ?? 0),
          noBalls: Number(bw.noBalls ?? 0),
          wides: Number(bw.wides ?? 0),
          economy: Number(bw.economy ?? 0),
        }));

        const totalRuns = Number(inn.runs ?? batting.reduce((s, r) => s + r.runs, 0));
        const totalWickets = Number(inn.wickets ?? 0);
        const totalOvers = Number(inn.overs ?? 0);
        const balls = oversToBalls(totalOvers);
        const runRate = balls > 0 ? Math.round(((totalRuns * 6) / balls) * 100) / 100 : 0;

        const hasExtras = inn.extras && typeof inn.extras.total === 'number';
        return {
          inning: `${inn.battingTeam?.name ?? `Team ${idx + 1}`} ${formatInningKey(inn.inning ?? `inning${idx + 1}`)}`,
          batting,
          bowling,
          catching: [],
          extras: {
            total: hasExtras ? Number(inn.extras!.total ?? 0) : Math.max(0, totalRuns - batting.reduce((s, r) => s + r.runs, 0)),
            byes: hasExtras ? Number(inn.extras?.byes ?? 0) : undefined,
            legByes: hasExtras ? Number(inn.extras?.legByes ?? 0) : undefined,
            wides: hasExtras ? Number(inn.extras?.wides ?? 0) : undefined,
            noBalls: hasExtras ? Number(inn.extras?.noBalls ?? 0) : undefined,
            penalty: hasExtras ? Number(inn.extras?.penalties ?? 0) : undefined,
            derived: !hasExtras,
          },
          totalRuns,
          totalWickets,
          totalOvers,
          runRate,
        };
      });
    }

    const payload: ExternalMatchScorecardResponse = {
      configured: true,
      cached: false,
      fetchedAt: new Date().toISOString(),
      match,
      scorecard,
    };

    lastGoodScorecards.set(rawId, payload);
    await matchCache.set(cacheKey, payload, env.DATASPORTSAPI_CACHE_TTL_MS);
    return payload;
  } catch (err) {
    const stale = lastGoodScorecards.get(rawId);
    if (stale) {
      return {
        ...stale,
        cached: true,
        message: 'Showing last synced scorecard (temporary rate limit or connection issue).',
      };
    }
    return {
      configured: true,
      cached: false,
      fetchedAt: new Date().toISOString(),
      match: null,
      scorecard: [],
      message: redactKey(err instanceof Error ? err.message : 'Unable to fetch DataSportsAPI scorecard.'),
    };
  } finally {
    clearTimeout(timeout);
  }
}
