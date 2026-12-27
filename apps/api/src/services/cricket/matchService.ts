import type { BallPayload, ExtraType } from '@krikbuzz/shared';
import { prisma } from '../../db/prisma.js';
import { HttpError } from '../../middleware/errorHandler.js';
import {
  calculateCurrentRunRate,
  calculateRequiredRunRate,
  formatBallLabel,
  formatOvers,
} from './scoringEngine.js';
import { matchCache } from '../cache/matchCache.js';

function mapExtraTypeToShared(extraType: string): ExtraType {
  if (extraType === 'no_ball') return 'no-ball';
  if (extraType === 'leg_bye') return 'leg-bye';
  if (extraType === 'wide' || extraType === 'bye') return extraType;
  return 'none';
}

export interface SerializedBallRecord extends BallPayload {
  id: string;
  seq: number;
  matchId: string;
  innings: number;
  totalRuns: number;
  label: string;
  createdAt: string;
}

export function serializeBall(b: {
  id: string;
  matchId: string;
  inningsNumber: number;
  seq: number;
  over: number;
  ball: number;
  runs: number;
  extras: number;
  extraType: string;
  totalRuns: number;
  isLegal: boolean;
  wicket: boolean;
  wicketType: string | null;
  createdAt: Date;
  striker?: { name: string } | null;
  bowler?: { name: string } | null;
  commentary?: { text: string } | null;
}): SerializedBallRecord {
  return {
    id: b.id,
    seq: b.seq,
    matchId: b.matchId,
    innings: b.inningsNumber,
    over: b.over,
    ball: b.ball,
    runs: b.runs,
    extras: b.extras,
    extraType: mapExtraTypeToShared(b.extraType),
    totalRuns: b.totalRuns,
    isLegal: b.isLegal,
    wicket: b.wicket,
    wicketType: b.wicketType,
    batsmanName: b.striker?.name ?? null,
    bowlerName: b.bowler?.name ?? null,
    commentary: b.commentary?.text ?? null,
    label: formatBallLabel(b),
    createdAt: b.createdAt.toISOString(),
    timestamp: b.createdAt.toISOString(),
  };
}

export async function listMatches() {
  const cached = await matchCache.get<Awaited<ReturnType<typeof fetchMatchesUncached>>>(
    'matches:list'
  );
  if (cached) return cached;

  const data = await fetchMatchesUncached();
  await matchCache.set('matches:list', data, 2_000);
  return data;
}

async function fetchMatchesUncached() {
  const matches = await prisma.match.findMany({
    orderBy: [{ status: 'asc' }, { startTime: 'desc' }],
    include: {
      teamA: true,
      teamB: true,
      simulatorState: {
        select: {
          isRunning: true,
          lastTickAt: true,
          totalBallsSimulated: true,
        },
      },
      innings: {
        orderBy: { inningsNumber: 'asc' },
        include: {
          battingTeam: { select: { id: true, code: true, name: true, shortName: true, flagEmoji: true } },
          bowlingTeam: { select: { id: true, code: true, name: true, shortName: true, flagEmoji: true } },
          striker: { select: { id: true, name: true } },
          nonStriker: { select: { id: true, name: true } },
          bowler: { select: { id: true, name: true } },
        },
      },
    },
  });

  const matchIds = matches.map((m) => m.id);
  const recentBallsEntries = await Promise.all(
    matchIds.map(async (id) => {
      const latest = await prisma.ball.findMany({
        where: { matchId: id },
        orderBy: { seq: 'desc' },
        take: 12,
        include: {
          striker: { select: { name: true } },
          bowler: { select: { name: true } },
          commentary: { select: { text: true } },
        },
      });
      return [id, latest.reverse().map(serializeBall)] as const;
    })
  );
  const recentBallsByMatch = new Map<string, SerializedBallRecord[]>(recentBallsEntries);

  return matches.map((m) => {
    const activeInnings =
      m.innings.find((i) => i.inningsNumber === m.currentInnings) ??
      m.innings[m.innings.length - 1] ??
      null;

    const crr = activeInnings
      ? calculateCurrentRunRate(activeInnings.runs, activeInnings.legalBalls)
      : 0;
    const rrr = activeInnings
      ? calculateRequiredRunRate(
          m.target,
          activeInnings.runs,
          activeInnings.legalBalls,
          m.oversPerInnings
        )
      : null;

    return {
      id: m.id,
      title: m.title,
      format: m.format,
      oversPerInnings: m.oversPerInnings,
      venue: m.venue,
      status: m.status,
      currentInnings: m.currentInnings,
      target: m.target,
      lastSeq: m.lastSeq,
      resultText: m.resultText,
      startTime: m.startTime.toISOString(),
      teamA: {
        id: m.teamA.id,
        code: m.teamA.code,
        name: m.teamA.name,
        shortName: m.teamA.shortName,
        flagEmoji: m.teamA.flagEmoji,
        primaryColor: m.teamA.primaryColor,
      },
      teamB: {
        id: m.teamB.id,
        code: m.teamB.code,
        name: m.teamB.name,
        shortName: m.teamB.shortName,
        flagEmoji: m.teamB.flagEmoji,
        primaryColor: m.teamB.primaryColor,
      },
      simulator: m.simulatorState
        ? {
            isRunning: m.simulatorState.isRunning,
            lastTickAt: m.simulatorState.lastTickAt?.toISOString() ?? null,
            totalBallsSimulated: m.simulatorState.totalBallsSimulated,
          }
        : null,
      scoreboard: activeInnings
        ? {
            inningsNumber: activeInnings.inningsNumber,
            battingTeam: activeInnings.battingTeam,
            bowlingTeam: activeInnings.bowlingTeam,
            runs: activeInnings.runs,
            wickets: activeInnings.wickets,
            legalBalls: activeInnings.legalBalls,
            overs: formatOvers(activeInnings.legalBalls),
            currentRunRate: crr,
            requiredRunRate: rrr,
            extras: {
              total: activeInnings.extrasTotal,
              wides: activeInnings.wides,
              noBalls: activeInnings.noBalls,
              byes: activeInnings.byes,
              legByes: activeInnings.legByes,
            },
            striker: activeInnings.striker,
            nonStriker: activeInnings.nonStriker,
            bowler: activeInnings.bowler,
            isCompleted: activeInnings.isCompleted,
          }
        : null,
      inningsSummary: m.innings.map((inn) => ({
        inningsNumber: inn.inningsNumber,
        battingTeamCode: inn.battingTeam.code,
        battingTeamName: inn.battingTeam.name,
        runs: inn.runs,
        wickets: inn.wickets,
        overs: formatOvers(inn.legalBalls),
        isCompleted: inn.isCompleted,
      })),
      recentBalls: recentBallsByMatch.get(m.id) ?? [],
    };
  });
}

export async function getMatchDetails(matchId: string) {
  const all = await listMatches();
  const match = all.find((m) => m.id === matchId);
  if (!match) {
    throw new HttpError(404, 'MATCH_NOT_FOUND', `Match '${matchId}' was not found`);
  }

  // Compute authoritative batting & bowling stats directly from persisted balls.
  const balls = await prisma.ball.findMany({
    where: { matchId },
    orderBy: { seq: 'asc' },
    include: {
      striker: { select: { id: true, name: true, teamId: true } },
      bowler: { select: { id: true, name: true, teamId: true } },
      commentary: { select: { text: true } },
    },
  });

  const battingStats = new Map<
    string,
    { playerId: string; name: string; runs: number; balls: number; fours: number; sixes: number; isOut: boolean }
  >();
  const bowlingStats = new Map<
    string,
    { playerId: string; name: string; legalBalls: number; runsConceded: number; wickets: number }
  >();

  for (const b of balls) {
    if (b.striker) {
      const s = battingStats.get(b.striker.id) ?? {
        playerId: b.striker.id,
        name: b.striker.name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        isOut: false,
      };
      s.runs += b.runs;
      if (b.extraType !== 'wide') s.balls += 1;
      if (b.runs === 4) s.fours += 1;
      if (b.runs === 6) s.sixes += 1;
      if (b.wicket && b.dismissedPlayerId === b.striker.id) s.isOut = true;
      battingStats.set(b.striker.id, s);
    }

    if (b.bowler) {
      const bw = bowlingStats.get(b.bowler.id) ?? {
        playerId: b.bowler.id,
        name: b.bowler.name,
        legalBalls: 0,
        runsConceded: 0,
        wickets: 0,
      };
      if (b.isLegal) bw.legalBalls += 1;
      if (b.extraType !== 'bye' && b.extraType !== 'leg_bye') {
        bw.runsConceded += b.totalRuns;
      }
      if (b.wicket && b.wicketType !== 'run out') {
        bw.wickets += 1;
      }
      bowlingStats.set(b.bowler.id, bw);
    }
  }

  return {
    ...match,
    battingStats: [...battingStats.values()].map((p) => ({
      ...p,
      strikeRate: p.balls > 0 ? Math.round((p.runs * 10000) / p.balls) / 100 : 0,
    })),
    bowlingStats: [...bowlingStats.values()].map((bw) => ({
      ...bw,
      overs: formatOvers(bw.legalBalls),
      economy:
        bw.legalBalls > 0 ? Math.round(((bw.runsConceded * 6) / bw.legalBalls) * 100) / 100 : 0,
    })),
  };
}

export async function getBallsSince(
  matchId: string,
  since: number,
  limit = 500
): Promise<SerializedBallRecord[]> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });

  if (!match) {
    throw new HttpError(404, 'MATCH_NOT_FOUND', `Match '${matchId}' was not found`);
  }

  const safeSince = Number.isFinite(since) && since >= 0 ? Math.floor(since) : 0;
  const safeLimit = Math.min(1000, Math.max(1, Math.floor(limit)));

  const balls = await prisma.ball.findMany({
    where: {
      matchId,
      seq: { gt: safeSince },
    },
    orderBy: { seq: 'asc' },
    take: safeLimit,
    include: {
      striker: { select: { name: true } },
      bowler: { select: { name: true } },
      commentary: { select: { text: true } },
    },
  });

  return balls.map(serializeBall);
}
