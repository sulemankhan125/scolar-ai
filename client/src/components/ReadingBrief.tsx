
import { useCallback, useEffect, useState } from "react";
import {
  BookOpen, CalendarDays, CheckCircle2, FileText,
  Lightbulb, LoaderCircle, RefreshCw, Sparkles,
  Target, TrendingUp
} from "lucide-react";
import { api } from "../lib/api";
import "./ReadingBrief.css";

type BriefContent = {
  overview?: string;
  sourceNote?: string;
  importantDevelopments?: string[];
  recommendedReading?: { title: string; reason: string }[];
  researchGaps?: string[];
  nextSteps?: string[];
};

type WeeklyBrief = {
  id: string;
  title: string;
  week_start: string;
  week_end: string;
  generated_at: string;
  content: BriefContent;
};

export default function ReadingBrief() {
  const [briefs, setBriefs] = useState<WeeklyBrief[]>([]);
  const [selected, setSelected] = useState<WeeklyBrief | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadBriefs = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await api<{ data: WeeklyBrief[] }>("/weekly-briefs");
      const items = result.data ?? [];
      setBriefs(items);
      setSelected(current => {
        if (current) {
          return items.find(item => item.id === current.id) ?? items[0] ?? null;
        }
        return items[0] ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load reading briefs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBriefs();
  }, [loadBriefs]);

  async function generateBrief() {
    setGenerating(true);
    setError("");
    setNotice("");

    try {
      const result = await api<{ success: boolean; data: WeeklyBrief }>(
        "/weekly-briefs/generate",
        { method: "POST" }
      );

      setNotice("Your weekly reading brief has been generated.");
      await loadBriefs();
      if (result.data) setSelected(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate the weekly brief.");
    } finally {
      setGenerating(false);
    }
  }

  const content = selected?.content;

  return (
    <div className="rb-page">
      <header className="rb-header">
        <div>
          <span className="rb-eyebrow"><Sparkles size={14} /> YOUR RESEARCH INTELLIGENCE</span>
          <h1>Reading Brief</h1>
          <p>Your weekly research developments, recommended reading and next steps.</p>
        </div>
        <div className="rb-actions">
          <button className="rb-secondary" onClick={() => void loadBriefs()} disabled={loading}>
            <RefreshCw size={16} /> Refresh
          </button>
          <button className="rb-primary" onClick={() => void generateBrief()} disabled={generating || loading}>
            {generating ? <LoaderCircle className="rb-spin" size={17} /> : <Sparkles size={17} />}
            {generating ? "Generating..." : "Generate brief"}
          </button>
        </div>
      </header>

      {error && <div className="rb-alert rb-error">{error}</div>}
      {notice && <div className="rb-alert rb-success"><CheckCircle2 size={17} /> {notice}</div>}

      <div className="rb-layout">
        <aside className="rb-history">
          <div className="rb-history-heading">
            <span>BRIEF HISTORY</span>
            <strong>{briefs.length}</strong>
          </div>

          {loading ? (
            <div className="rb-loading"><LoaderCircle className="rb-spin" /> Loading briefs...</div>
          ) : briefs.length ? (
            briefs.map(brief => (
              <button
                key={brief.id}
                className={`rb-history-item ${selected?.id === brief.id ? "active" : ""}`}
                onClick={() => setSelected(brief)}
              >
                <FileText size={18} />
                <span>
                  <strong>{brief.title}</strong>
                  <small>{brief.week_start} — {brief.week_end}</small>
                </span>
              </button>
            ))
          ) : (
            <div className="rb-empty-history">
              <BookOpen size={22} />
              <p>No briefs generated yet.</p>
            </div>
          )}
        </aside>

        <main className="rb-content">
          {loading && !selected ? (
            <div className="rb-empty"><LoaderCircle className="rb-spin" /><p>Loading your research...</p></div>
          ) : !selected ? (
            <div className="rb-empty">
              <div className="rb-empty-icon"><BookOpen size={28} /></div>
              <h2>Your weekly brief starts here</h2>
              <p>Generate a brief from your papers discovered this week. SCOLAR AI will organize developments, reading recommendations, research gaps and next steps.</p>
              <button className="rb-primary" onClick={() => void generateBrief()} disabled={generating}>
                <Sparkles size={17} /> Generate first brief
              </button>
            </div>
          ) : (
            <>
              <div className="rb-document-header">
                <div>
                  <span className="rb-document-label"><CalendarDays size={14} /> WEEKLY RESEARCH REPORT</span>
                  <h2>{selected.title}</h2>
                  <p>{selected.week_start} — {selected.week_end}</p>
                </div>
                <span className="rb-generated">Generated {new Date(selected.generated_at).toLocaleDateString()}</span>
              </div>

              {content?.sourceNote && (
                <div className="rb-alert rb-info"><BookOpen size={16} /> {content.sourceNote}</div>
              )}

              <section className="rb-section rb-overview">
                <div className="rb-section-title"><TrendingUp size={19} /><h3>Weekly overview</h3></div>
                <p>{content?.overview || "No overview was provided in this brief."}</p>
              </section>

              <section className="rb-section">
                <div className="rb-section-title"><Sparkles size={19} /><h3>Important developments</h3></div>
                {content?.importantDevelopments?.length ? (
                  <ul className="rb-list">
                    {content.importantDevelopments.map((item, i) => <li key={i}>{item}</li>)}
                  </ul>
                ) : <p className="rb-muted">No developments listed.</p>}
              </section>

              <section className="rb-section">
                <div className="rb-section-title"><BookOpen size={19} /><h3>Recommended reading</h3></div>
                {content?.recommendedReading?.length ? (
                  <div className="rb-reading-list">
                    {content.recommendedReading.map((item, i) => (
                      <article key={i}>
                        <span className="rb-reading-number">{String(i + 1).padStart(2, "0")}</span>
                        <div><strong>{item.title}</strong><p>{item.reason}</p></div>
                      </article>
                    ))}
                  </div>
                ) : <p className="rb-muted">No reading recommendations listed.</p>}
              </section>

              <section className="rb-section">
                <div className="rb-section-title"><Target size={19} /><h3>Research gaps</h3></div>
                {content?.researchGaps?.length ? (
                  <ul className="rb-list">{content.researchGaps.map((item, i) => <li key={i}>{item}</li>)}</ul>
                ) : <p className="rb-muted">No research gaps listed.</p>}
              </section>

              <section className="rb-section">
                <div className="rb-section-title"><Lightbulb size={19} /><h3>Suggested next steps</h3></div>
                {content?.nextSteps?.length ? (
                  <ul className="rb-list rb-next-steps">
                    {content.nextSteps.map((item, i) => <li key={i}>{item}</li>)}
                  </ul>
                ) : <p className="rb-muted">No next steps listed.</p>}
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
