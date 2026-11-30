
import { Router } from "express";
import { waitUntil } from "@vercel/functions";
import { timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";
import { getSupabaseAdmin } from "../lib/supabase.js";
import { startResearchRun } from "../services/agentRunner.js";

const router = Router();

const STALE_RUN_MINUTES = 10;
const MAX_STALE_RUN_SCAN = 200;

function validCronSecret(header: string | undefined): boolean {
  if (!env.CRON_SECRET || !header?.startsWith("Bearer ")) {
    return false;
  }

  const supplied = Buffer.from(header.slice(7));
  const expected = Buffer.from(env.CRON_SECRET);

  return (
    supplied.length === expected.length &&
    timingSafeEqual(supplied, expected)
  );
}

async function recoverStaleRuns(supabase: any) {
  const cutoff = Date.now() - STALE_RUN_MINUTES * 60 * 1000;

  const { data: activeRuns, error } = await supabase
    .from("agent_runs")
    .select("id, status, heartbeat_at, started_at, created_at, checkpoint")
    .in("status", ["queued", "running", "cancel_requested"])
    .order("created_at", { ascending: true })
    .limit(MAX_STALE_RUN_SCAN);

  if (error) {
    throw new Error(`Could not inspect active runs: ${error.message}`);
  }

  let failed = 0;
  let cancelled = 0;
  const errors: string[] = [];

  for (const run of activeRuns ?? []) {
    const lastActivity =
      run.heartbeat_at || run.started_at || run.created_at;

    const activityTime = lastActivity
      ? new Date(lastActivity).getTime()
      : 0;

    if (activityTime > cutoff) continue;

    const isCancellationRequested =
      run.status === "cancel_requested";

    const now = new Date().toISOString();
    const oldCheckpoint =
      run.checkpoint &&
      typeof run.checkpoint === "object" &&
      !Array.isArray(run.checkpoint)
        ? run.checkpoint
        : {};

    const updateValues = {
      status: isCancellationRequested ? "cancelled" : "failed",
      current_step: isCancellationRequested
        ? "Cancelled - stale run recovery"
        : "Failed - stale run recovery",
      error_message: isCancellationRequested
        ? "Run was cancelled during stale-run recovery."
        : `Run did not report activity for ${STALE_RUN_MINUTES} minutes.`,
      completed_at: now,
      heartbeat_at: now,
      checkpoint: {
        ...oldCheckpoint,
        phase: isCancellationRequested ? "cancelled" : "stale_recovered",
        previous_phase: oldCheckpoint.phase ?? null,
        recovery_reason: "stale_heartbeat",
        recovered_at: now
      }
    };

    const { data: updated, error: updateError } = await supabase
      .from("agent_runs")
      .update(updateValues)
      .eq("id", run.id)
      .eq("status", run.status)
      .select("id")
      .maybeSingle();

    if (updateError) {
      errors.push(`Run ${run.id}: ${updateError.message}`);
      continue;
    }

    if (!updated) continue;

    if (isCancellationRequested) {
      cancelled++;
    } else {
      failed++;
    }

    console.log(
      `Recovered stale run ${run.id}: ${updateValues.status}`
    );
  }

  return {
    recovered: failed + cancelled,
    failed,
    cancelled,
    errors
  };
}

router.get("/literature-watch", async (req, res) => {
  if (!validCronSecret(req.headers.authorization)) {
    return res.status(401).json({
      error: "Invalid scheduler authorization."
    });
  }

  try {
    const supabase = getSupabaseAdmin() as any;

    const recovery = await recoverStaleRuns(supabase);

    const { data: topics, error } = await supabase
      .from("research_topics")
      .select("id, user_id, name, search_query")
      .eq("is_active", true)
      .order("updated_at", { ascending: true })
      .limit(2);

    if (error) throw error;

    const started: string[] = [];
    const skipped: string[] = [];
    const backgroundRuns: Promise<void>[] = [];

    for (const topic of topics ?? []) {
      const { data: activeRun, error: runError } = await supabase
        .from("agent_runs")
        .select("id, status")
        .eq("user_id", topic.user_id)
        .eq("topic_id", topic.id)
        .in("status", ["queued", "running", "cancel_requested"])
        .limit(1)
        .maybeSingle();

      if (runError) throw runError;

      if (activeRun) {
        skipped.push(topic.id);
        continue;
      }

      const query = topic.search_query || topic.name;

      const task = startResearchRun(
        topic.user_id,
        query,
        topic.id,
        undefined,
        "scheduled"
      )
        .then(() => undefined)
        .catch((runError: unknown) => {
          console.error(
            `Scheduled research failed for topic ${topic.id}:`,
            runError instanceof Error
              ? runError.message
              : "Unknown error"
          );
        });

      backgroundRuns.push(task);
      started.push(topic.id);

      const { error: rotateError } = await supabase
        .from("research_topics")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", topic.id)
        .eq("user_id", topic.user_id);

      if (rotateError) {
        console.error(
          `Could not rotate scheduled topic ${topic.id}:`,
          rotateError.message
        );
      }
    }

    if (backgroundRuns.length > 0) {
      waitUntil(Promise.all(backgroundRuns));
    }

    return res.status(202).json({
      success: true,
      message: "Literature watch trigger accepted.",
      recovery: {
        stale_runs_recovered: recovery.recovered,
        failed_runs: recovery.failed,
        cancelled_runs: recovery.cancelled,
        errors: recovery.errors
      },
      topics_found: topics?.length ?? 0,
      runs_started: started.length,
      skipped_active_runs: skipped.length,
      started_topic_ids: started,
      skipped_topic_ids: skipped
    });
  } catch (error) {
    console.error("Literature watch trigger failed:", error);

    return res.status(500).json({
      error: "Could not start scheduled literature watch."
    });
  }
});

export default router;
