import { describe, expect, it } from 'vitest';
import {
  applyDelivery,
  calculateCurrentRunRate,
  calculateRequiredRunRate,
  formatBallLabel,
  formatMatchResult,
  formatOvers,
  getRunBucket,
  type InningsState,
} from '../services/cricket/scoringEngine.js';
import { generateRealisticDelivery } from '../services/simulator/ballSimulator.js';

function makeState(overrides: Partial<InningsState> = {}): InningsState {
  return {
    inningsNumber: 1,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extrasTotal: 0,
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
    isCompleted: false,
    oversPerInnings: 20,
    target: null,
    strikerId: 'p1',
    nonStrikerId: 'p2',
    bowlerId: 'b1',
    ...overrides,
  };
}

describe('Cricket Scoring Engine (M2)', () => {
  it('formats overs strictly from legal ball counts (no float arithmetic)', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(1)).toBe('0.1');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(110)).toBe('18.2');
    expect(formatOvers(120)).toBe('20.0');
  });

  it('computes CRR and RRR accurately from exact balls', () => {
    expect(calculateCurrentRunRate(0, 0)).toBe(0);
    expect(calculateCurrentRunRate(186, 110)).toBe(10.15);
    expect(calculateRequiredRunRate(null, 100, 60, 20)).toBeNull();
    expect(calculateRequiredRunRate(205, 186, 110, 20)).toBe(11.4);
    expect(calculateRequiredRunRate(205, 205, 110, 20)).toBe(0);
    expect(calculateRequiredRunRate(205, 190, 120, 20)).toBeNull();
  });

  it('handles dot ball, single (strike swap), four, and six', () => {
    const dot = applyDelivery(makeState(), { runs: 0, extras: 0, extraType: 'none', wicket: false });
    expect(dot.isLegal).toBe(true);
    expect(dot.over).toBe(1);
    expect(dot.ball).toBe(1);
    expect(dot.nextState.runs).toBe(0);
    expect(dot.nextState.legalBalls).toBe(1);
    expect(dot.nextState.strikerId).toBe('p1');

    const single = applyDelivery(dot.nextState, { runs: 1, extras: 0, extraType: 'none', wicket: false });
    expect(single.nextState.runs).toBe(1);
    expect(single.nextState.legalBalls).toBe(2);
    expect(single.nextState.strikerId).toBe('p2');
    expect(single.nextState.nonStrikerId).toBe('p1');

    const four = applyDelivery(single.nextState, { runs: 4, extras: 0, extraType: 'none', wicket: false });
    expect(four.nextState.runs).toBe(5);
    expect(four.nextState.strikerId).toBe('p2');

    const six = applyDelivery(four.nextState, { runs: 6, extras: 0, extraType: 'none', wicket: false });
    expect(six.nextState.runs).toBe(11);
    expect(six.nextState.legalBalls).toBe(4);
    expect(six.nextState.strikerId).toBe('p2');
  });

  it('handles wides and no-balls as illegal deliveries (do not increment legalBalls)', () => {
    const wide = applyDelivery(makeState({ legalBalls: 2 }), {
      runs: 0,
      extras: 1,
      extraType: 'wide',
      wicket: false,
    });
    expect(wide.isLegal).toBe(false);
    expect(wide.nextState.legalBalls).toBe(2);
    expect(wide.nextState.runs).toBe(1);
    expect(wide.nextState.wides).toBe(1);
    expect(wide.nextState.extrasTotal).toBe(1);
    expect(wide.over).toBe(1);
    expect(wide.ball).toBe(3);

    const noBallFour = applyDelivery(wide.nextState, {
      runs: 4,
      extras: 1,
      extraType: 'no_ball',
      wicket: false,
    });
    expect(noBallFour.isLegal).toBe(false);
    expect(noBallFour.nextState.legalBalls).toBe(2);
    expect(noBallFour.nextState.runs).toBe(6);
    expect(noBallFour.nextState.noBalls).toBe(1);
    expect(noBallFour.nextState.extrasTotal).toBe(2);
  });

  it('handles byes and leg-byes as legal deliveries and tracks extras separately', () => {
    const bye = applyDelivery(makeState(), {
      runs: 0,
      extras: 1,
      extraType: 'bye',
      wicket: false,
    });
    expect(bye.isLegal).toBe(true);
    expect(bye.nextState.legalBalls).toBe(1);
    expect(bye.nextState.runs).toBe(1);
    expect(bye.nextState.byes).toBe(1);
    expect(bye.nextState.extrasTotal).toBe(1);
    expect(bye.nextState.strikerId).toBe('p2');

    const legBye = applyDelivery(bye.nextState, {
      runs: 0,
      extras: 2,
      extraType: 'leg_bye',
      wicket: false,
    });
    expect(legBye.isLegal).toBe(true);
    expect(legBye.nextState.legalBalls).toBe(2);
    expect(legBye.nextState.runs).toBe(3);
    expect(legBye.nextState.legByes).toBe(2);
    expect(legBye.nextState.extrasTotal).toBe(3);
    expect(legBye.nextState.strikerId).toBe('p2');
  });

  it('completes an over on the 6th legal ball and handles double-swap on odd run', () => {
    // Even run on ball 6 swaps strike once (end of over)
    const evenEnd = applyDelivery(makeState({ legalBalls: 5 }), {
      runs: 0,
      extras: 0,
      extraType: 'none',
      wicket: false,
    });
    expect(evenEnd.overCompleted).toBe(true);
    expect(evenEnd.nextState.legalBalls).toBe(6);
    expect(evenEnd.nextState.strikerId).toBe('p2');

    // Odd run on ball 6 crosses ends AND over ends -> same striker faces next over
    const oddEnd = applyDelivery(makeState({ legalBalls: 5 }), {
      runs: 1,
      extras: 0,
      extraType: 'none',
      wicket: false,
    });
    expect(oddEnd.overCompleted).toBe(true);
    expect(oddEnd.nextState.strikerId).toBe('p1');
  });

  it('handles wicket and all-out innings transition to target in innings 1', () => {
    const ninth = applyDelivery(makeState({ runs: 142, wickets: 8 }), {
      runs: 0,
      extras: 0,
      extraType: 'none',
      wicket: true,
      wicketType: 'bowled',
    });
    expect(ninth.nextState.wickets).toBe(9);
    expect(ninth.inningsCompleted).toBe(false);

    const tenth = applyDelivery(ninth.nextState, {
      runs: 0,
      extras: 0,
      extraType: 'none',
      wicket: true,
      wicketType: 'caught',
    });
    expect(tenth.nextState.wickets).toBe(10);
    expect(tenth.inningsCompleted).toBe(true);
    expect(tenth.matchCompleted).toBe(false);
    expect(tenth.resultReason).toBe('all_out');
    expect(tenth.newTarget).toBe(143);
  });

  it('handles 1st innings overs completion and 2nd innings target chase / win', () => {
    const inn1End = applyDelivery(makeState({ runs: 179, legalBalls: 119 }), {
      runs: 4,
      extras: 0,
      extraType: 'none',
      wicket: false,
    });
    expect(inn1End.inningsCompleted).toBe(true);
    expect(inn1End.matchCompleted).toBe(false);
    expect(inn1End.resultReason).toBe('overs_completed');
    expect(inn1End.newTarget).toBe(184);

    const chase = applyDelivery(
      makeState({
        inningsNumber: 2,
        runs: 180,
        wickets: 4,
        legalBalls: 115,
        target: 184,
      }),
      { runs: 6, extras: 0, extraType: 'none', wicket: false }
    );
    expect(chase.inningsCompleted).toBe(true);
    expect(chase.matchCompleted).toBe(true);
    expect(chase.resultReason).toBe('target_chased');

    expect(
      formatMatchResult({
        battingTeamName: 'India',
        bowlingTeamName: 'Australia',
        runs: 186,
        wickets: 4,
        target: 184,
      })
    ).toBe('India won by 6 wickets');

    expect(
      formatMatchResult({
        battingTeamName: 'India',
        bowlingTeamName: 'Australia',
        runs: 183,
        wickets: 8,
        target: 184,
      })
    ).toBe('Match tied');

    expect(
      formatMatchResult({
        battingTeamName: 'India',
        bowlingTeamName: 'Australia',
        runs: 170,
        wickets: 10,
        target: 184,
      })
    ).toBe('Australia won by 13 runs');
  });

  it('formats ball timeline labels and prediction buckets', () => {
    expect(formatBallLabel({ runs: 0, extras: 0, extraType: 'none', wicket: false })).toBe('0');
    expect(formatBallLabel({ runs: 4, extras: 0, extraType: 'none', wicket: false })).toBe('4');
    expect(formatBallLabel({ runs: 0, extras: 0, extraType: 'none', wicket: true })).toBe('W');
    expect(formatBallLabel({ runs: 0, extras: 1, extraType: 'wide', wicket: false })).toBe('WD');
    expect(formatBallLabel({ runs: 4, extras: 1, extraType: 'no_ball', wicket: false })).toBe('5NB');
    expect(formatBallLabel({ runs: 0, extras: 1, extraType: 'leg_bye', wicket: false })).toBe('1LB');

    expect(getRunBucket(0)).toBe('0-5');
    expect(getRunBucket(5)).toBe('0-5');
    expect(getRunBucket(6)).toBe('6-10');
    expect(getRunBucket(10)).toBe('6-10');
    expect(getRunBucket(11)).toBe('11+');
  });

  it('generateRealisticDelivery yields valid outcomes across full probability range', () => {
    const samples = [0.05, 0.45, 0.65, 0.695, 0.75, 0.85, 0.9, 0.92, 0.935, 0.95, 0.99];
    for (const val of samples) {
      let calls = 0;
      const out = generateRealisticDelivery(() => (calls++ === 0 ? val : 0.2));
      expect(out.runs).toBeGreaterThanOrEqual(0);
      expect(out.extras).toBeGreaterThanOrEqual(0);
      expect(['none', 'wide', 'no_ball', 'bye', 'leg_bye']).toContain(out.extraType);
    }
  });
});
