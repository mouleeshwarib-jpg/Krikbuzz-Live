import { PrismaClient, PlayerRole, MatchStatus, UserRole, ExtraType } from '@prisma/client';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const prisma = new PrismaClient();

interface SeedPlayer {
  name: string;
  role: PlayerRole;
  battingStyle: string;
  bowlingStyle?: string;
  jerseyNumber: number;
}

const TEAMS = [
  {
    code: 'IND',
    name: 'India',
    shortName: 'IND',
    flagEmoji: '🇮🇳',
    primaryColor: '#2563eb',
    players: [
      { name: 'Rohit Sharma', role: PlayerRole.batter, battingStyle: 'Right-hand bat', jerseyNumber: 45 },
      { name: 'Yashasvi Jaiswal', role: PlayerRole.batter, battingStyle: 'Left-hand bat', jerseyNumber: 64 },
      { name: 'Virat Kohli', role: PlayerRole.batter, battingStyle: 'Right-hand bat', jerseyNumber: 18 },
      { name: 'Suryakumar Yadav', role: PlayerRole.batter, battingStyle: 'Right-hand bat', jerseyNumber: 63 },
      { name: 'Rishabh Pant', role: PlayerRole.wicket_keeper, battingStyle: 'Left-hand bat', jerseyNumber: 17 },
      { name: 'Hardik Pandya', role: PlayerRole.all_rounder, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 33 },
      { name: 'Ravindra Jadeja', role: PlayerRole.all_rounder, battingStyle: 'Left-hand bat', bowlingStyle: 'Slow left-arm orthodox', jerseyNumber: 8 },
      { name: 'Axar Patel', role: PlayerRole.all_rounder, battingStyle: 'Left-hand bat', bowlingStyle: 'Slow left-arm orthodox', jerseyNumber: 20 },
      { name: 'Kuldeep Yadav', role: PlayerRole.bowler, battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm wrist-spin', jerseyNumber: 23 },
      { name: 'Arshdeep Singh', role: PlayerRole.bowler, battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm medium-fast', jerseyNumber: 2 },
      { name: 'Jasprit Bumrah', role: PlayerRole.bowler, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 93 },
    ] satisfies SeedPlayer[],
  },
  {
    code: 'AUS',
    name: 'Australia',
    shortName: 'AUS',
    flagEmoji: '🇦🇺',
    primaryColor: '#eab308',
    players: [
      { name: 'Travis Head', role: PlayerRole.batter, battingStyle: 'Left-hand bat', jerseyNumber: 62 },
      { name: 'Mitchell Marsh', role: PlayerRole.all_rounder, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 8 },
      { name: 'Steve Smith', role: PlayerRole.batter, battingStyle: 'Right-hand bat', jerseyNumber: 49 },
      { name: 'Glenn Maxwell', role: PlayerRole.all_rounder, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm offbreak', jerseyNumber: 32 },
      { name: 'Josh Inglis', role: PlayerRole.wicket_keeper, battingStyle: 'Right-hand bat', jerseyNumber: 48 },
      { name: 'Marcus Stoinis', role: PlayerRole.all_rounder, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 17 },
      { name: 'Tim David', role: PlayerRole.batter, battingStyle: 'Right-hand bat', jerseyNumber: 85 },
      { name: 'Pat Cummins', role: PlayerRole.bowler, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 30 },
      { name: 'Mitchell Starc', role: PlayerRole.bowler, battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm fast', jerseyNumber: 56 },
      { name: 'Adam Zampa', role: PlayerRole.bowler, battingStyle: 'Right-hand bat', bowlingStyle: 'Legbreak', jerseyNumber: 88 },
      { name: 'Josh Hazlewood', role: PlayerRole.bowler, battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 38 },
    ] satisfies SeedPlayer[],
  },
  {
    code: 'ENG',
    name: 'England',
    shortName: 'ENG',
    flagEmoji: '🏴',
    primaryColor: '#dc2626',
    players: [
      { name: 'Phil Salt', role: PlayerRole.wicket_keeper, battingStyle: 'Right-hand bat', jerseyNumber: 61 },
      { name: 'Jos Buttler', role: PlayerRole.wicket_keeper, battingStyle: 'Right-hand bat', jerseyNumber: 63 },
      { name: 'Harry Brook', role: PlayerRole.batter, battingStyle: 'Right-hand bat', jerseyNumber: 88 },
      { name: 'Liam Livingstone', role: PlayerRole.all_rounder, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm legbreak', jerseyNumber: 23 },
      { name: 'Moeen Ali', role: PlayerRole.all_rounder, battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm offbreak', jerseyNumber: 18 },
      { name: 'Sam Curran', role: PlayerRole.all_rounder, battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm medium-fast', jerseyNumber: 58 },
      { name: 'Jofra Archer', role: PlayerRole.bowler, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 22 },
      { name: 'Adil Rashid', role: PlayerRole.bowler, battingStyle: 'Right-hand bat', bowlingStyle: 'Legbreak', jerseyNumber: 95 },
      { name: 'Mark Wood', role: PlayerRole.bowler, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 33 },
      { name: 'Chris Jordan', role: PlayerRole.bowler, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 34 },
      { name: 'Reece Topley', role: PlayerRole.bowler, battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm fast-medium', jerseyNumber: 38 },
    ] satisfies SeedPlayer[],
  },
  {
    code: 'SA',
    name: 'South Africa',
    shortName: 'SA',
    flagEmoji: '🇿🇦',
    primaryColor: '#16a34a',
    players: [
      { name: 'Quinton de Kock', role: PlayerRole.wicket_keeper, battingStyle: 'Left-hand bat', jerseyNumber: 12 },
      { name: 'Aiden Markram', role: PlayerRole.batter, battingStyle: 'Right-hand bat', jerseyNumber: 4 },
      { name: 'Heinrich Klaasen', role: PlayerRole.wicket_keeper, battingStyle: 'Right-hand bat', jerseyNumber: 45 },
      { name: 'David Miller', role: PlayerRole.batter, battingStyle: 'Left-hand bat', jerseyNumber: 10 },
      { name: 'Tristan Stubbs', role: PlayerRole.batter, battingStyle: 'Right-hand bat', jerseyNumber: 30 },
      { name: 'Marco Jansen', role: PlayerRole.all_rounder, battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm fast', jerseyNumber: 70 },
      { name: 'Keshav Maharaj', role: PlayerRole.bowler, battingStyle: 'Right-hand bat', bowlingStyle: 'Slow left-arm orthodox', jerseyNumber: 16 },
      { name: 'Kagiso Rabada', role: PlayerRole.bowler, battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 25 },
      { name: 'Anrich Nortje', role: PlayerRole.bowler, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 20 },
      { name: 'Tabraiz Shamsi', role: PlayerRole.bowler, battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm wrist-spin', jerseyNumber: 90 },
      { name: 'Lungi Ngidi', role: PlayerRole.bowler, battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 22 },
    ] satisfies SeedPlayer[],
  },
];

async function main() {
  console.info('[Seed] Seeding Krikbuzz Live database...');

  // 1. Seed users (admin from env + demo fans)
  const adminEmail = (process.env.ADMIN_EMAIL ?? 'admin@krikbuzz.live').toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD ?? 'Admin@12345';
  const adminHash = await bcrypt.hash(adminPassword, 10);

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { role: UserRole.admin },
    create: {
      name: 'Krikbuzz Admin',
      email: adminEmail,
      passwordHash: adminHash,
      role: UserRole.admin,
    },
  });

  const demoPasswordHash = await bcrypt.hash('Fan@12345', 10);
  const fanSeeds = [
    { name: 'Arjun Mehta', email: 'arjun@krikbuzz.live' },
    { name: 'Meera Nair', email: 'meera@krikbuzz.live' },
    { name: 'Rohan Verma', email: 'rohan@krikbuzz.live' },
  ];

  const fans = [];
  for (const fan of fanSeeds) {
    const u = await prisma.user.upsert({
      where: { email: fan.email },
      update: {},
      create: {
        name: fan.name,
        email: fan.email,
        passwordHash: demoPasswordHash,
        role: UserRole.fan,
      },
    });
    fans.push(u);
  }

  // 2. Seed teams & players
  const teamMap = new Map<string, { id: string; players: { id: string; name: string; role: PlayerRole }[] }>();

  for (const t of TEAMS) {
    const team = await prisma.team.upsert({
      where: { code: t.code },
      update: {
        name: t.name,
        shortName: t.shortName,
        flagEmoji: t.flagEmoji,
        primaryColor: t.primaryColor,
      },
      create: {
        code: t.code,
        name: t.name,
        shortName: t.shortName,
        flagEmoji: t.flagEmoji,
        primaryColor: t.primaryColor,
      },
    });

    const existingPlayers = await prisma.player.findMany({ where: { teamId: team.id } });
    const existingByName = new Map(existingPlayers.map((p) => [p.name, p]));
    const seededPlayers: { id: string; name: string; role: PlayerRole }[] = [];

    for (const p of t.players) {
      const found = existingByName.get(p.name);
      if (found) {
        seededPlayers.push(found);
      } else {
        const created = await prisma.player.create({
          data: {
            teamId: team.id,
            name: p.name,
            role: p.role,
            battingStyle: p.battingStyle,
            bowlingStyle: p.bowlingStyle ?? null,
            jerseyNumber: p.jerseyNumber,
          },
        });
        seededPlayers.push(created);
      }
    }

    teamMap.set(t.code, { id: team.id, players: seededPlayers });
  }

  const ind = teamMap.get('IND')!;
  const aus = teamMap.get('AUS')!;
  const eng = teamMap.get('ENG')!;
  const sa = teamMap.get('SA')!;

  const indStriker = ind.players[0]!;
  const indNonStriker = ind.players[1]!;
  const ausBowler = aus.players[8]!; // Mitchell Starc

  // 3. Always-live demo match (id = "demo")
  await prisma.match.upsert({
    where: { id: 'demo' },
    update: {
      status: MatchStatus.live,
    },
    create: {
      id: 'demo',
      title: 'India vs Australia — 1st T20I',
      format: 'T20',
      oversPerInnings: 20,
      venue: 'Wankhede Stadium, Mumbai',
      status: MatchStatus.live,
      teamAId: ind.id,
      teamBId: aus.id,
      tossWinnerId: ind.id,
      tossDecision: 'bat',
      currentInnings: 1,
      lastSeq: 0,
      startTime: new Date(),
    },
  });

  await prisma.innings.upsert({
    where: { matchId_inningsNumber: { matchId: 'demo', inningsNumber: 1 } },
    update: {},
    create: {
      matchId: 'demo',
      inningsNumber: 1,
      battingTeamId: ind.id,
      bowlingTeamId: aus.id,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      strikerId: indStriker.id,
      nonStrikerId: indNonStriker.id,
      bowlerId: ausBowler.id,
      isCompleted: false,
    },
  });

  await prisma.simulatorState.upsert({
    where: { matchId: 'demo' },
    update: {},
    create: {
      matchId: 'demo',
      isRunning: false,
      intervalMs: Number(process.env.SIMULATOR_INTERVAL_MS ?? 3000),
      totalBallsSimulated: 0,
    },
  });

  // 4. Upcoming match (ENG vs SA)
  await prisma.match.upsert({
    where: { id: 'eng-sa-t20' },
    update: {},
    create: {
      id: 'eng-sa-t20',
      title: 'England vs South Africa — 2nd T20I',
      format: 'T20',
      oversPerInnings: 20,
      venue: "Lord's Cricket Ground, London",
      status: MatchStatus.scheduled,
      teamAId: eng.id,
      teamBId: sa.id,
      currentInnings: 1,
      lastSeq: 0,
      startTime: new Date(Date.now() + 3 * 60 * 60 * 1000),
    },
  });

  // 5. Completed showcase match (IND vs ENG) with sample final over balls
  await prisma.match.upsert({
    where: { id: 'ind-eng-classic' },
    update: {},
    create: {
      id: 'ind-eng-classic',
      title: 'India vs England — Champions T20 Thriller',
      format: 'T20',
      oversPerInnings: 20,
      venue: 'Narendra Modi Stadium, Ahmedabad',
      status: MatchStatus.completed,
      teamAId: eng.id,
      teamBId: ind.id,
      tossWinnerId: eng.id,
      tossDecision: 'bat',
      currentInnings: 2,
      target: 185,
      lastSeq: 6,
      resultText: 'India won by 6 wickets',
      startTime: new Date(Date.now() - 24 * 60 * 60 * 1000),
    },
  });

  await prisma.innings.upsert({
    where: { matchId_inningsNumber: { matchId: 'ind-eng-classic', inningsNumber: 1 } },
    update: {},
    create: {
      matchId: 'ind-eng-classic',
      inningsNumber: 1,
      battingTeamId: eng.id,
      bowlingTeamId: ind.id,
      runs: 184,
      wickets: 6,
      legalBalls: 120,
      extrasTotal: 9,
      wides: 5,
      noBalls: 1,
      legByes: 3,
      isCompleted: true,
    },
  });

  const classicInn2 = await prisma.innings.upsert({
    where: { matchId_inningsNumber: { matchId: 'ind-eng-classic', inningsNumber: 2 } },
    update: {},
    create: {
      matchId: 'ind-eng-classic',
      inningsNumber: 2,
      battingTeamId: ind.id,
      bowlingTeamId: eng.id,
      runs: 186,
      wickets: 4,
      legalBalls: 117,
      extrasTotal: 7,
      wides: 4,
      byes: 1,
      legByes: 2,
      isCompleted: true,
    },
  });

  const existingClassicBalls = await prisma.ball.count({ where: { matchId: 'ind-eng-classic' } });
  if (existingClassicBalls === 0) {
    const sampleBalls = [
      { seq: 1, over: 19, ball: 4, runs: 1, extras: 0, extraType: ExtraType.none, wicket: false },
      { seq: 2, over: 19, ball: 5, runs: 4, extras: 0, extraType: ExtraType.none, wicket: false },
      { seq: 3, over: 19, ball: 6, runs: 2, extras: 0, extraType: ExtraType.none, wicket: false },
      { seq: 4, over: 20, ball: 1, runs: 1, extras: 0, extraType: ExtraType.none, wicket: false },
      { seq: 5, over: 20, ball: 2, runs: 0, extras: 0, extraType: ExtraType.none, wicket: true, wicketType: 'caught' },
      { seq: 6, over: 20, ball: 3, runs: 6, extras: 0, extraType: ExtraType.none, wicket: false },
    ];
    for (const b of sampleBalls) {
      await prisma.ball.create({
        data: {
          matchId: 'ind-eng-classic',
          inningsId: classicInn2.id,
          inningsNumber: 2,
          seq: b.seq,
          over: b.over,
          ball: b.ball,
          runs: b.runs,
          extras: b.extras,
          extraType: b.extraType,
          totalRuns: b.runs + b.extras,
          isLegal: true,
          wicket: b.wicket,
          wicketType: b.wicketType ?? null,
          strikerId: ind.players[2]!.id,
          nonStrikerId: ind.players[5]!.id,
          bowlerId: eng.players[6]!.id,
        },
      });
    }
  }

  // 6. Seed starter welcome chat message on demo match if empty
  const existingChat = await prisma.chatMessage.count({ where: { matchId: 'demo' } });
  if (existingChat === 0 && fans[0]) {
    await prisma.chatMessage.createMany({
      data: [
        {
          matchId: 'demo',
          userId: adminUser.id,
          text: 'Welcome to Krikbuzz Live! Predict each over before the first ball is bowled.',
        },
        {
          matchId: 'demo',
          userId: fans[0].id,
          text: 'Hyped for IND vs AUS at Wankhede!',
        },
      ],
    });
  }

  console.info('[Seed] Done! Teams: 4, Players: 44, Matches: 3 (demo, eng-sa-t20, ind-eng-classic).');
}

main()
  .catch((err) => {
    console.error('[Seed] Failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
