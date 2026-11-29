import { Router, Request, Response } from "express";
import { z } from "zod";
import { getSupabaseAdmin } from "../lib/supabase.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

const db = () => getSupabaseAdmin() as any;

const topicCreate = z.object({
  name: z.string().min(2).max(150),
  description: z.string().max(2000).nullable().optional(),
  search_query: z.string().min(2).max(500),
  keywords: z.array(z.string().max(100)).max(30).optional(),
  is_active: z.boolean().optional()
}).strict();

const topicUpdate = topicCreate.partial();

const paperCreate = z.object({
  title: z.string().min(1).max(1000),
  abstract: z.string().nullable().optional(),
  doi: z.string().nullable().optional(),
  arxiv_id: z.string().nullable().optional(),
  authors: z.array(z.string()).optional(),
  publication_date: z.string().nullable().optional(),
  publication_year: z.number().int().nullable().optional(),
  venue: z.string().nullable().optional(),
  publisher: z.string().nullable().optional(),
  source: z.string().optional(),
  source_url: z.string().url().nullable().optional(),
  pdf_url: z.string().url().nullable().optional(),
  is_open_access: z.boolean().optional(),
  relevance_score: z.number().min(0).max(100).nullable().optional(),
  ai_summary: z.string().nullable().optional(),
  key_findings: z.array(z.string()).optional(),
  limitations: z.array(z.string()).optional(),
  status: z.enum(["discovered", "saved", "reading", "read", "archived"]).optional(),
  topic_id: z.string().uuid().nullable().optional()
}).strict();

const paperUpdate = paperCreate.partial();

const noteCreate = z.object({
  title: z.string().min(1).max(250),
  content: z.string().max(50000).optional(),
  tags: z.array(z.string().max(60)).max(30).optional(),
  paper_id: z.string().uuid().nullable().optional()
}).strict();

const noteUpdate = noteCreate.partial();

const assignmentCreate = z.object({
  title: z.string().min(1).max(250),
  description: z.string().max(5000).nullable().optional(),
  course: z.string().max(200).nullable().optional(),
  status: z.enum(["pending", "in_progress", "completed"]).optional(),
  due_date: z.string().datetime().nullable().optional()
}).strict();

const assignmentUpdate = assignmentCreate.partial();

const deadlineCreate = z.object({
  title: z.string().min(1).max(250),
  description: z.string().max(5000).nullable().optional(),
  deadline_type: z.string().max(80).optional(),
  due_at: z.string().datetime(),
  completed: z.boolean().optional()
}).strict();

const deadlineUpdate = deadlineCreate.partial();

const readingTaskCreate = z.object({
  title: z.string().min(1).max(250),
  paper_id: z.string().uuid().nullable().optional(),
  scheduled_for: z.string().date().nullable().optional(),
  duration_minutes: z.number().int().min(1).max(1440).nullable().optional(),
  status: z.enum(["planned", "in_progress", "completed", "skipped"]).optional()
}).strict();

const readingTaskUpdate = readingTaskCreate.partial();

const watchedSourceCreate = z.object({
  topic_id: z.string().uuid().nullable().optional(),
  source_type: z.enum(["crossref", "openalex", "arxiv", "keenable", "url"]),
  source_url: z.string().url().nullable().optional(),
  enabled: z.boolean().optional()
}).strict();

const watchedSourceUpdate = watchedSourceCreate.partial();

function registerCrud(
  path: string,
  table: string,
  createSchema: z.ZodTypeAny,
  updateSchema: z.ZodTypeAny,
  orderColumn = "created_at"
) {
  router.get(path, async (req: Request, res: Response) => {
    try {
      const { data, error } = await db()
        .from(table)
        .select("*")
        .eq("user_id", req.userId!)
        .order(orderColumn, { ascending: false })
        .limit(200);

      if (error) throw error;

res.json({ data });
} catch (error) {
  console.error(`[SCOLAR DB ERROR] GET ${table}:`, error);

  res.status(500).json({
    error: "Could not retrieve records.",
    code: (error as any)?.code ?? "UNKNOWN"
  });
}
});

  router.post(path, async (req: Request, res: Response) => {
    const parsed = createSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        error: "Invalid request data.",
        details: parsed.error.flatten()
      });
    }

    try {
      const { data, error } = await db()
        .from(table)
        .insert({ ...(parsed.data as Record<string, unknown>), user_id: req.userId! })
        .select("*")
        .single();

      if (error) throw error;
      res.status(201).json({ data });
    } catch (error) {
      res.status(500).json({ error: "Could not create record." });
    }
  });

  router.patch(`${path}/:id`, async (req: Request, res: Response) => {
    const parsed = updateSchema.safeParse(req.body);

    if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
      return res.status(400).json({
        error: "Provide valid fields to update.",
        details: parsed.success ? undefined : parsed.error.flatten()
      });
    }

    try {
      const { data, error } = await db()
        .from(table)
        .update({ ...(parsed.data as Record<string, unknown>), updated_at: new Date().toISOString() })
        .eq("id", String(req.params.id))
        .eq("user_id", req.userId!)
        .select("*")
        .maybeSingle();

      if (error) throw error;
      if (!data) return res.status(404).json({ error: "Record not found." });

      res.json({ data });
    } catch (error) {
      res.status(500).json({ error: "Could not update record." });
    }
  });

  router.delete(`${path}/:id`, async (req: Request, res: Response) => {
    try {
      const { data, error } = await db()
        .from(table)
        .delete()
        .eq("id", String(req.params.id))
        .eq("user_id", req.userId!)
        .select("id")
        .maybeSingle();

      if (error) throw error;
      if (!data) return res.status(404).json({ error: "Record not found." });

      res.json({ success: true, id: data.id });
    } catch (error) {
      res.status(500).json({ error: "Could not delete record." });
    }
  });
}

registerCrud("/topics", "research_topics", topicCreate, topicUpdate);
registerCrud("/papers", "papers", paperCreate, paperUpdate, "discovered_at");
registerCrud("/notes", "research_notes", noteCreate, noteUpdate, "updated_at");
registerCrud("/assignments", "assignments", assignmentCreate, assignmentUpdate);
registerCrud("/deadlines", "deadlines", deadlineCreate, deadlineUpdate, "due_at");
registerCrud("/reading-tasks", "reading_tasks", readingTaskCreate, readingTaskUpdate, "scheduled_for");
registerCrud("/watched-sources", "watched_sources", watchedSourceCreate, watchedSourceUpdate);

router.get("/weekly-briefs", async (req, res) => {
  try {
    const { data, error } = await db()
      .from("weekly_briefs")
      .select("*")
      .eq("user_id", req.userId!)
      .order("week_start", { ascending: false })
      .limit(52);

    if (error) throw error;
    res.json({ data });
  } catch {
    res.status(500).json({ error: "Could not retrieve weekly briefs." });
  }
});

router.get("/notifications", async (req, res) => {
  try {
    const { data, error } = await db()
      .from("notifications")
      .select("*")
      .eq("user_id", req.userId!)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) throw error;
    res.json({ data });
  } catch {
    res.status(500).json({ error: "Could not retrieve notifications." });
  }
});

router.patch("/notifications/:id/read", async (req, res) => {
  try {
    const { data, error } = await db()
      .from("notifications")
      .update({ is_read: true })
      .eq("id", String(req.params.id))
      .eq("user_id", req.userId!)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) return res.status(404).json({ error: "Notification not found." });

    res.json({ data });
  } catch {
    res.status(500).json({ error: "Could not update notification." });
  }
});

export default router;

