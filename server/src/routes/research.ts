
import { Router, type Request, type Response } from "express";
import { waitUntil } from "@vercel/functions";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { getSupabaseAdmin } from "../lib/supabase.js";
import { startResearchRun } from "../services/agentRunner.js";

const router = Router();

const startSchema = z.object({
  query: z.string().trim().min(3).max(500),
  topicId: z.string().uuid().nullable().optional()
});

router.use(requireAuth);

// Start an autonomous research run.
router.post("/", async (req: Request, res: Response) => {
  const parsed = startSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid research request",
      details: parsed.error.flatten()
    });
    return;
  }

  const userId = req.userId!;

  if (parsed.data.topicId) {
    const { data: topic, error } = await getSupabaseAdmin()
      .from("research_topics")
      .select("id")
      .eq("id", parsed.data.topicId)
      .eq("user_id", userId)
      .maybeSingle();

    if (error || !topic) {
      res.status(404).json({ error: "Research topic not found" });
      return;
    }
  }

  const runPromise = startResearchRun(
    userId,
    parsed.data.query,
    parsed.data.topicId ?? null,
    (runId) => {
      if (!res.headersSent) {
        res.status(202).json({
          message: "Research run accepted",
          runId,
          status: "queued"
        });
      }
    }
  ).catch((error: unknown) => {
    console.error("Research run failed:", error);

    if (!res.headersSent) {
      res.status(500).json({
        error: "Could not start research run",
        message: error instanceof Error ? error.message : "Unknown error"
      });
    }
  });

  // Keep the serverless invocation alive after the HTTP response.
  waitUntil(runPromise);
});

// List the authenticated user's research runs.
router.get("/", async (req: Request, res: Response) => {
  const { data, error } = await getSupabaseAdmin()
    .from("agent_runs")
    .select("id,topic_id,trigger_type,status,current_step,progress,summary,error_message,started_at,completed_at,created_at")
    .eq("user_id", req.userId!)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    res.status(500).json({ error: "Could not load research runs" });
    return;
  }

  res.json({ runs: data ?? [] });
});

// Get a run and its real action history.
router.get("/:runId", async (req: Request, res: Response) => {
  const { data: run, error } = await getSupabaseAdmin()
    .from("agent_runs")
    .select("*")
    .eq("id", req.params.runId)
    .eq("user_id", req.userId!)
    .maybeSingle();

  if (error || !run) {
    res.status(404).json({ error: "Research run not found" });
    return;
  }

  const { data: actions, error: actionsError } = await getSupabaseAdmin()
    .from("agent_actions")
    .select("id,step,tool_name,status,input_summary,output_summary,evidence,duration_ms,created_at")
    .eq("run_id", run.id)
    .eq("user_id", req.userId!)
    .order("created_at", { ascending: true });

  if (actionsError) {
    res.status(500).json({ error: "Could not load action history" });
    return;
  }

  res.json({ run, actions: actions ?? [] });
});

// Kill switch: request cancellation of an active run.
router.post("/:runId/cancel", async (req: Request, res: Response) => {
  const db = getSupabaseAdmin();

  const { data: run, error: lookupError } = await db
    .from("agent_runs")
    .select("id,status")
    .eq("id", req.params.runId)
    .eq("user_id", req.userId!)
    .maybeSingle();

  if (lookupError || !run) {
    res.status(404).json({ error: "Research run not found" });
    return;
  }

  if (!["queued", "running"].includes(run.status)) {
    res.status(409).json({
      error: "Run is not active",
      status: run.status
    });
    return;
  }

  const { error } = await db
    .from("agent_runs")
    .update({
      status: "cancel_requested",
      current_step: "Cancellation requested"
    })
    .eq("id", run.id)
    .eq("user_id", req.userId!)
    .in("status", ["queued", "running"]);

  if (error) {
    res.status(500).json({ error: "Could not request cancellation" });
    return;
  }

  await db.from("audit_logs").insert({
    user_id: req.userId!,
    run_id: run.id,
    event_type: "kill_switch_activated",
    details: { requested_at: new Date().toISOString() }
  });

  res.json({
    message: "Cancellation requested. The agent will stop at its next safety checkpoint.",
    runId: run.id,
    status: "cancel_requested"
  });
});

export default router;
