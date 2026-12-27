# Krikbuzz Live — Performance & Scaling Architecture

## Evaluation Target: 50 Simultaneous Connected Clients

For the hackathon evaluation scenario (50 concurrent fans on `matchId=demo`):

- **Zero per-fan DB queries on delivery:** Each persisted ball triggers **1** database transaction, **1** JSON serialization, and **1** broadcast loop over the in-memory WebSocket room set.
- **Short-TTL Match State Cache (`2s`):** `listMatches()` is cached in Redis (or in-memory fallback) and invalidated immediately on every persisted ball, cutting repeated REST reads dramatically.
- **Non-blocking AI commentary:** Ball broadcast completes immediately; Gemini commentary runs asynchronously and arrives as a separate `commentary` WebSocket frame.
- **Single-leader Simulator Lock:** A PostgreSQL lease lock (`SimulatorState.lockOwner` + `lockExpiresAt`, 12s TTL) prevents duplicate ball generation even across multiple API instances.
- **Race-condition-safe Reconnect Replay:** Reconnecting clients buffer live events while paginating missed rows (`seq > since`, indexed on `(matchId, seq)`), then drain and atomically transition to live mode.
- **Heartbeat & Backpressure:** 30s WebSocket ping/pong detects dead sockets; clients with `bufferedAmount > 1 MB` are closed to bound server memory.

## Scaling Roadmap: Toward 100,000 Concurrent Fans

```text
                       ┌──────────────────────────────────┐
                       │   CDN / Edge (Next.js static,    │
                       │   public match metadata cache)   │
                       └────────────────┬─────────────────┘
                                        │
                       ┌────────────────▼─────────────────┐
                       │   L7 Load Balancer (ALB/Envoy)   │
                       │   WebSocket upgrade + TLS term   │
                       └───────┬──────────┬──────────┬────┘
                               │          │          │
                   ┌───────────▼─┐ ┌──────▼──────┐ ┌─▼───────────┐
                   │ WS/API Pod1 │ │ WS/API Pod2 │ │ WS/API PodN │
                   │ (~5k-10k WS │ │  (stateless │ │  (stateless │
                   │   per pod)  │ │   horiz.)   │ │   horiz.)   │
                   └──────┬──────┘ └──────┬──────┘ └──────┬──────┘
                          │               │               │
                          └───────┬───────┴───────┬───────┘
                                  │               │
                     ┌────────────▼─────┐   ┌─────▼──────────────┐
                     │ Redis Cluster /  │   │ PostgreSQL Primary │
                     │ Pub/Sub + Cache  │   │ (writes + sim lock)│
                     │ + Rate Limiter   │   └─────────┬──────────┘
                     └──────────────────┘             │
                                            ┌─────────▼──────────┐
                                            │ PgBouncer + Read   │
                                            │ Replicas (replay & │
                                            │ stats / leaderboard│
                                            └────────────────────┘
```

### Key Bottlenecks & Mitigations

1. **WebSocket Fan-Out & File Descriptors:** A single Node.js pod comfortably handles ~5,000–10,000 idle/light WS sockets (`ulimit -n`). Horizontally scale to 12–20 pods behind an L7 load balancer. **Redis Pub/Sub** fans each delivery out once per pod rather than once per fan from the database.
2. **Reconnect Storm (Thundering Herd):** After a brief network blip, thousands of clients reconnecting simultaneously can hammer `GET /balls?since=<seq>`. Mitigations:
   - Exponential backoff + random jitter on client reconnect.
   - Serve recent ball windows (`last 200 seq`) from a **Redis Stream/List hot ring buffer** before hitting PostgreSQL.
   - Route cold replay queries to **PostgreSQL read replicas** through **PgBouncer**.
3. **Distributed Rate Limiting:** Chat rate limiting (5 msgs / 10s per user) uses Redis sorted sets (`ZREMRANGEBYSCORE`, `ZCARD`, `ZADD`, `PEXPIRE`) so limits cannot be bypassed by hitting different pods.
4. **Database Writes & Prediction Scoring:** Batch prediction scoring per completed over using indexed `(matchId, innings, over)` lookups and transactional upserts; offload heavy historical analytics/charts to read replicas or materialized views.
5. **AI API Throughput & Cost:** Commentary is generated **once per ball** (not once per fan!), cached in `AICommentary`, and broadcast over Pub/Sub. Ask-the-Match questions can be cached briefly per `(matchId, normalizedQuestion, lastSeq)`.
