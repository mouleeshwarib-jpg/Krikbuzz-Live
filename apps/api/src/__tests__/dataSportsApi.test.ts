import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '../config/env.js';
import {
  fetchDataSportsLiveMatches,
  normalizeDataSportsMatch,
} from '../services/cricket/dataSportsApiClient.js';
import { matchCache } from '../services/cache/matchCache.js';

describe('DataSportsAPI v2 Live Cricket Integration', () => {
  const originalKey = env.DATASPORTSAPI_KEY;

  afterEach(async () => {
    (env as { DATASPORTSAPI_KEY?: string }).DATASPORTSAPI_KEY = originalKey;
    vi.restoreAllMocks();
    await matchCache.clear();
  });

  it('normalizes DataSportsAPI live match payloads accurately', () => {
    const match = normalizeDataSportsMatch({
      id: 1489201,
      sport: 'cricket',
      status: { type: 'inprogress', phase: 'live', description: '2nd Innings', label: 'Live' },
      home: { id: 1, name: 'India', shortCode: 'IND' },
      away: { id: 2, name: 'Australia', shortCode: 'AUS' },
      homeScore: {
        current: 245,
        innings: { inning1: { runs: 245, wickets: 4, overs: 42.3, runRate: 5.76 } },
      },
      toss: { winner: 'home', decision: 'bat' },
      league: { name: 'One Day International' },
      venue: { name: 'Wankhede Stadium', city: 'Mumbai' },
    });

    expect(match.id).toBe('ds:1489201');
    expect(match.lifecycle).toBe('live');
    expect(match.source).toBe('datasportsapi');
    expect(match.venue).toBe('Wankhede Stadium, Mumbai');
    expect(match.tossWinner).toBe('India');
    expect(match.tossChoice).toBe('bat');
    expect(match.score[0]).toEqual({
      runs: 245,
      wickets: 4,
      overs: 42.3,
      inning: 'India Inning 1',
    });
  });

  it('sends Bearer authorization header, caches response, and never leaks key', async () => {
    const secret = 'sk_live_test_secret_value';
    (env as { DATASPORTSAPI_KEY?: string }).DATASPORTSAPI_KEY = secret;

    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/livescores')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 99,
                sport: 'cricket',
                status: { phase: 'live', label: 'Live' },
                home: { name: 'England', shortCode: 'ENG' },
                away: { name: 'South Africa', shortCode: 'SA' },
                homeScore: { current: '112/2', overs: 14.1 },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const first = await fetchDataSportsLiveMatches();
    expect(first.configured).toBe(true);
    expect(first.provider).toBe('datasportsapi.com');
    expect(first.matches).toHaveLength(1);
    expect(JSON.stringify(first)).not.toContain(secret);

    const [url, init] = spy.mock.calls[0]!;
    expect(String(url)).toContain('/livescores?sport=cricket');
    expect((init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${secret}`);

    const second = await fetchDataSportsLiveMatches();
    expect(second.cached).toBe(true);
    expect(spy).toHaveBeenCalledTimes(4);
  });
});
