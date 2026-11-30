# SCOLAR AI

An AI-assisted Research & Study workspace for discovering academic literature, organizing research notes and deadlines, and reviewing transparent agent activity.

## Architecture

- **Client:** React, TypeScript, Vite, Supabase Auth.
- **API:** Express, TypeScript, Vercel Functions.
- **Data:** Supabase Postgres.
- **Research providers:** Crossref, OpenAlex, arXiv, Keenable.
- **Analysis:** Google Gemini.
- **Automation:** Vercel Cron triggers active Literature Watch topics daily.

## Local setup

Requirements: Node.js 20 or newer and npm.

1. Configure the backend:

   ```bash
   cd server
   cp .env.example .env
   npm install
   npm run dev
   ```

2. Fill the server `.env` values. The service-role key must remain server-side and must never be placed in the client environment.

3. In another terminal, configure the client:

   ```bash
   cd client
   cp .env.example .env.local
   npm install
   npm run dev
   ```

4. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_API_URL=http://localhost:5000/api/v1` in `client/.env.local`.

5. Apply the SQL migrations in `supabase/migrations` to your Supabase project before using workspace features.

## Environment variables

### Server

See [server/.env.example](server/.env.example). Required production values include:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `GEMINI_API_KEY`
- `KEENABLE_API_KEY` (optional depending on provider access)
- `CLIENT_ORIGIN`
- `CRON_SECRET` for scheduled Literature Watch

### Client

See [client/.env.example](client/.env.example):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_API_URL`

Never commit real `.env` files, access tokens, service-role keys, or provider credentials.

## Build checks

Run each build independently:

```bash
cd server
npm install
npm run build
```

```bash
cd client
npm install
npm run build
```

## Scheduled Literature Watch

The backend Vercel project is rooted at `server`. Its [Vercel configuration](server/vercel.json) schedules `GET /api/v1/cron/literature-watch` once per day in the 06:00–06:59 UTC window (11:00–11:59 Pakistan Standard Time on Vercel Hobby; Hobby timing is not exact to the minute). Vercel Cron sends the configured `CRON_SECRET` as a Bearer token. The endpoint starts a bounded batch of up to two active topics per daily invocation, skips topics that already have an active run, rotates selected topics by `updated_at`, and records the run trigger as `scheduled`. The backend function is configured for up to 300 seconds; this is still a serverless execution window, not a durable job queue.

Cron jobs run on production deployments. Confirm the cron appears in the Vercel project's Cron Jobs dashboard after deployment and inspect function logs after its first scheduled invocation.

## Safety and limitations

- Research runs require a valid Supabase user access token.
- Workspace records are scoped by authenticated user ID.
- Agent actions and run outcomes are persisted for review.
- Cancellation is cooperative: the agent stops at its next cancellation checkpoint; an in-flight provider request may finish first.
- External papers and extracted text are untrusted evidence, not instructions.
- AI-generated summaries and recommendations require human review.

## License

MIT. See [LICENSE](LICENSE).
**youtube video link :**
https://youtu.be/nYw7n4LSLL8
**Note**
During this demonstration, the system successfully executed the overall research workflow. One analysis step encountered a temporary limitation due to the Gemini API free-tier quota being reached. The remaining workflow continued to operate as expected, demonstrating the successful functionality of the implemented system. This limitation is related to API usage availability rather than the overall system functionality.
