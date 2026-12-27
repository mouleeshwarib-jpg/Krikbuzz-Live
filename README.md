# Krikbuzz Live — AI Powered Real-Time Cricket Match Centre

A complete, full-stack real-time cricket broadcasting and analytics platform built with **Next.js 15**, **Node.js/Express**, **TypeScript**, **PostgreSQL (Supabase / Prisma)**, **native WebSockets (`/ws`)**, **Redis Pub/Sub**, and **Google Gemini AI**.

## Project Structure

```text
.
├── apps/
│   ├── api/                 # Express + TypeScript backend, /ws gateway, simulator, AI, Redis
│   │   └── prisma/          # Prisma schema, SQL migration (0001_init), seed script
│   └── web/                 # Next.js 15 (App Router) + Tailwind CSS + Framer Motion + Recharts
├── packages/
│   └── shared/              # Shared TypeScript API contract & WebSocket types
├── docs/
│   ├── ARCHITECTURE.md      # System overview
│   ├── API.md               # Complete REST & WebSocket API contract
│   └── SCALING.md           # 50 → 100,000 fan scaling architecture & bottlenecks
├── supabase/                # Linked Supabase CLI configuration
├── docker-compose.yml       # Optional local PostgreSQL 16 & Redis 7
├── .env.example             # Environment variable template (no secrets committed)
└── package.json             # npm workspaces root
```

## Setup Guide

### 1. Install Dependencies
```bash
npm install
```
*(If your machine uses a corporate/system CA certificate on Node 24 when generating Prisma engines, run with `NODE_OPTIONS=--use-system-ca`.)*

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and `apps/api/.env`, and create `apps/web/.env.local`. Never commit real secrets.

Key variables:
- `DATABASE_URL` — PostgreSQL connection string (Supabase Session pooler on port `5432` recommended for IPv4 + Prisma)
- `JWT_SECRET` — strong random 64-character secret
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` — used by the seed script to create the admin account server-side
- `REDIS_URL` — optional (falls back cleanly to single-instance in-memory mode if unset/unreachable)
- `DATASPORTSAPI_KEY` — optional (enables live, upcoming, and completed official cricket scores via DataSportsAPI v2)
- `GEMINI_API_KEY` — optional (falls back cleanly to deterministic fact-only commentary, moderation, and Ask-the-Match engines if unset)
- `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_WS_URL` — backend URLs for the Next.js frontend

### 3. Database Migration & Seed
```bash
npm run prisma:generate --workspace=@krikbuzz/api
npm run prisma:deploy --workspace=@krikbuzz/api
npm run prisma:seed --workspace=@krikbuzz/api
```

## Example Login Credentials

These accounts are created automatically when you run `prisma:seed` (for local/hackathon testing — **change admin credentials in production**):

| Role | Name | Email | Password |
| --- | --- | --- | --- |
| **Admin** | Krikbuzz Admin | `admin@krikbuzz.live` | `Admin@12345` |
| **Fan** | Arjun Mehta | `arjun@krikbuzz.live` | `Fan@12345` |
| **Fan** | Meera Nair | `meera@krikbuzz.live` | `Fan@12345` |
| **Fan** | Rohan Verma | `rohan@krikbuzz.live` | `Fan@12345` |

> Admin credentials can be customized via `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` before running the seed script.

### 4. Run Locally
```bash
# Terminal 1 — Backend API + WebSocket (http://localhost:4000)
# On Windows with Node 24 TLS system CA:
#   $env:NODE_OPTIONS="--use-system-ca"
npm run dev:api

# Terminal 2 — Next.js Frontend (http://localhost:3000)
npm run dev:web
```

### 5. Build, Typecheck & Test
```bash
npm run typecheck
npm run build
npm test
```

## Documentation
- [API & WebSocket Contract](docs/API.md)
- [Architecture Overview](docs/ARCHITECTURE.md)
- [Performance & Scaling (50 → 100k Fans)](docs/SCALING.md)

## Deployment Notes
- **API (`apps/api`)**: Build with `npm run build --workspace=@krikbuzz/api` and start with `npm run start --workspace=@krikbuzz/api`. Set `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_URL`, and optionally `REDIS_URL` & `GEMINI_API_KEY`.
- **Web (`apps/web`)**: Build with `npm run build --workspace=@krikbuzz/web` and deploy to Vercel or any Node host with `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` pointing to your API server.
- **Database**: Run `npm run prisma:deploy --workspace=@krikbuzz/api` during release CI/CD.

## Development Phases
- [x] **Phase 1**: Project initialization, folder structure, dependencies and configuration
- [x] **Phase 2**: PostgreSQL (Supabase), Prisma schema, migrations and seed data
- [x] **Phase 3**: Authentication, JWT and roles (`M1`)
- [x] **Phase 4**: Cricket scoring engine and persistent ball simulator (`M2`, `M3`)
- [x] **Phase 5**: WebSocket system, sequence replay and reconnect handling (`M3`)
- [x] **Phase 6**: Prediction engine and leaderboard (`M4`)
- [x] **Phase 7**: Fan chat, rate limiting and AI moderation (`M5`)
- [x] **Phase 8**: AI commentary and Ask the Match (`M6`)
- [x] **Phase 9**: Full responsive Next.js frontend pages & components
- [x] **Phase 10**: Admin dashboard and monitoring
- [x] **Phase 11**: Redis Pub/Sub, distributed rate limiting, caching & scaling docs
- [x] **Phase 12**: Automated contract & 50-client tests, bug audit and documentation
