import type http from 'node:http';
import { URL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import type { WsBallEvent, WsEvent } from '@krikbuzz/shared';
import { getBallsSince, type SerializedBallRecord } from '../cricket/matchService.js';

const HEARTBEAT_INTERVAL_MS = 30_000;
const MAX_BUFFERED_BYTES = 1_048_576; // 1 MB backpressure limit
const REPLAY_PAGE_SIZE = 500;

type ClientMode = 'replaying' | 'live';

interface ManagedClient {
  ws: WebSocket;
  matchId: string;
  mode: ClientMode;
  lastSentSeq: number;
  isAlive: boolean;
  ballBuffer: WsBallEvent[];
  otherBuffer: WsEvent[];
}

export type ExternalEventPublisher = (matchId: string, event: WsEvent) => Promise<void> | void;
export type BallsFetcher = (
  matchId: string,
  since: number,
  limit: number
) => Promise<SerializedBallRecord[]>;

function toWsBallEvent(ball: SerializedBallRecord): WsBallEvent {
  return {
    type: 'ball',
    seq: ball.seq,
    matchId: ball.matchId,
    ball: {
      over: ball.over,
      ball: ball.ball,
      runs: ball.runs,
      extras: ball.extras,
      extraType: ball.extraType,
      wicket: ball.wicket,
      wicketType: ball.wicketType ?? null,
      innings: ball.innings,
      batsmanName: ball.batsmanName ?? null,
      bowlerName: ball.bowlerName ?? null,
      isLegal: ball.isLegal,
      commentary: ball.commentary ?? null,
      timestamp: ball.createdAt,
    },
  };
}

export class MatchWebSocketGateway {
  private wss: WebSocketServer | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private readonly rooms = new Map<string, Set<ManagedClient>>();
  private externalPublisher: ExternalEventPublisher | null = null;
  private ballsFetcher: BallsFetcher = getBallsSince;

  setExternalPublisher(publisher: ExternalEventPublisher | null): void {
    this.externalPublisher = publisher;
  }

  setBallsFetcher(fetcher: BallsFetcher): void {
    this.ballsFetcher = fetcher;
  }

  attach(server: http.Server): void {
    if (this.wss) return;

    this.wss = new WebSocketServer({
      server,
      path: '/ws',
    });

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req);
    });

    this.heartbeatTimer = setInterval(() => {
      this.runHeartbeat();
    }, HEARTBEAT_INTERVAL_MS);
    this.heartbeatTimer.unref?.();

    console.info('[WS] WebSocket gateway attached on /ws?matchId=<id>&since=<seq>');
  }

  async close(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    for (const room of this.rooms.values()) {
      for (const client of room) {
        try {
          client.ws.close(1001, 'Server shutting down');
        } catch {
          client.ws.terminate();
        }
      }
    }
    this.rooms.clear();

    if (this.wss) {
      const serverToClose = this.wss;
      this.wss = null;
      await new Promise<void>((resolve) => {
        serverToClose.close(() => resolve());
      });
    }
  }

  getStats(): {
    totalConnections: number;
    connectionsByMatch: Record<string, number>;
  } {
    let total = 0;
    const byMatch: Record<string, number> = {};
    for (const [matchId, clients] of this.rooms.entries()) {
      byMatch[matchId] = clients.size;
      total += clients.size;
    }
    return { totalConnections: total, connectionsByMatch: byMatch };
  }

  /**
   * Publish an event originating on this server instance.
   * When a Redis Pub/Sub publisher is registered (Phase 11), delegates to it so
   * every instance broadcasts the event exactly once via `dispatchLocalEvent`.
   */
  publishEvent(matchId: string, event: WsEvent): void {
    if (this.externalPublisher) {
      void Promise.resolve(this.externalPublisher(matchId, event)).catch((err) => {
        console.error('[WS] External publisher failed, falling back to local dispatch:', err);
        this.dispatchLocalEvent(matchId, event);
      });
      return;
    }
    this.dispatchLocalEvent(matchId, event);
  }

  /**
   * Deliver an event to all locally connected clients subscribed to `matchId`.
   * Serializes JSON once per match room (never queries DB per fan).
   */
  dispatchLocalEvent(matchId: string, event: WsEvent): void {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;

    const payload = JSON.stringify(event);

    for (const client of room) {
      if (client.ws.readyState !== WebSocket.OPEN) {
        this.removeClient(client);
        continue;
      }

      if (client.mode === 'replaying') {
        // Buffer live events while replay runs so live never overtakes replayed balls.
        if (event.type === 'ball') {
          client.ballBuffer.push(event);
        } else {
          client.otherBuffer.push(event);
        }
        continue;
      }

      if (event.type === 'ball') {
        if (event.seq <= client.lastSentSeq) {
          continue; // Safely suppress duplicates or out-of-order deliveries
        }
        if (this.sendSerialized(client, payload)) {
          client.lastSentSeq = event.seq;
        }
      } else {
        this.sendSerialized(client, payload);
      }
    }
  }

  private async handleConnection(ws: WebSocket, req: http.IncomingMessage): Promise<void> {
    const parsedUrl = new URL(req.url ?? '/ws', 'http://localhost');
    const matchId = parsedUrl.searchParams.get('matchId')?.trim() ?? '';
    if (!matchId) {
      ws.close(1008, 'Missing required query parameter: matchId');
      return;
    }

    const rawSince = parsedUrl.searchParams.get('since');
    let since = 0;
    if (rawSince !== null && rawSince !== '') {
      const parsedSince = Number(rawSince);
      if (!Number.isFinite(parsedSince) || parsedSince < 0) {
        ws.close(1008, 'Query parameter "since" must be a non-negative integer');
        return;
      }
      since = Math.floor(parsedSince);
    }

    const client: ManagedClient = {
      ws,
      matchId,
      mode: 'replaying',
      lastSentSeq: since,
      isAlive: true,
      ballBuffer: [],
      otherBuffer: [],
    };

    this.addClient(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('close', () => {
      this.removeClient(client);
    });

    ws.on('error', () => {
      this.removeClient(client);
    });

    // Begin race-condition-safe replay from persistent storage.
    try {
      let cursor = since;
      while (client.ws.readyState === WebSocket.OPEN) {
        const page = await this.ballsFetcher(matchId, cursor, REPLAY_PAGE_SIZE);
        if (page.length === 0) break;

        for (const row of page) {
          if (client.ws.readyState !== WebSocket.OPEN) return;
          if (row.seq <= client.lastSentSeq) continue;

          const event = toWsBallEvent(row);
          if (this.sendSerialized(client, JSON.stringify(event))) {
            client.lastSentSeq = event.seq;
          }
          cursor = row.seq;
        }

        if (page.length < REPLAY_PAGE_SIZE) break;
      }

      if (client.ws.readyState !== WebSocket.OPEN) {
        this.removeClient(client);
        return;
      }

      // Synchronous atomic drain + mode transition (zero await between drain and switch).
      client.ballBuffer.sort((a, b) => a.seq - b.seq);
      for (const bufferedBall of client.ballBuffer) {
        if (bufferedBall.seq <= client.lastSentSeq) continue;
        if (this.sendSerialized(client, JSON.stringify(bufferedBall))) {
          client.lastSentSeq = bufferedBall.seq;
        }
      }
      client.ballBuffer.length = 0;

      for (const other of client.otherBuffer) {
        this.sendSerialized(client, JSON.stringify(other));
      }
      client.otherBuffer.length = 0;

      client.mode = 'live';
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'MATCH_NOT_FOUND') {
        ws.close(1008, `Match '${matchId}' not found`);
      } else {
        console.error(`[WS:${matchId}] Replay error:`, err);
        ws.close(1011, 'Failed to replay match events');
      }
      this.removeClient(client);
    }
  }

  private addClient(client: ManagedClient): void {
    let room = this.rooms.get(client.matchId);
    if (!room) {
      room = new Set<ManagedClient>();
      this.rooms.set(client.matchId, room);
    }
    room.add(client);
  }

  private removeClient(client: ManagedClient): void {
    const room = this.rooms.get(client.matchId);
    if (!room) return;
    room.delete(client);
    if (room.size === 0) {
      this.rooms.delete(client.matchId);
    }
  }

  private sendSerialized(client: ManagedClient, payload: string): boolean {
    if (client.ws.readyState !== WebSocket.OPEN) return false;

    // Backpressure guard: close slow consumers exceeding memory buffer threshold.
    if (client.ws.bufferedAmount > MAX_BUFFERED_BYTES) {
      console.warn(`[WS:${client.matchId}] Closing slow consumer (buffered=${client.ws.bufferedAmount})`);
      try {
        client.ws.close(1008, 'Slow consumer backpressure limit exceeded');
      } catch {
        client.ws.terminate();
      }
      this.removeClient(client);
      return false;
    }

    try {
      client.ws.send(payload);
      return true;
    } catch {
      this.removeClient(client);
      return false;
    }
  }

  private runHeartbeat(): void {
    for (const room of this.rooms.values()) {
      for (const client of room) {
        if (!client.isAlive) {
          client.ws.terminate();
          this.removeClient(client);
          continue;
        }
        client.isAlive = false;
        try {
          client.ws.ping();
        } catch {
          this.removeClient(client);
        }
      }
    }
  }
}

export const wsGateway = new MatchWebSocketGateway();
