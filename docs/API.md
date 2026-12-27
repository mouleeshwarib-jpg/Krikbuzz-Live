# Krikbuzz Live — API & WebSocket Contract Reference

Base URL (local): `http://localhost:4000`  
WebSocket URL (local): `ws://localhost:4000/ws?matchId=<id>&since=<seq>`  
Auth header for protected endpoints: `Authorization: Bearer <JWT_TOKEN>`

## REST Endpoints

### Health
- **`GET /api/health`** → `200 { "status": "ok" }`

### Authentication (`M1`)
- **`POST /api/auth/signup`**
  - Body: `{ "email": "user@example.com", "password": "password123", "name": "User" }`
  - `role` sent by the frontend is always ignored; server assigns `"fan"`.
  - Returns `201`: `{ "token": "<JWT>", "user": { "id", "name", "email", "role" } }`
  - Errors: `400` validation, `409 EMAIL_EXISTS`
- **`POST /api/auth/login`**
  - Body: `{ "email": "user@example.com", "password": "password123" }`
  - Returns `200`: `{ "token": "<JWT>", "user": { "id", "name", "email", "role" } }`
  - Errors: `401 INVALID_CREDENTIALS`
- **`GET /api/auth/me`** *(Auth)* → `200 { "user": ... }`

### Matches & Replay (`M2`, `M3`)
- **`GET /api/matches`** → `200 { "matches": [...] }` (cached 2s, invalidated on every persisted ball)
- **`GET /api/matches/:id`** → `200 { "match": { ..., "battingStats": [...], "bowlingStats": [...] } }`
- **`GET /api/matches/:id/balls?since=<seq>`** → `200 { "balls": [...] }` (ascending `seq`)

### Predictions & Leaderboard (`M4`)
- **`POST /api/matches/:id/predictions`** *(Auth)*
  - Body: `{ "innings": 1, "over": 12, "bucket": "0-5" | "6-10" | "11+" }`
  - Returns `201 { "prediction": ... }`
  - Errors: `400` invalid bucket/over, `401` unauth, `409 PREDICTION_LOCKED`, `409 DUPLICATE_PREDICTION`
- **`GET /api/matches/:id/predictions/me`** *(Auth)* → `200 { "predictions": [...] }`
- **`GET /api/matches/:id/leaderboard`** → `200 { "matchId", "leaderboard": [{ "rank", "userId", "username", "avatarUrl", "totalPoints", "correctPredictions", "totalPredictions", "accuracyPercentage" }] }`

### Fan Chat (`M5`)
- **`POST /api/matches/:id/chat`** *(Auth)*
  - Body: `{ "text": "India will win today!" }`
  - Returns `201 { "message": ... }` (persisted & broadcast *only* after moderation passes)
  - Errors: `400` empty/too long, `401` unauth, `422 MODERATION_BLOCKED`, `429 RATE_LIMIT_EXCEEDED` (5 msgs / 10s, includes `Retry-After`)
- **`GET /api/matches/:id/chat?limit=50`** → `200 { "matchId", "messages": [...] }` (approved only)

### AI Features (`M6`)
- **`POST /api/matches/:id/ask`**
  - Body: `{ "question": "Who is the top scorer?" }`
  - Returns `200 { "answer": "...", "grounded": true, "source": "facts" | "ai" | "refusal" }`
  - Refuses unknown data / prompt injection with `"I don't have enough match data to answer that question."`
- **`GET /api/matches/:id/commentary?limit=30`** → `200 { "matchId", "commentary": [...] }`

### Admin Controls & Monitoring
- **`POST /api/matches/:id/simulate`** *(Admin only — `403` for fans)*
  - Body: `{ "action": "start" | "stop" | "tick", "intervalMs"?: 3000 }`
- **`GET /api/admin/overview`** *(Admin only)* — server health, AI status, WS connections, simulator state, moderation stats & recent blocks, prediction accuracy, matches, action log
- **`GET /api/admin/users`** *(Admin only)* — safe user list (`passwordHash` never returned)

## WebSocket Events (`/ws?matchId=<id>&since=<seq>`)

- **Ball**: `{ "type": "ball", "seq": 101, "matchId": "demo", "ball": { "over": 12, "ball": 3, "runs": 4, "extras": 0, "wicket": false } }`
- **Commentary**: `{ "type": "commentary", "seq": 101, "matchId": "demo", "commentary": "...", "source": "ai" | "fallback" }`
- **Chat**: `{ "type": "chat", "matchId": "demo", "message": { "id", "userId", "username", "avatarUrl", "text", "createdAt" } }`
- **Leaderboard**: `{ "type": "leaderboard", "matchId": "demo", "innings": 1, "over": 12 }`
