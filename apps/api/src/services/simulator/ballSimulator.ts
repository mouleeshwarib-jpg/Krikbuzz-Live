import { randomUUID } from 'node:crypto';
import { ExtraType, MatchStatus, PlayerRole } from '@prisma/client';
import type { BallPayload, WsBallEvent } from '@krikbuzz/shared';
import { prisma } from '../../db/prisma.js';
import { env } from '../../config/env.js';
import {
  applyDelivery,
  formatMatchResult,
  type DeliveryOutcome,
} from '../cricket/scoringEngine.js';

const WICKET_TYPES = ['caught', 'bowled', 'lbw', 'caught behind', 'run out'] as const;

const LOCK_TTL_MS = 12_000;

export interface BallPersistedPayload {
  ballId: string;
  event: WsBallEvent;
  overCompleted: boolean;
  inningsNumber: number;
  overNumber: number;
  inningsCompleted: boolean;
  matchCompleted: boolean;
}

export type BallPersistedListener = (payload: BallPersistedPayload) => void;

interface CachedPlayer {
  id: string;
  name: string;
  role: PlayerRole;
}

interface CachedRosters {
  teamAId: string;
  teamAName: string;
  teamAPlayers: CachedPlayer[];
  teamBId: string;
  teamBName: string;
  teamBPlayers: CachedPlayer[];
}

function mapExtraToShared(extraType: ExtraType): BallPayload['extraType'] {
  if (extraType === ExtraType.no_ball) return 'no-ball';
  if (extraType === ExtraType.leg_bye) return 'leg-bye';
  if (extraType === ExtraType.wide) return 'wide';
  if (extraType === ExtraType.bye) return 'bye';
  return 'none';
}

/**
 * Generates a realistic T20 cricket delivery outcome.
 */
export function generateRealisticDelivery(rng: () => number = Math.random): DeliveryOutcome {
  const r = rng();

  if (r < 0.30) return { runs: 0, extras: 0, extraType: ExtraType.none, wicket: false };
  if (r < 0.60) return { runs: 1, extras: 0, extraType: ExtraType.none, wicket: false };
  if (r < 0.69) return { runs: 2, extras: 0, extraType: ExtraType.none, wicket: false };
  if (r < 0.70) return { runs: 3, extras: 0, extraType: ExtraType.none, wicket: false };
  if (r < 0.82) return { runs: 4, extras: 0, extraType: ExtraType.none, wicket: false };
  if (r < 0.88) return { runs: 6, extras: 0, extraType: ExtraType.none, wicket: false };
  if (r < 0.915) {
    const extraWideRun = rng() < 0.12 ? 2 : 1;
    return { runs: 0, extras: extraWideRun, extraType: ExtraType.wide, wicket: false };
  }
  if (r < 0.93) {
    const batRuns = rng() < 0.4 ? 1 : rng() < 0.7 ? 4 : 0;
    return { runs: batRuns, extras: 1, extraType: ExtraType.no_ball, wicket: false };
  }
  if (r < 0.94) {
    return { runs: 0, extras: rng() < 0.7 ? 1 : 2, extraType: ExtraType.bye, wicket: false };
  }
  if (r < 0.96) {
    return { runs: 0, extras: rng() < 0.75 ? 1 : 2, extraType: ExtraType.leg_bye, wicket: false };
  }

  const wicketType = WICKET_TYPES[Math.floor(rng() * WICKET_TYPES.length)] ?? 'caught';
  return { runs: 0, extras: 0, extraType: ExtraType.none, wicket: true, wicketType };
}

class BallSimulatorManager {
  private readonly instanceId = `sim-${process.pid}-${randomUUID().slice(0, 8)}`;
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly inFlight = new Set<string>();
  private readonly rosterCache = new Map<string, CachedRosters>();
  private readonly listeners = new Set<BallPersistedListener>();

  getInstanceId(): string {
    return this.instanceId;
  }

  onBallPersisted(listener: BallPersistedListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  isLocallyRunning(matchId: string): boolean {
    return this.timers.has(matchId);
  }

  getActiveMatchIds(): string[] {
    return [...this.timers.keys()];
  }

  private async getRosters(matchId: string): Promise<CachedRosters> {
    const cached = this.rosterCache.get(matchId);
    if (cached) return cached;

    const match = await prisma.match.findUnique({
      where: { id: matchId },
      include: {
        teamA: { include: { players: { orderBy: { jerseyNumber: 'asc' } } } },
        teamB: { include: { players: { orderBy: { jerseyNumber: 'asc' } } } },
      },
    });

    if (!match) {
      throw new Error(`Match '${matchId}' not found`);
    }

    const rosters: CachedRosters = {
      teamAId: match.teamA.id,
      teamAName: match.teamA.name,
      teamAPlayers: match.teamA.players.map((p) => ({ id: p.id, name: p.name, role: p.role })),
      teamBId: match.teamB.id,
      teamBName: match.teamB.name,
      teamBPlayers: match.teamB.players.map((p) => ({ id: p.id, name: p.name, role: p.role })),
    };

    this.rosterCache.set(matchId, rosters);
    return rosters;
  }

  private pickBowlers(players: CachedPlayer[]): CachedPlayer[] {
    const bowlers = players.filter(
      (p) => p.role === PlayerRole.bowler || p.role === PlayerRole.all_rounder
    );
    return bowlers.length >= 2 ? bowlers : players;
  }

  /**
   * Attempts to acquire or renew the DB-backed distributed lease lock for a match.
   */
  async acquireLock(matchId: string, intervalMs: number): Promise<boolean> {
    const now = new Date();
    const lockExpiresAt = new Date(now.getTime() + LOCK_TTL_MS);

    await prisma.simulatorState.upsert({
      where: { matchId },
      update: {},
      create: {
        matchId,
        isRunning: false,
        intervalMs,
      },
    });

    const result = await prisma.simulatorState.updateMany({
      where: {
        matchId,
        OR: [
          { lockOwner: null },
          { lockOwner: this.instanceId },
          { lockExpiresAt: { lt: now } },
        ],
      },
      data: {
        lockOwner: this.instanceId,
        lockExpiresAt,
        isRunning: true,
        intervalMs,
      },
    });

    return result.count > 0;
  }

  async releaseLock(matchId: string): Promise<void> {
    await prisma.simulatorState.updateMany({
      where: { matchId, lockOwner: this.instanceId },
      data: {
        lockOwner: null,
        lockExpiresAt: null,
        isRunning: false,
      },
    });
  }

  /**
   * Start simulating deliveries for a match on a fixed interval.
   * Returns whether this instance acquired ownership and started the loop.
   */
  async start(matchId: string, intervalMs = env.SIMULATOR_INTERVAL_MS): Promise<{ started: boolean; alreadyRunning: boolean }> {
    if (this.timers.has(matchId)) {
      return { started: false, alreadyRunning: true };
    }

    const acquired = await this.acquireLock(matchId, intervalMs);
    if (!acquired) {
      return { started: false, alreadyRunning: true };
    }

    // Ensure match is marked live when simulator starts
    await prisma.match.update({
      where: { id: matchId },
      data: { status: MatchStatus.live },
    });

    const timer = setInterval(() => {
      void this.tick(matchId).catch((err) => {
        console.error(`[Simulator:${matchId}] Tick failed:`, err);
      });
    }, intervalMs);

    // Do not prevent graceful process exit if timer is the only handle
    timer.unref?.();
    this.timers.set(matchId, timer);

    console.info(
      `[Simulator:${matchId}] Started (owner=${this.instanceId}, interval=${intervalMs}ms)`
    );

    return { started: true, alreadyRunning: false };
  }

  async stop(matchId: string): Promise<{ stopped: boolean }> {
    const timer = this.timers.get(matchId);
    if (timer) {
      clearInterval(timer);
      this.timers.delete(matchId);
    }

    await this.releaseLock(matchId);
    console.info(`[Simulator:${matchId}] Stopped (owner=${this.instanceId})`);
    return { stopped: Boolean(timer) };
  }

  async stopAll(): Promise<void> {
    const ids = [...this.timers.keys()];
    await Promise.all(ids.map((id) => this.stop(id)));
  }

  /**
   * Simulate and persist a single delivery atomically inside a DB transaction.
   * Broadcasts to registered listeners ONLY after DB commit succeeds.
   */
  async tick(matchId: string, forcedOutcome?: DeliveryOutcome): Promise<BallPersistedPayload | null> {
    if (this.inFlight.has(matchId)) {
      return null;
    }
    this.inFlight.add(matchId);

    try {
      const rosters = await this.getRosters(matchId);
      const outcome = forcedOutcome ?? generateRealisticDelivery();

      const persisted = await prisma.$transaction(
        async (tx) => {
          const now = new Date();
          const match = await tx.match.findUnique({
            where: { id: matchId },
            include: { innings: { orderBy: { inningsNumber: 'asc' } } },
          });

          if (!match) {
            throw new Error(`Match '${matchId}' not found`);
          }

          let activeInnings = match.innings.find((i) => i.inningsNumber === match.currentInnings);

          // If demo match finished its previous cycle, reset scoreboard cleanly while
          // keeping `lastSeq` strictly monotonic forever.
          if (match.status === MatchStatus.completed && matchId === env.SIMULATOR_MATCH_ID) {
            const firstBat = rosters.teamAPlayers;
            const firstBowl = this.pickBowlers(rosters.teamBPlayers);
            await tx.innings.updateMany({
              where: { matchId },
              data: {
                runs: 0,
                wickets: 0,
                legalBalls: 0,
                extrasTotal: 0,
                wides: 0,
                noBalls: 0,
                byes: 0,
                legByes: 0,
                isCompleted: false,
              },
            });
            activeInnings = await tx.innings.update({
              where: { matchId_inningsNumber: { matchId, inningsNumber: 1 } },
              data: {
                battingTeamId: rosters.teamAId,
                bowlingTeamId: rosters.teamBId,
                strikerId: firstBat[0]?.id ?? null,
                nonStrikerId: firstBat[1]?.id ?? null,
                bowlerId: firstBowl[0]?.id ?? null,
              },
            });
            await tx.match.update({
              where: { id: matchId },
              data: {
                status: MatchStatus.live,
                currentInnings: 1,
                target: null,
                resultText: null,
              },
            });
          }

          if (!activeInnings || activeInnings.isCompleted) {
            if (!activeInnings) {
              const batPlayers = rosters.teamAPlayers;
              const bowlPlayers = this.pickBowlers(rosters.teamBPlayers);
              activeInnings = await tx.innings.create({
                data: {
                  matchId,
                  inningsNumber: 1,
                  battingTeamId: rosters.teamAId,
                  bowlingTeamId: rosters.teamBId,
                  strikerId: batPlayers[0]?.id ?? null,
                  nonStrikerId: batPlayers[1]?.id ?? null,
                  bowlerId: bowlPlayers[0]?.id ?? null,
                },
              });
            } else {
              return null;
            }
          }

          const battingIsTeamA = activeInnings.battingTeamId === rosters.teamAId;
          const battingPlayers = battingIsTeamA ? rosters.teamAPlayers : rosters.teamBPlayers;
          const bowlingPlayers = battingIsTeamA ? rosters.teamBPlayers : rosters.teamAPlayers;
          const battingTeamName = battingIsTeamA ? rosters.teamAName : rosters.teamBName;
          const bowlingTeamName = battingIsTeamA ? rosters.teamBName : rosters.teamAName;

          const strikerId = activeInnings.strikerId ?? battingPlayers[0]?.id ?? null;
          const nonStrikerId = activeInnings.nonStrikerId ?? battingPlayers[1]?.id ?? null;
          const bowlerPool = this.pickBowlers(bowlingPlayers);
          const bowlerId = activeInnings.bowlerId ?? bowlerPool[0]?.id ?? null;

          const applied = applyDelivery(
            {
              inningsNumber: activeInnings.inningsNumber,
              runs: activeInnings.runs,
              wickets: activeInnings.wickets,
              legalBalls: activeInnings.legalBalls,
              extrasTotal: activeInnings.extrasTotal,
              wides: activeInnings.wides,
              noBalls: activeInnings.noBalls,
              byes: activeInnings.byes,
              legByes: activeInnings.legByes,
              isCompleted: activeInnings.isCompleted,
              oversPerInnings: match.oversPerInnings,
              target: match.target,
              strikerId,
              nonStrikerId,
              bowlerId,
            },
            outcome
          );

          // Atomically bump monotonic sequence counter on Match
          const updatedMatch = await tx.match.update({
            where: { id: matchId },
            data: { lastSeq: { increment: 1 } },
            select: { lastSeq: true },
          });
          const seq = updatedMatch.lastSeq;

          const dismissedPlayerId = outcome.wicket ? strikerId : null;

          const ballRow = await tx.ball.create({
            data: {
              matchId,
              inningsId: activeInnings.id,
              inningsNumber: activeInnings.inningsNumber,
              seq,
              over: applied.over,
              ball: applied.ball,
              runs: outcome.runs,
              extras: outcome.extras,
              extraType: outcome.extraType,
              totalRuns: applied.totalRuns,
              isLegal: applied.isLegal,
              wicket: outcome.wicket,
              wicketType: outcome.wicket ? (outcome.wicketType ?? 'caught') : null,
              strikerId,
              nonStrikerId,
              bowlerId,
              dismissedPlayerId,
            },
          });

          // Pick replacement batter if wicket fell and innings continues
          let nextStrikerId = applied.nextState.strikerId;
          let nextNonStrikerId = applied.nextState.nonStrikerId;
          if (outcome.wicket && !applied.inningsCompleted) {
            const nextBatterIndex = Math.min(
              battingPlayers.length - 1,
              applied.nextState.wickets + 1
            );
            const incoming = battingPlayers[nextBatterIndex]?.id ?? null;
            if (nextStrikerId === dismissedPlayerId) {
              nextStrikerId = incoming;
            } else if (nextNonStrikerId === dismissedPlayerId) {
              nextNonStrikerId = incoming;
            }
          }

          // Rotate bowler at over end (never bowling back-to-back overs)
          let nextBowlerId = bowlerId;
          if (applied.overCompleted && !applied.inningsCompleted && bowlerPool.length > 1) {
            const currentIdx = bowlerPool.findIndex((p) => p.id === bowlerId);
            const nextIdx = (currentIdx + 1) % bowlerPool.length;
            nextBowlerId = bowlerPool[nextIdx]?.id ?? bowlerId;
          }

          await tx.innings.update({
            where: { id: activeInnings.id },
            data: {
              runs: applied.nextState.runs,
              wickets: applied.nextState.wickets,
              legalBalls: applied.nextState.legalBalls,
              extrasTotal: applied.nextState.extrasTotal,
              wides: applied.nextState.wides,
              noBalls: applied.nextState.noBalls,
              byes: applied.nextState.byes,
              legByes: applied.nextState.legByes,
              strikerId: nextStrikerId,
              nonStrikerId: nextNonStrikerId,
              bowlerId: nextBowlerId,
              isCompleted: applied.inningsCompleted,
            },
          });

          if (applied.inningsCompleted && activeInnings.inningsNumber === 1) {
            // Transition to 2nd innings with batting & bowling teams swapped
            const newBatPlayers = bowlingPlayers;
            const newBowlPool = this.pickBowlers(battingPlayers);
            await tx.innings.upsert({
              where: { matchId_inningsNumber: { matchId, inningsNumber: 2 } },
              update: {
                battingTeamId: activeInnings.bowlingTeamId,
                bowlingTeamId: activeInnings.battingTeamId,
                runs: 0,
                wickets: 0,
                legalBalls: 0,
                extrasTotal: 0,
                wides: 0,
                noBalls: 0,
                byes: 0,
                legByes: 0,
                strikerId: newBatPlayers[0]?.id ?? null,
                nonStrikerId: newBatPlayers[1]?.id ?? null,
                bowlerId: newBowlPool[0]?.id ?? null,
                isCompleted: false,
              },
              create: {
                matchId,
                inningsNumber: 2,
                battingTeamId: activeInnings.bowlingTeamId,
                bowlingTeamId: activeInnings.battingTeamId,
                strikerId: newBatPlayers[0]?.id ?? null,
                nonStrikerId: newBatPlayers[1]?.id ?? null,
                bowlerId: newBowlPool[0]?.id ?? null,
              },
            });
            await tx.match.update({
              where: { id: matchId },
              data: {
                currentInnings: 2,
                target: applied.newTarget,
              },
            });
          } else if (applied.matchCompleted) {
            const resultText = formatMatchResult({
              battingTeamName,
              bowlingTeamName,
              runs: applied.nextState.runs,
              wickets: applied.nextState.wickets,
              target: match.target ?? applied.nextState.runs + 1,
            });
            await tx.match.update({
              where: { id: matchId },
              data: {
                status: MatchStatus.completed,
                resultText,
              },
            });
          }

          await tx.simulatorState.upsert({
            where: { matchId },
            update: {
              lastTickAt: now,
              lockExpiresAt: new Date(now.getTime() + LOCK_TTL_MS),
              totalBallsSimulated: { increment: 1 },
            },
            create: {
              matchId,
              isRunning: this.timers.has(matchId),
              lockOwner: this.instanceId,
              lockExpiresAt: new Date(now.getTime() + LOCK_TTL_MS),
              lastTickAt: now,
              totalBallsSimulated: 1,
            },
          });

          const strikerName = battingPlayers.find((p) => p.id === strikerId)?.name ?? null;
          const bowlerName = bowlingPlayers.find((p) => p.id === bowlerId)?.name ?? null;

          const event: WsBallEvent = {
            type: 'ball',
            seq,
            matchId,
            ball: {
              over: applied.over,
              ball: applied.ball,
              runs: outcome.runs,
              extras: outcome.extras,
              extraType: mapExtraToShared(outcome.extraType),
              wicket: outcome.wicket,
              wicketType: outcome.wicket ? (outcome.wicketType ?? 'caught') : null,
              innings: activeInnings.inningsNumber,
              batsmanName: strikerName,
              bowlerName,
              isLegal: applied.isLegal,
              timestamp: ballRow.createdAt.toISOString(),
            },
          };

          return {
            ballId: ballRow.id,
            event,
            overCompleted: applied.overCompleted,
            inningsNumber: activeInnings.inningsNumber,
            overNumber: applied.over,
            inningsCompleted: applied.inningsCompleted,
            matchCompleted: applied.matchCompleted,
          } satisfies BallPersistedPayload;
        },
        { maxWait: 10_000, timeout: 15_000 }
      );

      if (persisted) {
        // Persist-then-broadcast guarantee: listeners only fire AFTER DB commit.
        for (const listener of this.listeners) {
          try {
            listener(persisted);
          } catch (err) {
            console.error('[Simulator] Listener error:', err);
          }
        }
      }

      return persisted;
    } finally {
      this.inFlight.delete(matchId);
    }
  }
}

export const ballSimulator = new BallSimulatorManager();
