import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '../config/env.js';
import {
  fetchOfficialLiveMatches,
  normalizeExternalMatch,
} from '../services/cricket/externalLiveFeed.js';
import { matchCache } from '../services/cache/matchCache.js';

describe('CricketData.org Official Live Feed Integration', () => {
  const originalKey = env.CRICKETDATA_API_KEY;

  afterEach(async () => {
    (env as { CRICKETDATA_API_KEY?: string }).CRICKETDATA_API_KEY = originalKey;
    vi.restoreAllMocks();
    await matchCache.clear();
  });

  it('returns configured=false gracefully when CRICKETDATA_API_KEY is unset', async () => {
    (env as { CRICKETDATA_API_KEY?: string }).CRICKETDATA_API_KEY = '';
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const res = await fetchOfficialLiveMatches();
    expect(res.configured).toBe(false);
    expect(res.matches).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('normalizes official match lifecycle and score entries cleanly', () => {
    const live = normalizeExternalMatch({
      id: 'ext_1',
      name: 'India vs England, 2nd ODI',
      matchType: 'odi',
      status: 'India need 45 runs in 32 balls',
      venue: 'Eden Gardens, Kolkata',
      matchStarted: true,
      matchEnded: false,
      teams: ['India', 'England'],
      score: [{ r: 245, w: 4, o: 44.4, inning: 'India Inning 2' }],
    });

    expect(live.lifecycle).toBe('live');
    expect(live.matchType).toBe('ODI');
    expect(live.score[0]).toEqual({ runs: 245, wickets: 4, overs: 44.4, inning: 'India Inning 2' });
  });

  it('fetches, caches results to protect quota, and never leaks the API key', async () => {
    const secret = 'super-secret-cricapi-key';
    (env as { CRICKETDATA_API_KEY?: string }).CRICKETDATA_API_KEY = secret;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: 'success',
          info: { hitsToday: 3, hitsLimit: 100 },
          data: [
            {
              id: 'm1',
              name: 'AUS vs SA, 1st T20I',
              matchType: 't20',
              status: 'Live now',
              venue: 'SCG',
              matchStarted: true,
              matchEnded: false,
              teams: ['Australia', 'South Africa'],
              score: [{ r: 102, w: 2, o: 11.3, inning: 'Australia Inning 1' }],
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const first = await fetchOfficialLiveMatches();
    expect(first.configured).toBe(true);
    expect(first.cached).toBe(false);
    expect(first.matches).toHaveLength(1);
    expect(first.quota).toEqual({ hitsToday: 3, hitsLimit: 100 });
    expect(JSON.stringify(first)).not.toContain(secret);

    const second = await fetchOfficialLiveMatches();
    expect(second.cached).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
