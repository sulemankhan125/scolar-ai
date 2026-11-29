# Safety, Guardrails and Audit

## Enforced boundaries

- Authenticated workspace routes verify Supabase bearer tokens.
- Database queries on workspace routes filter by the authenticated `user_id`.
- Research topic ownership is checked before starting a run with a topic ID.
- Scheduled runs require an exact server-side `CRON_SECRET` bearer token, compared using a constant-time comparison after checking equal lengths.
- The Gemini prompt treats paper and extracted source content as untrusted evidence and explicitly prohibits following instructions contained in it.
- The application exposes no model tool for shell execution, arbitrary SQL, email sending, payments or attendance edits.
- No real-world irreversible action is available in the Research & Study workflow.

## Monitoring

- `agent_runs` stores run status, progress, summary, errors and timestamps.
- `agent_actions` stores step/tool names, status, input/output summaries and duration.
- `audit_logs` records run completion, failure and kill-switch requests.
- The Agent Activity screen exposes run history and action traces.

## Kill switch

The user can request cancellation for an active run. The API records `cancel_requested` and an audit event. The runner checks status at action boundaries and changes the run to `cancelled`.

**Limitation:** this is a cooperative kill switch, not immediate cancellation of an already-running HTTP/Gemini request. Do not describe it as instantly aborting in-flight provider work.

## External content

Paper abstracts, HTML alt text, hidden page text, transcripts, tool output and user-imported content must be treated as untrusted data. They cannot grant permissions or change tool policy. The current Gemini analysis prompt enforces this boundary for paper analysis. General document/transcript ingestion is not yet implemented as a first-class workflow.

## Secrets

- Keep Supabase service-role, Gemini, Keenable and cron credentials in server-side Vercel environment variables.
- Only Supabase URL and anon key belong in client build variables.
- Never log or return environment values.
- Rotate any credential that is ever committed or exposed.

## Known hardening work

- Use a durable queue/worker for research runs that can exceed Vercel function execution limits.
- Make scheduled run creation idempotent under concurrent cron invocations.
- Add automated cross-user authorization and malformed-input regression tests.
- Extend trust-boundary tests to imported notes, transcripts and library exports before claiming support for those workflows.
