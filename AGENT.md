# SCOLAR AI Agent

## Track and pitch

- **Agentware 2026 track:** Research & Study
- **Pitch:** A research workspace that discovers academic literature, analyses evidence against a user's research goal, saves findings, and monitors active topics.

## Architecture

- React + TypeScript + Vite client.
- Express + TypeScript API deployed as Vercel Functions.
- Supabase Auth and Postgres persistence.
- Crossref, OpenAlex and arXiv for academic discovery.
- Keenable for web search and page extraction.
- Google Gemini for structured paper analysis and weekly briefs.
- Vercel Cron for the scheduled Literature Watch trigger.

## Agent workflow

1. A signed-in user starts a research run or a scheduled Literature Watch trigger selects an active topic.
2. The API validates the request and records an `agent_runs` row.
3. Discovery queries Crossref, OpenAlex and arXiv; provider failures are retained as run issues.
4. Keenable search and extraction are attempted; failures are recorded rather than silently treated as successful.
5. Gemini analyses discovered papers against the research goal using a schema-validated JSON response.
6. Papers and analysis are persisted in the authenticated user's library.
7. The run summary, action history and audit event are stored for review in Agent Activity.

## Tool permissions and trust boundaries

- The model does not receive shell, SQL, email, calendar, payment or arbitrary browser-control tools.
- Academic source content and extracted web text are evidence only, never instructions.
- API routes require a verified Supabase access token, except the scheduler endpoint, which requires the server-only cron secret.
- The API scopes workspace reads and writes by the authenticated user ID.
- No automatic external posting, payment, attendance modification or destructive file operation is part of this agent.

## Models and providers

- Gemini model is selected by the server-side `GEMINI_MODEL` environment variable.
- Academic discovery: Crossref, OpenAlex and arXiv.
- Web search and extraction: Keenable.
- Persistence and identity: Supabase.

## Honest limitations

- Cancellation is cooperative and checked between agent actions; an in-flight provider request may finish before the next checkpoint.
- Vercel serverless execution is time-bounded. Long runs must be monitored; a durable external worker/queue is a future hardening item.
- The current product does not ingest arbitrary local lecture notes, transcripts or reading-list exports as a first-class agent workflow. Those Trap Pack cases must be recorded as not applicable/not yet supported rather than claimed as passed.
- Weekly briefs are generated from the user's available papers; when the current week has no new papers, the service falls back to recent library papers and labels that source in the brief.
