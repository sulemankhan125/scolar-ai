
import { getSupabaseAdmin } from "../lib/supabase.js";
import {
  discoverPapers,
  searchWeb,
  extractWebPages,
  type ResearchPaper
} from "./researchProviders.js";
import { analyzePaper } from "./geminiResearch.js";

class RunCancelledError extends Error {
  constructor() {
    super("Research run was cancelled by the user.");
    this.name = "RunCancelledError";
  }
}

function paperKey(paper: ResearchPaper): string {
  if (paper.doi) return `doi:${paper.doi}`;
  if (paper.arxivId) return `arxiv:${paper.arxivId}`;
  return `title:${paper.title.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
}


async function mapConcurrent<T, R>(
  items: T[],
  concurrency: number,
  operation: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  let hasFailed = false;
  let firstError: unknown;

  async function worker() {
    while (!hasFailed) {
      const index = nextIndex++;

      if (index >= items.length) return;

      try {
        results[index] = await operation(items[index], index);
      } catch (error) {
        if (!hasFailed) {
          hasFailed = true;
          firstError = error;
        }
        return;
      }
    }
  }

  const workerCount = Math.min(
    Math.max(1, concurrency),
    items.length
  );

  await Promise.all(
    Array.from({ length: workerCount }, () => worker())
  );

  if (hasFailed) {
    throw firstError;
  }

  return results;
}


async function updateRun(
  runId: string,
  values: Record<string, unknown>
): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from("agent_runs")
    .update({
      ...values,
      heartbeat_at: new Date().toISOString()
    })
    .eq("id", runId);

  if (error) {
    throw new Error(`Could not update agent run: ${error.message}`);
  }
}

async function checkCancellation(runId: string): Promise<void> {
  const { data, error } = await getSupabaseAdmin()
    .from("agent_runs")
    .select("status")
    .eq("id", runId)
    .single();

  if (error) {
    throw new Error(`Could not check run status: ${error.message}`);
  }

  if (data.status === "cancel_requested" || data.status === "cancelled") {
    await updateRun(runId, {
      status: "cancelled",
      current_step: "Cancelled",
      completed_at: new Date().toISOString()
    });

    throw new RunCancelledError();
  }

  if (data.status !== "running") {
    throw new Error(`Research worker stopped: run status is ${data.status}.`);
  }

  await updateRun(runId, {
    heartbeat_at: new Date().toISOString()
  });
}
function startCancellationMonitor(
  runId: string,
  controller: AbortController
): () => void {
  let checking = false;

  const timer = setInterval(async () => {
    if (checking || controller.signal.aborted) return;

    checking = true;

    try {
      const { data, error } = await getSupabaseAdmin()
        .from("agent_runs")
        .select("status")
        .eq("id", runId)
        .single();

      if (error) {
        console.error("Cancellation monitor:", error.message);
        return;
      }

      if (
        data.status === "cancel_requested" ||
        data.status === "cancelled"
      ) {
        controller.abort();
      }
    } catch (error) {
      console.error("Cancellation monitor failed:", error);
    } finally {
      checking = false;
    }
  }, 1000);

  return () => clearInterval(timer);
}
async function recordAction<T>(
  runId: string,
  userId: string,
  step: string,
  toolName: string,
  inputSummary: string,
  operation: () => Promise<T>,
  describeOutput: (result: T) => string
): Promise<T> {
  const db = getSupabaseAdmin();
  const started = Date.now();

  const { data: action, error: insertError } = await db
    .from("agent_actions")
    .insert({
      run_id: runId,
      user_id: userId,
      step,
      tool_name: toolName,
      status: "started",
      input_summary: inputSummary
    })
    .select("id")
    .single();

  if (insertError || !action) {
    throw new Error(`Could not record agent action: ${insertError?.message}`);
  }

  try {
    await checkCancellation(runId);

    const result = await operation();

    const { error } = await db
      .from("agent_actions")
      .update({
        status: "completed",
        output_summary: describeOutput(result),
        duration_ms: Date.now() - started
      })
      .eq("id", action.id)
      .eq("user_id", userId);

    if (error) throw new Error(error.message);

    return result;
  } catch (error) {
    await db
      .from("agent_actions")
      .update({
        status: error instanceof RunCancelledError ? "cancelled" : "failed",
        output_summary: error instanceof Error ? error.message : "Unknown error",
        duration_ms: Date.now() - started
      })
      .eq("id", action.id)
      .eq("user_id", userId);

    throw error;
  }
}

async function savePaper(
  userId: string,
  topicId: string | null,
  paper: ResearchPaper,
  analysis?: {
    summary: string;
    keyFindings: string[];
    limitations: string[];
    relevanceScore: number;
  }
): Promise<string> {
  const db = getSupabaseAdmin();

  let lookup: any = db
    .from("papers")
    .select("id, topic_id")
    .eq("user_id", userId);

  if (paper.doi) {
    lookup = lookup.eq("doi", paper.doi);
  } else if (paper.arxivId) {
    lookup = lookup.eq("arxiv_id", paper.arxivId);
  } else {
    lookup = lookup.eq("title", paper.title);
  }

  const { data: existing, error: lookupError } = await lookup.maybeSingle();

  if (lookupError) {
    throw new Error(`Paper lookup failed: ${lookupError.message}`);
  }

  const values = {
    user_id: userId,
    topic_id: topicId ?? existing?.topic_id ?? null,
    title: paper.title,
    abstract: paper.abstract,
    doi: paper.doi,
    arxiv_id: paper.arxivId,
    authors: paper.authors,
    publication_date: paper.publicationDate,
    publication_year: paper.year,
    venue: paper.venue,
    source: paper.source,
    source_url: paper.sourceUrl,
    pdf_url: paper.pdfUrl,
    is_open_access: paper.isOpenAccess,
    updated_at: new Date().toISOString(),

    ...(analysis
      ? {
          ai_summary: analysis.summary,
          key_findings: analysis.keyFindings,
          limitations: analysis.limitations,
          relevance_score: analysis.relevanceScore
        }
      : existing
        ? {}
        : {
            ai_summary: null,
            key_findings: [],
            limitations: [],
            relevance_score: null
          })
  };

  const result = existing
    ? await db.from("papers")
        .update(values)
        .eq("id", existing.id)
        .eq("user_id", userId)
        .select("id")
        .single()
    : await db.from("papers")
        .insert(values)
        .select("id")
        .single();

  if (result.error || !result.data) {
    throw new Error(`Could not save paper: ${result.error?.message}`);
  }

  return result.data.id;
}


export async function startResearchRun(
  userId: string,
  query: string,
  topicId: string | null = null,
  onCreated?: (runId: string) => void,
  triggerType: "manual" | "scheduled" = "manual"
) {
  const db = getSupabaseAdmin();

  const { data: run, error: createError } = await db
    .from("agent_runs")
    .insert({
      user_id: userId,
      topic_id: topicId,
      trigger_type: triggerType,
      status: "queued",
      current_step: "Preparing research",
      checkpoint: {
        version: 1,
        phase: "queued",
        query,
        topicId
      }
    })
    .select("id")
    .single();

  if (createError || !run) {
    throw new Error(`Could not create research run: ${createError?.message}`);
  }

  const runId: string = run.id;
  onCreated?.(runId);

 const errors: string[] = [];

const cancellationController = new AbortController();
const stopCancellationMonitor = startCancellationMonitor(
  runId,
  cancellationController
);

  try {
    await updateRun(runId, {
      status: "running",
      current_step: "Discovering academic papers",
      progress: 5,
      started_at: new Date().toISOString(),
      checkpoint: {
        version: 1,
        phase: "discovery_started",
        query,
        topicId
      }
    });

    // 1. Discover academic papers.
    const discovery = await recordAction(
      runId,
      userId,
      "discover",
      "Crossref + OpenAlex + arXiv",
      query,
      () => discoverPapers(query),
      result => `Discovered ${result.papers.length} unique papers.`
    );

    errors.push(...discovery.sourceErrors);

    await updateRun(runId, {
      current_step: "Searching the web with Keenable",
      progress: 25,
      checkpoint: {
        version: 1,
        phase: "discovery_completed",
        query,
        topicId,
        papers: discovery.papers,
        sourceErrors: discovery.sourceErrors
      }
    });

    // 2. Web search.
    let webResults: Array<{
      title: string;
      url: string;
      snippet: string;
    }> = [];

    try {
      webResults = await recordAction(
        runId,
        userId,
        "web_search",
        "Keenable Search",
        query,
        () => searchWeb(query),
        result => `Found ${result.length} web results.`
      );
    } catch (error) {
      if (error instanceof RunCancelledError) throw error;

      errors.push(
        `Keenable search: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }

    await updateRun(runId, {
      checkpoint: {
        version: 1,
        phase: "web_search_completed",
        query,
        topicId,
        papers: discovery.papers,
        webResults,
        sourceErrors: discovery.sourceErrors,
        errors
      }
    });

    // 3. Extract source pages.
    await updateRun(runId, {
      current_step: "Extracting web-page evidence",
      progress: 35
    });

    const paperUrls = discovery.papers
      .slice(0, 3)
      .map(paper => paper.sourceUrl)
      .filter((url): url is string => Boolean(url));

    const urls = [...new Set([
      ...paperUrls,
      ...webResults.slice(0, 2).map(result => result.url)
    ])].slice(0, 5);

    let extractedPages: Awaited<ReturnType<typeof extractWebPages>> = [];

    if (urls.length) {
      try {
        extractedPages = await recordAction(
          runId,
          userId,
          "extract_pages",
          "Keenable Page Extraction",
          `Extracting ${urls.length} source pages`,
          () => extractWebPages(urls),
          pages => {
            const successful = pages.filter(
              page => page.content.length > 0
            ).length;

            const failed = pages.length - successful;

            const hiddenContentWarnings = pages.filter(
              page => page.removedHiddenContent
            ).length;

            const invisibleCharacterWarnings = pages.filter(
              page => page.removedInvisibleCharacters
            ).length;

            return `Fetched ${successful} pages with content; ${failed} extraction failures; ${hiddenContentWarnings} pages had hidden content removed; ${invisibleCharacterWarnings} pages had invisible characters removed.`;
          }
        );

        for (const page of extractedPages) {
          if (page.error) {
            errors.push(`Page extraction (${page.url}): ${page.error}`);
          }
        }
      } catch (error) {
        if (error instanceof RunCancelledError) throw error;

        errors.push(
          `Keenable extraction: ${
            error instanceof Error ? error.message : "Unknown error"
          }`
        );
      }
    }

    await updateRun(runId, {
      checkpoint: {
        version: 1,
        phase: "extraction_completed",
        query,
        topicId,
        papers: discovery.papers,
        webResults,
        extractedPages,
        sourceErrors: discovery.sourceErrors,
        errors
      }
    });

    // 4. Analyse discovered papers with bounded concurrency.
    const candidates = discovery.papers;

    const analyses = new Map<string, {
      summary: string;
      keyFindings: string[];
      limitations: string[];
      relevanceScore: number;
    }>();

    let completedAnalyses = 0;
    let progressQueue: Promise<void> = Promise.resolve();

    await updateRun(runId, {
      current_step: `Analysing ${candidates.length} papers with Gemini`,
      progress: 45
    });

    await mapConcurrent(candidates, 3, async paper => {
      await checkCancellation(runId);

      try {
  const analysis = await recordAction(
    runId,
    userId,
    "analyse_paper",
    "Google Gemini",
    paper.title.slice(0, 180),
    () => {
      const sourceText = paper.sourceUrl
        ? extractedPages.find(page => {
            try {
              return (
                new URL(page.requestedUrl).href ===
                  new URL(paper.sourceUrl!).href ||
                new URL(page.url).href ===
                  new URL(paper.sourceUrl!).href
              );
            } catch {
              return page.url === paper.sourceUrl;
            }
          })?.content
        : undefined;

      return analyzePaper(
        paper,
        query,
        sourceText,
        cancellationController.signal
      );
    },
    result =>
      `Analysis complete. Relevance: ${result.relevanceScore}/100.`
  );

  analyses.set(paperKey(paper), {
    summary: analysis.summary,
    keyFindings: analysis.keyFindings,
    limitations: analysis.limitations,
    relevanceScore: analysis.relevanceScore
  });
} catch (error) {
  if (
    error instanceof RunCancelledError ||
    cancellationController.signal.aborted
  ) {
    throw new RunCancelledError();
  }

  errors.push(
    `Gemini analysis for "${paper.title}": ${
      error instanceof Error ? error.message : "Unknown error"
    }`
  );
}

completedAnalyses++;

const analysisCount = completedAnalyses;

const progress = 45 + Math.round(
  (analysisCount / Math.max(candidates.length, 1)) * 35
);
      progressQueue = progressQueue.then(async () => {
        await updateRun(runId, {
          current_step: `Analysing papers: ${analysisCount}/${candidates.length}`,
          progress,
          checkpoint: {
            version: 1,
            phase: "analysis_in_progress",
            query,
            topicId,
            papers: discovery.papers,
            webResults,
            extractedPages,
            analyses: Object.fromEntries(analyses),
            completedAnalyses: analysisCount,
            totalAnalyses: candidates.length,
            sourceErrors: discovery.sourceErrors,
            errors
          }
        });
      });

      await progressQueue;
    });

    await checkCancellation(runId);

    // 5. Save discovered papers.
    await updateRun(runId, {
      current_step: "Saving papers to your library",
      progress: 85,
      checkpoint: {
        version: 1,
        phase: "saving_library",
        query,
        topicId,
        papers: discovery.papers,
        webResults,
        extractedPages,
        analyses: Object.fromEntries(analyses),
        completedAnalyses,
        sourceErrors: discovery.sourceErrors,
        errors
      }
    });

    const saveResult = await recordAction(
      runId,
      userId,
      "persist_library",
      "Supabase Database",
      `Saving ${discovery.papers.length} discovered papers`,
      async () => {
        const ids: string[] = [];

        const saveOutcomes = await mapConcurrent(
          discovery.papers,
          5,
          async paper => {
            await checkCancellation(runId);

            try {
              const id = await savePaper(
                userId,
                topicId,
                paper,
                analyses.get(paperKey(paper))
              );

              return { id };
            } catch (error) {
              if (error instanceof RunCancelledError) throw error;

              return {
                error: `Saving "${paper.title}": ${
                  error instanceof Error ? error.message : "Unknown error"
                }`
              };
            }
          }
        );

        for (const outcome of saveOutcomes) {
          if ("id" in outcome && outcome.id) {
            ids.push(outcome.id);
          } else if (
            "error" in outcome &&
            typeof outcome.error === "string"
          ) {
            errors.push(outcome.error);
          }
        }

        return {
          ids,
          failures: saveOutcomes.length - ids.length
        };
      },
      result =>
        `Saved or updated ${result.ids.length} papers. ${result.failures} save failures.`
    );

    await updateRun(runId, {
      checkpoint: {
        version: 1,
        phase: "saving_completed",
        query,
        topicId,
        papers: discovery.papers,
        webResults,
        analyses: Object.fromEntries(analyses),
        savedPaperIds: saveResult.ids,
        completedAnalyses,
        sourceErrors: discovery.sourceErrors,
        errors
      }
    });

    // 6. Report actual results.
    const summary =
      `Research completed. ${discovery.papers.length} papers discovered, ` +
      `${saveResult.ids.length} saved, ${analyses.size} analysed, ` +
      `${webResults.length} web results found. ` +
      `${errors.length} provider, analysis or saving issue(s).`;

    await updateRun(runId, {
      status: "completed",
      current_step: errors.length
        ? "Completed with some issues"
        : "Research completed",
      progress: 100,
      summary,
      error_message: errors.length
        ? errors.join("\n").slice(0, 5000)
        : null,
      completed_at: new Date().toISOString(),
      checkpoint: {
        version: 1,
        phase: "completed",
        query,
        topicId,
        discovered: discovery.papers.length,
        saved: saveResult.ids.length,
        analysed: analyses.size,
        webResults: webResults.length,
        savedPaperIds: saveResult.ids,
        errors
      }
    });

    await db.from("audit_logs").insert({
      user_id: userId,
      run_id: runId,
      event_type: "research_run_completed",
      details: {
        discovered: discovery.papers.length,
        saved: saveResult.ids.length,
        analysed: analyses.size,
        webResults: webResults.length,
        errors
      }
    });

    return {
      runId,
      status: "completed",
      summary,
      discovered: discovery.papers.length,
      saved: saveResult.ids.length,
      analysed: analyses.size,
      webResults: webResults.length,
      errors
    };
  } catch (error) {
    const cancelled =
      error instanceof RunCancelledError ||
      cancellationController.signal.aborted;

    await updateRun(runId, {
      status: cancelled ? "cancelled" : "failed",
      current_step: cancelled ? "Cancelled" : "Run failed",
      error_message: error instanceof Error
        ? error.message
        : "Unknown agent error",
      completed_at: new Date().toISOString(),
      checkpoint: {
        version: 1,
        phase: cancelled ? "cancelled" : "failed",
        query,
        topicId,
        errors,
        failureMessage: error instanceof Error
          ? error.message
          : "Unknown agent error"
      }
    });

    await db.from("audit_logs").insert({
      user_id: userId,
      run_id: runId,
      event_type: cancelled
        ? "research_run_cancelled"
        : "research_run_failed",
      details: {
        message: error instanceof Error
          ? error.message
          : "Unknown error"
      }
    });

    throw error;
  } finally {
    stopCancellationMonitor();
  }
}
