import { CommentarySource } from '@prisma/client';
import type { BallPayload } from '@krikbuzz/shared';
import { prisma } from '../../db/prisma.js';
import { env } from '../../config/env.js';
import { wsGateway } from '../ws/wsGateway.js';
import { generateWithGemini, isGeminiConfigured } from './geminiClient.js';

/**
 * Deterministic, fact-only fallback commentary used whenever Gemini is unconfigured,
 * fails, or times out. Never invents statistics.
 */
export function buildFallbackCommentary(ball: BallPayload, seq = 0): string {
  const batter = ball.batsmanName?.trim() || 'The batter';
  const bowler = ball.bowlerName?.trim() || 'the bowler';
  const extraType = String(ball.extraType ?? 'none').replace('-', '_');

  if (ball.wicket) {
    const how = ball.wicketType?.trim() || 'out';
    const variants = [
      `WICKET! ${bowler} strikes as ${batter} departs (${how}).`,
      `Huge breakthrough! ${bowler} gets ${batter} dismissed (${how}).`,
      `Gone! ${batter} is out (${how}) off ${bowler} and has to walk back.`,
    ];
    return variants[seq % variants.length]!;
  }

  if (extraType === 'wide') {
    return ball.extras > 1
      ? `Wide ball from ${bowler}, and they scramble extra runs (${ball.extras} extras).`
      : `Wide ball down the leg side from ${bowler}; one extra added to the total.`;
  }

  if (extraType === 'no_ball') {
    return ball.runs > 0
      ? `No-ball by ${bowler}! ${batter} cashes in for ${ball.runs} run${ball.runs === 1 ? '' : 's'} plus the extra.`
      : `No-ball overstepped by ${bowler}! Free extra run for the batting side.`;
  }

  if (extraType === 'bye') {
    return `${batter} misses and they sneak ${ball.extras} bye${ball.extras === 1 ? '' : 's'}.`;
  }

  if (extraType === 'leg_bye') {
    return `Off the pads from ${bowler}, ${ball.extras} leg-bye${ball.extras === 1 ? '' : 's'} taken.`;
  }

  if (ball.runs === 6) {
    const variants = [
      `MASSIVE SIX! ${batter} sends ${bowler} sailing deep into the stands.`,
      `Launched! ${batter} clears the ropes cleanly off ${bowler} for six.`,
      `Clean strike! ${batter} dispatches ${bowler} over the boundary for a maximum.`,
    ];
    return variants[seq % variants.length]!;
  }

  if (ball.runs === 4) {
    const variants = [
      `Beautifully timed! ${batter} sends ${bowler} racing to the boundary for four.`,
      `FOUR! Crisp stroke from ${batter} finds the gap off ${bowler}.`,
      `Textbook shot! ${batter} punches ${bowler} past the infield for four.`,
    ];
    return variants[seq % variants.length]!;
  }

  if (ball.runs === 3) {
    return `Great placement by ${batter} off ${bowler}; they push hard and run three.`;
  }

  if (ball.runs === 2) {
    return `Well placed by ${batter} off ${bowler}, comfortable couple taken.`;
  }

  if (ball.runs === 1) {
    const variants = [
      `${batter} nudges ${bowler} into the gap and rotates strike with a single.`,
      `Quick single taken by ${batter} off ${bowler}.`,
      `${batter} works ${bowler} away for one run.`,
    ];
    return variants[seq % variants.length]!;
  }

  const dotVariants = [
    `Dot ball — tight line from ${bowler}, defended solidly by ${batter}.`,
    `No run. ${bowler} beats ${batter} with good control.`,
    `Good delivery from ${bowler}; ${batter} plays it straight to the fielder.`,
  ];
  return dotVariants[seq % dotVariants.length]!;
}

/**
 * Generates one-line commentary using ONLY the supplied delivery facts.
 * Falls back safely to deterministic commentary if Gemini is unavailable.
 */
export async function generateCommentaryText(params: {
  ball: BallPayload;
  seq: number;
}): Promise<{ text: string; source: 'ai' | 'fallback'; model: string | null }> {
  const { ball, seq } = params;

  if (!isGeminiConfigured()) {
    return {
      text: buildFallbackCommentary(ball, seq),
      source: 'fallback',
      model: null,
    };
  }

  const deliveryFacts = JSON.stringify({
    over: ball.over,
    ball: ball.ball,
    innings: ball.innings ?? 1,
    batsman: ball.batsmanName ?? 'Batter',
    bowler: ball.bowlerName ?? 'Bowler',
    runsOffBat: ball.runs,
    extras: ball.extras,
    extraType: ball.extraType ?? 'none',
    wicket: ball.wicket,
    wicketType: ball.wicketType ?? null,
  });

  const aiText = await generateWithGemini({
    systemInstruction:
      'You are a concise, energetic cricket TV commentator. Write EXACTLY ONE short sentence (max 22 words) describing this single ball using ONLY the JSON delivery facts supplied. Never invent match totals, player career stats, weather, or crowd details.',
    userContent: deliveryFacts,
    temperature: 0.6,
    maxOutputTokens: 60,
  });

  if (aiText) {
    // Keep strictly single line
    const cleaned = aiText.replace(/[\r\n]+/g, ' ').replace(/^["']|["']$/g, '').trim();
    if (cleaned.length > 0 && cleaned.length <= 240) {
      return { text: cleaned, source: 'ai', model: env.GEMINI_MODEL };
    }
  }

  return {
    text: buildFallbackCommentary(ball, seq),
    source: 'fallback',
    model: null,
  };
}

/**
 * Asynchronously generates, persists, and broadcasts commentary for a persisted ball.
 * Never blocks the ball delivery loop or WebSocket ball broadcast.
 */
export async function generatePersistAndBroadcastCommentary(params: {
  ballId: string;
  matchId: string;
  seq: number;
  ball: BallPayload;
}): Promise<void> {
  const { ballId, matchId, seq, ball } = params;
  const generated = await generateCommentaryText({ ball, seq });

  await prisma.aICommentary.upsert({
    where: { ballId },
    update: {
      text: generated.text,
      source: generated.source === 'ai' ? CommentarySource.ai : CommentarySource.fallback,
      model: generated.model,
    },
    create: {
      ballId,
      matchId,
      seq,
      text: generated.text,
      source: generated.source === 'ai' ? CommentarySource.ai : CommentarySource.fallback,
      model: generated.model,
    },
  });

  wsGateway.publishEvent(matchId, {
    type: 'commentary',
    seq,
    matchId,
    commentary: generated.text,
    source: generated.source,
  });
}

export async function getRecentCommentary(matchId: string, limit = 30) {
  const safeLimit = Math.min(200, Math.max(1, Math.floor(limit)));
  const rows = await prisma.aICommentary.findMany({
    where: { matchId },
    orderBy: { seq: 'desc' },
    take: safeLimit,
    include: {
      ball: {
        select: {
          over: true,
          ball: true,
          inningsNumber: true,
          runs: true,
          extras: true,
          extraType: true,
          wicket: true,
          wicketType: true,
          striker: { select: { name: true } },
          bowler: { select: { name: true } },
        },
      },
    },
  });

  return rows.map((r) => ({
    seq: r.seq,
    matchId: r.matchId,
    over: r.ball.over,
    ball: r.ball.ball,
    innings: r.ball.inningsNumber,
    runs: r.ball.runs,
    extras: r.ball.extras,
    extraType: r.ball.extraType,
    wicket: r.ball.wicket,
    wicketType: r.ball.wicketType,
    batsmanName: r.ball.striker?.name ?? null,
    bowlerName: r.ball.bowler?.name ?? null,
    commentary: r.text,
    source: r.source,
    createdAt: r.createdAt.toISOString(),
  }));
}
