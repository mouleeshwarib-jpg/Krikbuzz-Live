import type { ExtraType as PrismaExtraType } from '@prisma/client';

export type DeliveryExtraType = PrismaExtraType;

export interface DeliveryOutcome {
  /** Runs scored off the bat (0 for wides/byes/leg-byes) */
  runs: number;
  /** Extra runs (wides, no-balls, byes, leg-byes) */
  extras: number;
  extraType: DeliveryExtraType;
  wicket: boolean;
  wicketType?: string | null;
}

export interface InningsState {
  inningsNumber: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  extrasTotal: number;
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
  isCompleted: boolean;
  oversPerInnings: number;
  target: number | null;
  strikerId: string | null;
  nonStrikerId: string | null;
  bowlerId: string | null;
}

export interface AppliedDeliveryResult {
  nextState: InningsState;
  isLegal: boolean;
  /** 1-based over number */
  over: number;
  /** 1-based ball slot within the over (1..6) */
  ball: number;
  totalRuns: number;
  overCompleted: boolean;
  inningsCompleted: boolean;
  matchCompleted: boolean;
  strikeSwapped: boolean;
  newTarget: number | null;
  resultReason: 'all_out' | 'overs_completed' | 'target_chased' | null;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Format completed legal balls as cricket overs string (e.g. 110 -> "18.2").
 * NEVER uses floating point arithmetic.
 */
export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInOver = safeBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
}

/**
 * Compute current run rate = total runs / exact completed legal overs.
 */
export function calculateCurrentRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return round2((runs * 6) / legalBalls);
}

/**
 * Compute required run rate for chasing innings.
 * Returns null if there is no target or no balls remain while target isn't reached.
 */
export function calculateRequiredRunRate(
  target: number | null,
  currentRuns: number,
  legalBalls: number,
  oversPerInnings: number
): number | null {
  if (target === null) return null;
  const runsNeeded = target - currentRuns;
  if (runsNeeded <= 0) return 0;
  const ballsRemaining = oversPerInnings * 6 - legalBalls;
  if (ballsRemaining <= 0) return null;
  return round2((runsNeeded * 6) / ballsRemaining);
}

/**
 * Determine whether a delivery counts as a legal ball in the over.
 * Wides and no-balls never increment legal ball count.
 * Byes and leg-byes always increment legal ball count.
 */
export function isLegalDelivery(extraType: DeliveryExtraType): boolean {
  return extraType !== 'wide' && extraType !== 'no_ball';
}

/**
 * Compute 1-based (over, ball) coordinates for a delivery given the number of
 * legal balls already bowled in the innings BEFORE this delivery.
 */
export function getDeliveryCoordinates(legalBallsBefore: number): {
  over: number;
  ball: number;
} {
  const safeBefore = Math.max(0, Math.floor(legalBallsBefore));
  return {
    over: Math.floor(safeBefore / 6) + 1,
    ball: (safeBefore % 6) + 1,
  };
}

/**
 * Compute prediction bucket for total runs scored in an over.
 */
export function getRunBucket(totalRunsInOver: number): '0-5' | '6-10' | '11+' {
  if (totalRunsInOver <= 5) return '0-5';
  if (totalRunsInOver <= 10) return '6-10';
  return '11+';
}

/**
 * Validate a delivery outcome against basic cricket rules.
 */
export function normalizeDelivery(outcome: DeliveryOutcome): DeliveryOutcome {
  const runs = Math.max(0, Math.floor(outcome.runs));
  const extras = Math.max(0, Math.floor(outcome.extras));
  const extraType = outcome.extraType;

  if (extraType === 'wide') {
    return {
      runs: 0,
      extras: Math.max(1, extras),
      extraType,
      wicket: Boolean(outcome.wicket),
      wicketType: outcome.wicket ? (outcome.wicketType ?? 'stumped') : null,
    };
  }

  if (extraType === 'no_ball') {
    return {
      runs,
      extras: Math.max(1, extras),
      extraType,
      wicket: Boolean(outcome.wicket),
      wicketType: outcome.wicket ? (outcome.wicketType ?? 'run out') : null,
    };
  }

  if (extraType === 'bye' || extraType === 'leg_bye') {
    return {
      runs: 0,
      extras: Math.max(1, extras),
      extraType,
      wicket: Boolean(outcome.wicket),
      wicketType: outcome.wicket ? (outcome.wicketType ?? 'run out') : null,
    };
  }

  return {
    runs,
    extras: 0,
    extraType: 'none',
    wicket: Boolean(outcome.wicket),
    wicketType: outcome.wicket ? (outcome.wicketType ?? 'caught') : null,
  };
}

/**
 * Pure state-transition function: applies a single cricket delivery to an innings state.
 */
export function applyDelivery(
  state: InningsState,
  rawOutcome: DeliveryOutcome
): AppliedDeliveryResult {
  if (state.isCompleted) {
    throw new Error('Cannot apply delivery to a completed innings');
  }

  const outcome = normalizeDelivery(rawOutcome);
  const legal = isLegalDelivery(outcome.extraType);
  const { over, ball } = getDeliveryCoordinates(state.legalBalls);
  const totalRuns = outcome.runs + outcome.extras;

  const nextLegalBalls = legal ? state.legalBalls + 1 : state.legalBalls;
  const nextRuns = state.runs + totalRuns;
  const nextWickets = outcome.wicket ? Math.min(10, state.wickets + 1) : state.wickets;

  let nextWides = state.wides;
  let nextNoBalls = state.noBalls;
  let nextByes = state.byes;
  let nextLegByes = state.legByes;

  if (outcome.extraType === 'wide') nextWides += outcome.extras;
  else if (outcome.extraType === 'no_ball') nextNoBalls += outcome.extras;
  else if (outcome.extraType === 'bye') nextByes += outcome.extras;
  else if (outcome.extraType === 'leg_bye') nextLegByes += outcome.extras;

  const nextExtrasTotal = state.extrasTotal + outcome.extras;

  // Over completes strictly on the 6th legal delivery.
  const overCompleted = legal && nextLegalBalls > 0 && nextLegalBalls % 6 === 0;

  // Determine how many completed runs cause batters to cross ends:
  // - Off the bat runs (including on a no-ball)
  // - Bye / leg-bye runs
  // - Additional runs on a wide beyond the 1 penalty run
  let crossingRuns = outcome.runs;
  if (outcome.extraType === 'bye' || outcome.extraType === 'leg_bye') {
    crossingRuns = outcome.extras;
  } else if (outcome.extraType === 'wide') {
    crossingRuns = Math.max(0, outcome.extras - 1);
  }

  let strikeSwapped = crossingRuns % 2 === 1;
  if (overCompleted) {
    strikeSwapped = !strikeSwapped;
  }

  let nextStrikerId = state.strikerId;
  let nextNonStrikerId = state.nonStrikerId;
  if (strikeSwapped) {
    nextStrikerId = state.nonStrikerId;
    nextNonStrikerId = state.strikerId;
  }

  const maxLegalBalls = state.oversPerInnings * 6;
  const targetChased =
    state.inningsNumber === 2 && state.target !== null && nextRuns >= state.target;
  const allOut = nextWickets >= 10;
  const oversCompleted = nextLegalBalls >= maxLegalBalls;

  let inningsCompleted = false;
  let matchCompleted = false;
  let resultReason: AppliedDeliveryResult['resultReason'] = null;
  let newTarget: number | null = state.target;

  if (targetChased) {
    inningsCompleted = true;
    matchCompleted = true;
    resultReason = 'target_chased';
  } else if (allOut) {
    inningsCompleted = true;
    resultReason = 'all_out';
    if (state.inningsNumber === 1) {
      newTarget = nextRuns + 1;
    } else {
      matchCompleted = true;
    }
  } else if (oversCompleted) {
    inningsCompleted = true;
    resultReason = 'overs_completed';
    if (state.inningsNumber === 1) {
      newTarget = nextRuns + 1;
    } else {
      matchCompleted = true;
    }
  }

  const nextState: InningsState = {
    ...state,
    runs: nextRuns,
    wickets: nextWickets,
    legalBalls: nextLegalBalls,
    extrasTotal: nextExtrasTotal,
    wides: nextWides,
    noBalls: nextNoBalls,
    byes: nextByes,
    legByes: nextLegByes,
    isCompleted: inningsCompleted,
    target: newTarget,
    strikerId: nextStrikerId,
    nonStrikerId: nextNonStrikerId,
  };

  return {
    nextState,
    isLegal: legal,
    over,
    ball,
    totalRuns,
    overCompleted,
    inningsCompleted,
    matchCompleted,
    strikeSwapped,
    newTarget,
    resultReason,
  };
}

/**
 * Format official cricket match result string once the 2nd innings concludes.
 */
export function formatMatchResult(params: {
  battingTeamName: string;
  bowlingTeamName: string;
  runs: number;
  wickets: number;
  target: number;
}): string {
  const { battingTeamName, bowlingTeamName, runs, wickets, target } = params;
  if (runs >= target) {
    const wicketsLeft = Math.max(0, 10 - wickets);
    return `${battingTeamName} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
  }
  const firstInningsScore = target - 1;
  if (runs === firstInningsScore) {
    return 'Match tied';
  }
  const margin = firstInningsScore - runs;
  return `${bowlingTeamName} won by ${margin} run${margin === 1 ? '' : 's'}`;
}

/**
 * Format a compact display label for a delivery chip in the scoreboard timeline.
 */
export function formatBallLabel(ball: {
  runs: number;
  extras: number;
  extraType: DeliveryExtraType | string;
  wicket: boolean;
}): string {
  if (ball.wicket) return 'W';
  const normalizedType = String(ball.extraType).replace('-', '_');
  if (normalizedType === 'wide') {
    return ball.extras > 1 ? `${ball.extras}WD` : 'WD';
  }
  if (normalizedType === 'no_ball') {
    return ball.runs > 0 ? `${ball.runs + ball.extras}NB` : 'NB';
  }
  if (normalizedType === 'bye') return `${ball.extras}B`;
  if (normalizedType === 'leg_bye') return `${ball.extras}LB`;
  return String(ball.runs);
}
