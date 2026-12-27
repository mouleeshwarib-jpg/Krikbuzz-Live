# Krikbuzz Live — Public Hosting & Deployment Guide

Recommended free/low-cost production stack:
- **Database:** Supabase PostgreSQL *(already live & migrated)*
- **Backend API + WebSocket (`apps/api`):** [Render](https://render.com/) *(supports persistent `/ws` WebSockets)*
- **Frontend (`apps/web`):** [Vercel](https://vercel.com/) *(fast global CDN for Next.js 15)*

> Never commit `.env` files or paste secret keys into GitHub or chat. Add secrets only in the Render / Vercel dashboards.

---

## Step 1 — Deploy Backend API (`apps/api`) on Render

1. Go to [render.com](https://render.com/) → sign in with GitHub.
2. Click **New + → Blueprint** (uses [render.yaml](../render.yaml)) or **New + → Web Service** and select **`mouleeshwarib-jpg/Krikbuzz-Live`**.
3. If creating manually as a Web Service:
   - **Root Directory:** *(leave blank — monorepo root)*
   - **Build Command:**
     ```bash
     npm install && npm run prisma:generate --workspace=@krikbuzz/api && npm run build --workspace=@krikbuzz/shared && npm run build --workspace=@krikbuzz/api
     ```
   - **Start Command:**
     ```bash
     npm run start --workspace=@krikbuzz/api
     ```
   - **Health Check Path:** `/api/health`
4. Add these **Environment Variables** in Render:
   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | Your Supabase Session pooler URL (`postgresql://postgres.<ref>:<password>@aws-0-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=require`) |
   | `FRONTEND_URL` | Your Vercel URL once created (e.g. `https://krikbuzz-live.vercel.app`) — *no trailing slash* |
   | `DATASPORTSAPI_KEY` | Your DataSportsAPI key |
   | `GEMINI_API_KEY` | Your Gemini API key *(optional)* |
   | `REDIS_URL` | Your Redis URL *(optional — falls back cleanly to in-memory if empty)* |
5. Click **Deploy** and copy your live API URL, e.g. **`https://krikbuzz-live-api.onrender.com`**.
6. Verify: open `https://krikbuzz-live-api.onrender.com/api/health` → should return `{"status":"ok"}`.

---

## Step 2 — Deploy Frontend (`apps/web`) on Vercel

1. Go to [vercel.com](https://vercel.com/) → sign in with GitHub.
2. Click **Add New → Project** and import **`mouleeshwarib-jpg/Krikbuzz-Live`**.
3. Configure:
   - **Framework Preset:** `Next.js`
   - **Root Directory:** `apps/web`
4. Add these **Environment Variables** in Vercel:
   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_API_URL` | `https://krikbuzz-live-api.onrender.com` *(your Render URL, no trailing slash)* |
   | `NEXT_PUBLIC_WS_URL` | `wss://krikbuzz-live-api.onrender.com` *(use `wss://` for HTTPS)* |
5. Click **Deploy** and copy your live website URL, e.g. **`https://krikbuzz-live.vercel.app`**.

---

## Step 3 — Update CORS on Render

1. Go back to **Render → your API service → Environment**.
2. Set `FRONTEND_URL` to your exact Vercel URL (`https://krikbuzz-live.vercel.app`).
3. Save (Render auto-restarts with the updated CORS origin).

*(To allow multiple domains like custom domain + Vercel preview URL, separate them with commas: `https://krikbuzz-live.vercel.app,https://yourdomain.com`.)*

---

## Step 4 — Smoke Check

- Open your Vercel URL:
  - Live/Upcoming/Completed scores load from DataSportsAPI on `/` and `/matches`.
  - Clicking any match opens its full batting/bowling/extras scorecard.
  - Sign up / Log in works with your Supabase PostgreSQL database.
  - Test accounts from [README.md](../README.md) (`admin@krikbuzz.live`, `arjun@krikbuzz.live`, etc.) work out of the box.

> **Free-tier tip:** Render's free web service sleeps after 15 minutes of inactivity, so the first request after idle takes ~30–50 seconds to wake up.
