import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity, AlertCircle, CheckCircle2, Clock3, LoaderCircle,
  PauseCircle, RefreshCw, ShieldCheck, XCircle
} from "lucide-react";
import { api } from "../lib/api";
import "./AgentActivity.css";

type ResearchRun = {
  id: string;
  topic_id?: string | null;
  trigger_type?: string;
  status: string;
  current_step?: string | null;
  progress?: number | null;
  summary?: string | null;
  error_message?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  created_at: string;
};

type AgentAction = {
  id: string;
  step: string;
  tool_name?: string | null;
  status: string;
  input_summary?: unknown;
  output_summary?: unknown;
  evidence?: unknown;
  duration_ms?: number | null;
  created_at: string;
};

const activeStatuses = ["queued", "running", "cancel_requested"];

function formatDate(value?: string | null) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not available"
    : date.toLocaleString();
}

function readable(value: unknown) {
  if (value == null) return "";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function statusIcon(status: string) {
  if (status === "completed") return <CheckCircle2 size={17} />;
  if (status === "failed") return <XCircle size={17} />;
  if (status === "cancelled" || status === "cancel_requested") return <PauseCircle size={17} />;
  if (activeStatuses.includes(status)) return <LoaderCircle size={17} className="aa-spin" />;
  return <Clock3 size={17} />;
}

export default function AgentActivity() {
  const [runs, setRuns] = useState<ResearchRun[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [actions, setActions] = useState<AgentAction[]>([]);
  const [selectedRun, setSelectedRun] = useState<ResearchRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadRuns = useCallback(async (quiet = false) => {
    if (!quiet) setRefreshing(true);
    try {
      const result = await api<{ runs: ResearchRun[] }>("/research-runs");
      const nextRuns = result.runs ?? [];
      setRuns(nextRuns);

      setSelectedId(current => {
        if (current && nextRuns.some(run => run.id === current)) return current;
        return nextRuns[0]?.id ?? "";
      });

      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load research activity.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const detailRequest = useRef(0);

  const loadDetail = useCallback(async (runId: string, quiet = false) => {
    const requestId = ++detailRequest.current;

    if (!runId) {
      setSelectedRun(null);
      setActions([]);
      setDetailLoading(false);
      return;
    }

    if (!quiet) {
      setDetailLoading(true);
      setSelectedRun(null);
    }

    try {
      const result = await api<{ run: ResearchRun; actions: AgentAction[] }>(
        `/research-runs/${runId}`
      );

      if (requestId !== detailRequest.current) return;

      setSelectedRun(result.run);
      setActions(result.actions ?? []);
      setError("");
    } catch (err) {
      if (requestId === detailRequest.current) {
        setError(err instanceof Error ? err.message : "Could not load run details.");
      }
    } finally {
      if (requestId === detailRequest.current) {
        setDetailLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  useEffect(() => {
    if (!selectedId) {
      setSelectedRun(null);
      setActions([]);
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  useEffect(() => {
    const hasActiveRun = runs.some(run => activeStatuses.includes(run.status));
    if (!hasActiveRun) return;

    const timer = window.setInterval(() => {
      void loadRuns(true);
      if (selectedId) void loadDetail(selectedId, true);
    }, 4000);

    return () => window.clearInterval(timer);
  }, [runs, selectedId, loadRuns, loadDetail]);

  async function cancelRun() {
    if (!selectedRun || !activeStatuses.includes(selectedRun.status)) return;

    setCancelling(true);
    setError("");

    try {
      await api(`/research-runs/${selectedRun.id}/cancel`, { method: "POST" });
      await loadRuns(true);
      await loadDetail(selectedRun.id, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not request cancellation.");
    } finally {
      setCancelling(false);
    }
  }

  const activeCount = runs.filter(run => activeStatuses.includes(run.status)).length;
  const partialCount = runs.filter(run => run.status === "completed" && Boolean(run.error_message)).length;
  const hasProgress =
    selectedRun?.progress != null &&
    Number.isFinite(Number(selectedRun.progress));

  const progress = hasProgress
    ? Math.max(0, Math.min(100, Number(selectedRun?.progress)))
    : 0;
  const selectedHasIssues = selectedRun?.status === "completed" && Boolean(selectedRun.error_message);

  return (
    <section className="aa-page">
      <div className="aa-heading">
        <div>
          <span className="eyebrow">TRANSPARENT, ACCOUNTABLE RESEARCH</span>
          <h1>Agent Activity</h1>
          <p>Follow research runs, inspect agent actions and review their outcomes.</p>
        </div>
        <button className="aa-refresh" onClick={() => void loadRuns()} disabled={refreshing}>
          {refreshing ? <LoaderCircle size={16} className="aa-spin" /> : <RefreshCw size={16} />}
          Refresh
        </button>
      </div>

      {error && (
        <div className="aa-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      <div className="aa-summary">
        <div><span>All research runs</span><strong>{runs.length}</strong></div>
        <div><span>Currently active</span><strong>{activeCount}</strong></div>
        <div><span>Completed cleanly</span><strong>{runs.filter(run => run.status === "completed" && !run.error_message).length}</strong></div>
        <div><span>Completed with issues</span><strong>{partialCount}</strong></div>
        <div><span>Failed</span><strong>{runs.filter(run => run.status === "failed").length}</strong></div>
      </div>

      <div className="aa-layout">
        <section className="aa-panel aa-run-panel">
          <div className="aa-panel-heading">
            <div><h2>Research history</h2><p>Your saved research sessions</p></div>
            <Activity size={19} />
          </div>

          {loading ? (
            <div className="aa-state"><LoaderCircle className="aa-spin" size={22} />Loading research runs...</div>
          ) : runs.length === 0 ? (
            <div className="aa-empty">
              <div className="aa-empty-icon"><Activity size={23} /></div>
              <h3>No research runs yet</h3>
              <p>Start a research question from your Overview. Your actual runs will appear here.</p>
            </div>
          ) : (
            <div className="aa-run-list">
              {runs.map(run => (
                <button
                  key={run.id}
                  className={`aa-run-item ${selectedId === run.id ? "selected" : ""}`}
                  onClick={() => setSelectedId(run.id)}
                >
                  <span className={`aa-status-icon ${run.status}`}>{statusIcon(run.status)}</span>
                  <span className="aa-run-copy">
                    <strong>{run.current_step || run.trigger_type || "Research session"}</strong>
                    <small>{formatDate(run.created_at)}</small>
                    <span className={`aa-status-text ${run.status}`}>{run.status.replaceAll("_", " ")}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="aa-panel aa-detail-panel">
          {!selectedId ? (
            <div className="aa-empty">
              <div className="aa-empty-icon"><ShieldCheck size={23} /></div>
              <h3>Your research activity will appear here</h3>
              <p>Select a research run to inspect its progress and recorded actions.</p>
            </div>
          ) : detailLoading && !selectedRun ? (
            <div className="aa-state"><LoaderCircle className="aa-spin" size={22} />Loading run details...</div>
          ) : selectedRun ? (
            <>
              <div className="aa-panel-heading">
                <div><h2>Run details</h2><p>Run ID: {selectedRun.id}</p></div>
                <span className={`aa-status-pill ${selectedHasIssues ? "partial" : selectedRun.status}`}>{selectedHasIssues ? "completed with issues" : selectedRun.status.replaceAll("_", " ")}</span>
              </div>

              <div className="aa-progress-block">
                <div className="aa-progress-label"><strong>{selectedRun.current_step || "Research progress"}</strong><span>{progress}%</span></div>
                <div className="aa-progress-track"><div style={{ width: `${progress}%` }} /></div>
                <small>Overall run progress across discovery, analysis and saving. The step title above shows the current paper count.</small>
              </div>

              {selectedHasIssues && (
                <div className="aa-warning" role="status">
                  <AlertCircle size={17} />
                  <div><strong>Research completed with issues</strong><p>Some provider, Gemini analysis or saving steps failed. Review the issue details below; only successful analyses were saved.</p></div>
                </div>
              )}

              {selectedRun.summary && (
                <div className="aa-result-block">
                  <h3>Research summary</h3>
                  <p>{selectedRun.summary}</p>
                </div>
              )}

              {selectedRun.error_message && (
                <div className={`aa-error aa-run-error ${selectedHasIssues ? "aa-issue-details" : ""}`}><AlertCircle size={17} /><div><strong>{selectedHasIssues ? "Reported issues" : "Run error"}</strong><pre>{selectedRun.error_message}</pre></div></div>
              )}

              <div className="aa-metadata">
                <div><span>Created</span><strong>{formatDate(selectedRun.created_at)}</strong></div>
                <div><span>Started</span><strong>{formatDate(selectedRun.started_at)}</strong></div>
                <div><span>Completed</span><strong>{formatDate(selectedRun.completed_at)}</strong></div>
              </div>

              {activeStatuses.includes(selectedRun.status) && (
                <button className="aa-cancel" onClick={cancelRun} disabled={cancelling || selectedRun.status === "cancel_requested"}>
                  {cancelling ? <LoaderCircle size={16} className="aa-spin" /> : <PauseCircle size={16} />}
                  {selectedRun.status === "cancel_requested" ? "Cancellation requested" : "Stop research run"}
                </button>
              )}

              <div className="aa-actions-heading">
                <div><h3>Agent action history</h3><p>Recorded steps and tool activity for this run</p></div>
                <span>{actions.length} actions</span>
              </div>

              {actions.length === 0 ? (
                <div className="aa-no-actions">
                  {detailLoading ? "Refreshing action history..." : "No actions have been recorded for this run yet."}
                </div>
              ) : (
                <div className="aa-action-list">
                  {actions.map((action, index) => (
                    <article className="aa-action" key={action.id}>
                      <div className="aa-action-marker">{index + 1}</div>
                      <div className="aa-action-content">
                        <div className="aa-action-top">
                          <strong>{action.step}</strong>
                          <span className={`aa-status-text ${action.status}`}>{action.status}</span>
                        </div>
                        {action.tool_name && <small>Tool: {action.tool_name}</small>}
                        {action.input_summary != null && <details><summary>Input details</summary><pre>{readable(action.input_summary)}</pre></details>}
                        {action.output_summary != null && <details><summary>Output details</summary><pre>{readable(action.output_summary)}</pre></details>}
                        {action.evidence != null && <details><summary>Evidence</summary><pre>{readable(action.evidence)}</pre></details>}
                        <small>{formatDate(action.created_at)}{action.duration_ms != null ? ` · ${action.duration_ms} ms` : ""}</small>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="aa-state">Run details are not available.</div>
          )}
        </section>
      </div>
    </section>
  );
}
