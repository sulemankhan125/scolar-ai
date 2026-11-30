import { Router } from "express";
import { getSupabaseAdmin } from "../lib/supabase.js";
import { requireAuth } from "../middleware/auth.js";
import { createWeeklyBrief } from "../services/geminiResearch.js";

const router = Router();
router.use(requireAuth);

router.post("/generate", async (req, res) => {
  let stage = "initialization";

  try {
    const supabase = getSupabaseAdmin() as any;
    const userId = req.userId!;

    stage = "loading research topics";

    const { data: topics, error: topicError } = await supabase
      .from("research_topics")
      .select("name, search_query, keywords")
      .eq("user_id", userId)
      .eq("is_active", true);

    if (topicError) throw topicError;

    const researchGoal = (topics ?? [])
      .map((topic: any) =>
        `${topic.name}: ${topic.search_query ?? ""}. Keywords: ${
          Array.isArray(topic.keywords) ? topic.keywords.join(", ") : ""
        }`
      )
      .join("\n");

    const now = new Date();
    const weekStartDate = new Date(Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate()
    ));

    const day = weekStartDate.getUTCDay();
    weekStartDate.setUTCDate(
      weekStartDate.getUTCDate() - ((day + 6) % 7)
    );

    const weekEndDate = new Date(weekStartDate);
    weekEndDate.setUTCDate(weekEndDate.getUTCDate() + 6);

    const weekStart = weekStartDate.toISOString().slice(0, 10);
    const weekEnd = weekEndDate.toISOString().slice(0, 10);

    stage = "loading weekly research papers";

    const { data: papers, error: paperError } = await supabase
      .from("papers")
      .select(
        "title, abstract, authors, publication_date, venue, ai_summary, key_findings, source, source_url, pdf_url, relevance_score, discovered_at"
      )
      .eq("user_id", userId)
      .gte("discovered_at", `${weekStart}T00:00:00.000Z`)
      .lte("discovered_at", `${weekEnd}T23:59:59.999Z`)
      .order("relevance_score", { ascending: false })
      .limit(40);

    if (paperError) throw paperError;

    if (!papers?.length) {
      return res.status(400).json({
        error: "No research papers found for this week. Run a literature search first."
      });
    }

    stage = "preparing Gemini evidence";

    const geminiPapers = papers.map((paper: any) => {
      const parsedYear = paper.publication_date
        ? new Date(paper.publication_date).getUTCFullYear()
        : null;

      const year =
        parsedYear && Number.isFinite(parsedYear) ? parsedYear : null;

      const keyFindings = Array.isArray(paper.key_findings)
        ? paper.key_findings
        : typeof paper.key_findings === "string"
          ? [paper.key_findings]
          : [];

      return {
        title: String(paper.title ?? "Untitled paper"),
        year,
        summary: String(
          paper.ai_summary || paper.abstract || "No summary available."
        ),
        relevanceScore: Number(paper.relevance_score ?? 0),
        keyFindings
      };
    });

    stage = "generating brief with Gemini";

    const brief = await createWeeklyBrief(
      researchGoal || "General academic research updates",
      geminiPapers
    );

    stage = "saving weekly brief";

    const { data, error } = await supabase
      .from("weekly_briefs")
      .upsert(
        {
          user_id: userId,
          week_start: weekStart,
          week_end: weekEnd,
          title: `Weekly Research Brief — ${weekStart}`,
          content: brief
        },
        { onConflict: "user_id,week_start" }
      )
      .select("*")
      .single();

    if (error) throw error;

    stage = "creating notification";

    const { error: notificationError } = await supabase
      .from("notifications")
      .insert({
        user_id: userId,
        title: "Weekly reading brief ready",
        message: `Your research brief for ${weekStart} to ${weekEnd} has been generated.`,
        notification_type: "weekly_brief"
      });

    if (notificationError) {
      console.error(
        "Weekly brief notification failed:",
        notificationError
      );
    }

    console.info("Weekly brief generated successfully:", {
      userId,
      weekStart,
      paperCount: papers.length
    });

    return res.status(201).json({ success: true, data });
  } catch (error) {
    console.error("Weekly brief generation failed at stage:", stage);
    console.error(error);

    return res.status(500).json({
      error: "Weekly brief generation failed.",
      stage
    });
  }
});

export default router;
