import { Router } from "express";
import { getSupabaseAdmin } from "../lib/supabase.js";
import { requireAuth } from "../middleware/auth.js";
import { createWeeklyBrief } from "../services/geminiResearch.js";

const router = Router();
router.use(requireAuth);

router.post("/generate", async (req, res) => {
  try {
    const supabase = getSupabaseAdmin() as any;
    const userId = req.userId!;

    const { data: topics, error: topicError } = await supabase
      .from("research_topics")
      .select("name, search_query, keywords")
      .eq("user_id", userId)
      .eq("is_active", true);

    if (topicError) throw topicError;

    const researchGoal = (topics ?? [])
      .map((topic: any) => `${topic.name}: ${topic.search_query}. Keywords: ${(topic.keywords ?? []).join(", ")}`)
      .join("\n");

    const now = new Date();
    const weekStartDate = new Date(Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate()
    ));

    const day = weekStartDate.getUTCDay();
    weekStartDate.setUTCDate(weekStartDate.getUTCDate() - ((day + 6) % 7));

    const weekEndDate = new Date(weekStartDate);
    weekEndDate.setUTCDate(weekEndDate.getUTCDate() + 6);

    const weekStart = weekStartDate.toISOString().slice(0, 10);
    const weekEnd = weekEndDate.toISOString().slice(0, 10);

    const { data: papers, error: paperError } = await supabase
      .from("papers")
      .select("title, abstract, authors, publication_date, venue, ai_summary, key_findings, limitations, source, source_url, pdf_url, relevance_score")
      .eq("user_id", userId)
      .gte("discovered_at", `${weekStart}T00:00:00.000Z`)
      .lte("discovered_at", `${weekEnd}T23:59:59.999Z`)
      .order("relevance_score", { ascending: false })
      .limit(40);

    if (paperError) throw paperError;

    // A quiet current week should not make the Reading Brief unusable.
    // Fall back to the user's most recently discovered library papers.
    let sourcePapers = papers ?? [];
    let usedFallbackLibrary = false;

    if (sourcePapers.length === 0) {
      const { data: recentPapers, error: recentError } = await supabase
        .from("papers")
        .select("title, abstract, authors, publication_date, venue, ai_summary, key_findings, limitations, source, source_url, pdf_url, relevance_score")
        .eq("user_id", userId)
        .order("discovered_at", { ascending: false })
        .limit(40);

      if (recentError) throw recentError;
      sourcePapers = recentPapers ?? [];
      usedFallbackLibrary = sourcePapers.length > 0;
    }

    if (sourcePapers.length === 0) {
      return res.status(400).json({
        error: "Your research library is empty. Run a literature search and save papers before generating a reading brief."
      });
    }

    const brief = await createWeeklyBrief(
      researchGoal || "General academic research updates",
      sourcePapers
    );

    if (usedFallbackLibrary && brief && typeof brief === "object") {
      (brief as Record<string, unknown>).sourceNote =
        "No papers were discovered this week. This brief uses your most recently saved library papers.";
    }

    const { data, error } = await supabase
      .from("weekly_briefs")
      .upsert({
        user_id: userId,
        week_start: weekStart,
        week_end: weekEnd,
        title: `Weekly Research Brief — ${weekStart}`,
        content: brief
      }, { onConflict: "user_id,week_start" })
      .select("*")
      .single();

    if (error) throw error;

    await supabase.from("notifications").insert({
      user_id: userId,
      title: "Weekly reading brief ready",
      message: `Your research brief for ${weekStart} to ${weekEnd} has been generated.`,
      notification_type: "weekly_brief"
    });

    res.status(201).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Weekly brief generation failed:", message);
    res.status(500).json({ error: "Weekly brief generation failed. Check Gemini configuration and server logs." });
  }
});

export default router;
