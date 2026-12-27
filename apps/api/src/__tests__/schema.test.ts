import { describe, expect, it } from 'vitest';
import {
  ChatModerationStatus,
  CommentarySource,
  ExtraType,
  MatchStatus,
  PlayerRole,
  PredictionBucket,
  Prisma,
  UserRole,
} from '@prisma/client';

describe('Prisma Schema & Generated Client', () => {
  it('exposes all required domain enums', () => {
    expect(Object.values(UserRole)).toEqual(['fan', 'admin']);
    expect(Object.values(PlayerRole)).toEqual([
      'batter',
      'bowler',
      'all_rounder',
      'wicket_keeper',
    ]);
    expect(Object.values(MatchStatus)).toEqual(['scheduled', 'live', 'completed']);
    expect(Object.values(ExtraType)).toEqual([
      'none',
      'wide',
      'no_ball',
      'bye',
      'leg_bye',
    ]);
    expect(Object.keys(PredictionBucket)).toEqual([
      'BUCKET_0_5',
      'BUCKET_6_10',
      'BUCKET_11_PLUS',
    ]);
    expect(Object.values(ChatModerationStatus)).toEqual(['approved', 'blocked']);
    expect(Object.values(CommentarySource)).toEqual(['ai', 'fallback']);
  });

  it('includes all required database models in Prisma.ModelName', () => {
    const models = Object.values(Prisma.ModelName);
    const requiredModels = [
      'User',
      'Team',
      'Player',
      'Match',
      'Innings',
      'Ball',
      'Prediction',
      'LeaderboardEntry',
      'ChatMessage',
      'AICommentary',
      'AdminAction',
      'SimulatorState',
    ];

    for (const model of requiredModels) {
      expect(models).toContain(model);
    }
  });
});
