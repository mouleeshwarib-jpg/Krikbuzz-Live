import http from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { WsBallEvent } from '@krikbuzz/shared';
import { MatchWebSocketGateway } from '../services/ws/wsGateway.js';
import type { SerializedBallRecord } from '../services/cricket/matchService.js';

function makeBallRecord(seq: number, matchId = 'demo'): SerializedBallRecord {
  return {
    id: `b_${seq}`,
    seq,
    matchId,
    innings: 1,
    over: Math.floor((seq - 1) / 6) + 1,
    ball: ((seq - 1) % 6) + 1,
    runs: seq % 4 === 0 ? 4 : 1,
    extras: 0,
    extraType: 'none',
    totalRuns: seq % 4 === 0 ? 4 : 1,
    isLegal: true,
    wicket: false,
    wicketType: null,
    batsmanName: 'Rohit Sharma',
    bowlerName: 'Mitchell Starc',
    commentary: null,
    label: seq % 4 === 0 ? '4' : '1',
    createdAt: new Date(1700000000000 + seq * 3000).toISOString(),
    timestamp: new Date(1700000000000 + seq * 3000).toISOString(),
  };
}

function makeWsBall(seq: number, matchId = 'demo'): WsBallEvent {
  return {
    type: 'ball',
    seq,
    matchId,
    ball: {
      over: Math.floor((seq - 1) / 6) + 1,
      ball: ((seq - 1) % 6) + 1,
      runs: seq % 4 === 0 ? 4 : 1,
      extras: 0,
      wicket: false,
    },
  };
}

function collectMessages(ws: WebSocket, count: number, timeoutMs = 3000): Promise<WsBallEvent[]> {
  return new Promise((resolve, reject) => {
    const out: WsBallEvent[] = [];
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for ${count} messages (got ${out.length})`));
    }, timeoutMs);

    const onMessage = (raw: WebSocket.RawData) => {
      out.push(JSON.parse(String(raw)) as WsBallEvent);
      if (out.length === count) {
        clearTimeout(timer);
        ws.off('message', onMessage);
        resolve(out);
      }
    };
    ws.on('message', onMessage);
  });
}

function waitOpen(ws: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', (err) => reject(err));
  });
}

describe('WebSocket Real-Time Gateway & Sequence Replay (M3)', () => {
  let server: http.Server;
  let gateway: MatchWebSocketGateway;
  let port: number;
  let storedBalls: SerializedBallRecord[];

  beforeEach(async () => {
    storedBalls = [];
    server = http.createServer();
    gateway = new MatchWebSocketGateway();
    gateway.setBallsFetcher(async (matchId, since, limit) =>
      storedBalls
        .filter((b) => b.matchId === matchId && b.seq > since)
        .sort((a, b) => a.seq - b.seq)
        .slice(0, limit)
    );
    gateway.attach(server);

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });
  });

  afterEach(async () => {
    await gateway.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('broadcasts exact ball contract to multiple simultaneous clients', async () => {
    const c1 = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`);
    const c2 = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`);
    await Promise.all([waitOpen(c1), waitOpen(c2)]);
    await new Promise((r) => setTimeout(r, 40));

    const p1 = collectMessages(c1, 2);
    const p2 = collectMessages(c2, 2);

    gateway.publishEvent('demo', makeWsBall(1));
    gateway.publishEvent('demo', makeWsBall(2));
    // Duplicate seq=1 should be safely suppressed
    gateway.publishEvent('demo', makeWsBall(1));

    const [m1, m2] = await Promise.all([p1, p2]);
    expect(m1.map((e) => e.seq)).toEqual([1, 2]);
    expect(m2.map((e) => e.seq)).toEqual([1, 2]);
    expect(m1[0]).toMatchObject({
      type: 'ball',
      seq: 1,
      matchId: 'demo',
      ball: { over: 1, ball: 1, runs: 1, extras: 0, wicket: false },
    });

    expect(gateway.getStats().totalConnections).toBe(2);
    c1.close();
    c2.close();
  });

  it('replays missed balls in ascending order and buffers live events without overtaking or duplicating', async () => {
    storedBalls = [1, 2, 3, 4, 5].map((s) => makeBallRecord(s));

    // Introduce an async DB delay during replay so live events arrive mid-replay.
    let releaseReplay!: () => void;
    const replayGate = new Promise<void>((resolve) => {
      releaseReplay = resolve;
    });

    gateway.setBallsFetcher(async (matchId, since, limit) => {
      await replayGate;
      return storedBalls
        .filter((b) => b.matchId === matchId && b.seq > since)
        .sort((a, b) => a.seq - b.seq)
        .slice(0, limit);
    });

    const client = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=2`);
    const receivedPromise = collectMessages(client, 5);
    await waitOpen(client);

    // Wait briefly so the server registers the client in `replaying` mode.
    await new Promise((r) => setTimeout(r, 40));

    // Fire live events WHILE replay is still in-flight (including duplicate seq=5 and out-of-order 7 before 6)
    gateway.publishEvent('demo', makeWsBall(7));
    gateway.publishEvent('demo', makeWsBall(5));
    gateway.publishEvent('demo', makeWsBall(6));

    // Now let DB replay return [3, 4, 5].
    releaseReplay();

    const received = await receivedPromise;
    expect(received.map((e) => e.seq)).toEqual([3, 4, 5, 6, 7]);
    client.close();
  });

  it('rejects connections missing matchId with close code 1008', async () => {
    const client = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const code = await new Promise<number>((resolve) => {
      client.once('close', (c) => resolve(c));
    });
    expect(code).toBe(1008);
  });
});
