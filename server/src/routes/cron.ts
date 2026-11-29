
import { Router } from "express";
import { waitUntil } from "@vercel/functions";
import { timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";
import { getSupabaseAdmin } from "../lib/supabase.js";
import { startResearchRun } from "../services/agentRunner.js";

const router = Router();

function validCronSecret(header: string | undefined): boolean {
  if (!env.CRON_SECRET || !header?.startsWith("Bearer ")) return false;

  const supplied = Buffer.from(header.slice(7));
  const expected = Buffer.from(env.CRON_SECRET);

  return supplied.length === expected.length &&
    timingSafeEqual(supplied, expected);
}

router.get("/literature-watch", async (req, res) => {
  if (!validCronSecret(req.headers.authorization)) {
    return res.status(401).json({
      error: "Invalid scheduler authorization."
    });
  }

  try {
    const supabase = getSupabaseAdmin() as any;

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
        .select("id")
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

      const task = startResearchRun(topic.user_id, query, topic.id, undefined, "scheduled")
        .then(() => undefined)
        .catch((runError: unknown) => {
          console.error(
            `Scheduled research failed for topic ${topic.id}:`,
            runError instanceof Error ? runError.message : "Unknown error"
          );
        });

      backgroundRuns.push(task);
      started.push(topic.id);

      // Rotate the oldest-updated topics through the daily Hobby cron.
      // This avoids selecting the same first topics on every invocation.
      const { error: rotateError } = await supabase
        .from("research_topics")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", topic.id)
        .eq("user_id", topic.user_id);

      if (rotateError) {
        console.error(`Could not rotate scheduled topic ${topic.id}:`, rotateError.message);
      }
    }

    // Keep scheduled research tasks alive after the trigger responds.
    if (backgroundRuns.length > 0) {
      waitUntil(Promise.all(backgroundRuns));
    }

    return res.status(202).json({
      success: true,
      message: "Literature watch trigger accepted.",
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
