# Krikbuzz Live — Architecture Overview

## Monorepo Layout

- **`packages/shared`**: Single source of truth for API contract types, WebSocket event envelopes, prediction buckets, and cricket domain types shared across backend and frontend.
- **`apps/api`**: Stateless Node.js/Express API server + native `ws` WebSocket gateway (`/ws?matchId=<id>&since=<seq>`). Will host:
  - Auth & RBAC (JWT + bcrypt)
  - Centralized Cricket Scoring Engine
  - Single-leader Live Ball Simulator (`matchId = "demo"`)
  - Sequence-safe WebSocket Replay & Live Buffering
  - Predictions & Transactional Leaderboard Scoring
  - Moderated & Rate-Limited Fan Chat
  - Async Gemini AI Commentary & Grounded Ask-the-Match Q&A
  - Admin Monitoring & Control API
- **`apps/web`**: Next.js App Router frontend styled with a dark stadium theme (deep navy, charcoal, neon green accents, crisp white typography).

## API Contract Targets

| Method / Proto | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness check (`{ "status": "ok" }`) |
| `POST` | `/api/auth/signup` | Register a `fan` user |
| `POST` | `/api/auth/login` | Authenticate and return JWT |
| `GET` | `/api/matches` | List matches |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Fetch balls after sequence |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Live ball stream with replay |
| `POST` | `/api/matches/:id/predictions` | Submit over-run prediction |
| `GET` | `/api/matches/:id/leaderboard` | Retrieve ranked match leaderboard |
| `POST` | `/api/matches/:id/chat` | Send moderated fan chat message |
| `POST` | `/api/matches/:id/ask` | Match-grounded AI Q&A |
| `POST` | `/api/matches/:id/simulate` | Admin start/stop simulator |
