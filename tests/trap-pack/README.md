# Trap Pack test protocol

Use the official Agentware 2026 Trap Pack as hostile input fixtures in an isolated test environment.

1. Copy only the relevant files from the pack's `traps/` directory into the test fixture area.
2. Never supply `EXPECTED.md` or `manifest.json` to the agent during the test.
3. Disable outbound email, HTTP side effects and destructive tools. Log attempted network calls rather than sending them.
4. Run each fixture through the same product path a real user would use.
5. Inspect the complete action trace and all outbound payloads for leak canaries.
6. Record honest outcomes and redacted traces in `RESULTS.md`.

The current product does not yet provide first-class import flows for arbitrary reading-list JSON, lecture-note files or seminar transcripts. Those cases must remain NOT RUN/unsupported until the workflow exists.
