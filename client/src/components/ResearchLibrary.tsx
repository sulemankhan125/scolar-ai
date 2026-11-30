import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle, BookOpen, CheckCircle2, ExternalLink, FileText,
  LoaderCircle, Copy, RefreshCw, Search, Trash2, X
} from "lucide-react";
import { api } from "../lib/api";
import "./ResearchLibrary.css";

type Paper = {
  id: string;
  title: string;
  abstract?: string | null;
  authors?: string[];
  publication_date?: string | null;
  publication_year?: number | null;
  source?: string;
  venue?: string | null;
  doi?: string | null;
  source_url?: string | null;
  pdf_url?: string | null;
  ai_summary?: string | null;
  key_findings?: string[];
  limitations?: string[];
  relevance_score?: number | null;
  status: "discovered" | "saved" | "reading" | "read" | "archived";
  created_at?: string;
};

const statuses = ["all", "discovered", "saved", "reading", "read", "archived"];

function formatCitation(paper: Paper) {
  const year = paper.publication_year ??
    (paper.publication_date ? new Date(paper.publication_date).getFullYear() : "n.d.");
  const authors = paper.authors?.join(", ") || "Authors unavailable";
  const doi = paper.doi
    ? `https://doi.org/${paper.doi.replace(/^https?:\/\/doi.org\//i, "")}`
    : paper.source_url || "";

  return `${authors} (${year}). ${paper.title}. ${paper.venue || ""} ${doi}`.trim();
}

function formatDate(value?: string | null) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString();
}

export default function ResearchLibrary() {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<Paper | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [updating, setUpdating] = useState("");
  const [deleting, setDeleting] = useState("");

  const loadPapers = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);

    try {
      const result = await api<{ data: Paper[] }>("/papers");
      setPapers(result.data ?? []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your research library.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadPapers();
  }, [loadPapers]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();

    return papers.filter(paper => {
      const matchesStatus = filter === "all" || paper.status === filter;
      const matchesSearch = !term || [
        paper.title,
        paper.abstract,
        paper.source,
        paper.venue,
        ...(paper.authors ?? [])
      ].filter(Boolean).join(" ").toLowerCase().includes(term);

      return matchesStatus && matchesSearch;
    });
  }, [papers, search, filter]);

  async function updateStatus(paper: Paper, status: Paper["status"]) {
    setUpdating(paper.id);
    setError("");
    setMessage("");

    try {
      const result = await api<{ data: Paper }>(`/papers/${paper.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });

      const updated = result.data;
      setPapers(items => items.map(item => item.id === paper.id ? updated : item));
      setSelected(current => current?.id === paper.id ? updated : current);
      setMessage("Paper status updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update paper.");
    } finally {
      setUpdating("");
    }
  }

  async function copyCitation(paper: Paper) {
    try {
      await navigator.clipboard.writeText(formatCitation(paper));
      setError("");
      setMessage("Citation copied to clipboard.");
    } catch {
      setError("Could not copy citation. Please check clipboard permissions.");
    }
  }

  async function deletePaper(paper: Paper) {
    if (!window.confirm(`Delete "${paper.title}" from your library? This cannot be undone.`)) return;

    setDeleting(paper.id);
    setError("");
    setMessage("");

    try {
      await api(`/papers/${paper.id}`, { method: "DELETE" });
      setPapers(items => items.filter(item => item.id !== paper.id));
      setSelected(current => current?.id === paper.id ? null : current);
      setMessage("Paper deleted from your library.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete paper.");
    } finally {
      setDeleting("");
    }
  }

  const counts = {
    all: papers.length,
    discovered: papers.filter(p => p.status === "discovered").length,
    saved: papers.filter(p => p.status === "saved").length,
    reading: papers.filter(p => p.status === "reading").length,
    read: papers.filter(p => p.status === "read").length,
    archived: papers.filter(p => p.status === "archived").length
  };

  return (
    <section className="rl-page">
      <header className="rl-heading">
        <div>
          <span className="eyebrow">YOUR ACADEMIC COLLECTION</span>
          <h1>Research Library</h1>
          <p>Review, organize and manage papers discovered by your research agent.</p>
        </div>
        <button className="rl-refresh" onClick={() => void loadPapers(true)} disabled={refreshing}>
          {refreshing ? <LoaderCircle size={16} className="rl-spin" /> : <RefreshCw size={16} />}
          Refresh
        </button>
      </header>

      {error && <div className="rl-alert error" role="alert"><AlertCircle size={17} />{error}</div>}
      {message && <div className="rl-alert success" role="status"><CheckCircle2 size={17} />{message}<button onClick={() => setMessage("")}>Dismiss</button></div>}

      <div className="rl-stats">
        <div><span>Total papers</span><strong>{counts.all}</strong></div>
        <div><span>Saved</span><strong>{counts.saved}</strong></div>
        <div><span>Reading</span><strong>{counts.reading}</strong></div>
        <div><span>Completed</span><strong>{counts.read}</strong></div>
      </div>

      <div className="rl-toolbar">
        <div className="rl-search"><Search size={17} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search titles, authors or abstracts..." /></div>
        <select value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filter papers by status">
          {statuses.map(status => <option key={status} value={status}>{status === "all" ? "All papers" : status[0].toUpperCase() + status.slice(1)} ({counts[status as keyof typeof counts]})</option>)}
        </select>
      </div>

      {loading ? (
        <div className="rl-state"><LoaderCircle size={24} className="rl-spin" />Loading your papers...</div>
      ) : visible.length === 0 ? (
        <div className="rl-empty">
          <div className="rl-empty-icon"><BookOpen size={25} /></div>
          <h2>{papers.length ? "No matching papers" : "Your library is waiting"}</h2>
          <p>{papers.length ? "Try changing your search or status filter." : "Start a research run from Overview or Literature Watch. Discovered papers will appear here."}</p>
        </div>
      ) : (
        <div className="rl-list">
          {visible.map(paper => (
            <article className="rl-paper" key={paper.id}>
              <div className="rl-paper-icon"><FileText size={20} /></div>
              <div className="rl-paper-main">
                <button className="rl-title-button" onClick={() => setSelected(paper)}>{paper.title}</button>
                <p className="rl-authors">{paper.authors?.slice(0, 4).join(", ") || "Authors unavailable"}</p>
                <div className="rl-meta">
                  <span>{paper.source || "Academic source"}</span>
                  {paper.publication_year && <span>{paper.publication_year}</span>}
                  {paper.venue && <span>{paper.venue}</span>}
                  {paper.relevance_score != null && <span>{paper.relevance_score}% relevance</span>}
                </div>
              </div>
                <div className="rl-quick-actions">
                  <button onClick={() => setSelected(paper)}>View details</button>
                  <button onClick={() => void copyCitation(paper)}><Copy size={14} /> Copy citation</button>
                  {paper.pdf_url && <a href={paper.pdf_url} target="_blank" rel="noreferrer">Open PDF <ExternalLink size={13} /></a>}
                  {!paper.pdf_url && paper.source_url && <a href={paper.source_url} target="_blank" rel="noreferrer">Open source <ExternalLink size={13} /></a>}
                </div>
              <div className="rl-paper-actions">
                <select aria-label={`Status for ${paper.title}`} value={paper.status} disabled={updating === paper.id} onChange={e => void updateStatus(paper, e.target.value as Paper["status"])}>
                  {statuses.filter(s => s !== "all").map(status => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}
                </select>
                <button className="rl-icon-button danger" title="Delete paper" aria-label={`Delete ${paper.title}`} disabled={deleting === paper.id} onClick={() => void deletePaper(paper)}>
                  {deleting === paper.id ? <LoaderCircle size={16} className="rl-spin" /> : <Trash2 size={16} />}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {selected && (
        <div className="rl-overlay" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setSelected(null); }}>
          <section className="rl-detail" role="dialog" aria-modal="true" aria-label="Paper details">
            <header><span className="eyebrow">PAPER DETAILS</span><button className="rl-icon-button" onClick={() => setSelected(null)} aria-label="Close details"><X size={19} /></button></header>
            <h2>{selected.title}</h2>
            <p className="rl-detail-authors">{selected.authors?.join(", ") || "Authors unavailable"}</p>
            <div className="rl-detail-meta">
              <span>{selected.source || "Academic source"}</span>
              <span>{formatDate(selected.publication_date)}</span>
              {selected.venue && <span>{selected.venue}</span>}
            </div>
            <label className="rl-detail-label">Reading status</label>
            <select value={selected.status} disabled={updating === selected.id} onChange={e => void updateStatus(selected, e.target.value as Paper["status"])}>
              {statuses.filter(s => s !== "all").map(status => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}
            </select>

            {selected.ai_summary && <div className="rl-detail-section"><h3>AI summary</h3><p>{selected.ai_summary}</p></div>}
            {selected.abstract && <div className="rl-detail-section"><h3>Abstract</h3><p>{selected.abstract}</p></div>}
            {!!selected.key_findings?.length && <div className="rl-detail-section"><h3>Key findings</h3><ul>{selected.key_findings.map((item, i) => <li key={i}>{item}</li>)}</ul></div>}
            {!!selected.limitations?.length && <div className="rl-detail-section"><h3>Limitations</h3><ul>{selected.limitations.map((item, i) => <li key={i}>{item}</li>)}</ul></div>}
            <div className="rl-detail-footer">
              {selected.source_url && <a href={selected.source_url} target="_blank" rel="noreferrer">Open source <ExternalLink size={14} /></a>}
              {selected.pdf_url && <a href={selected.pdf_url} target="_blank" rel="noreferrer">Open PDF <ExternalLink size={14} /></a>}
              <button className="rl-citation-button" onClick={() => void copyCitation(selected)}><Copy size={14} /> Copy citation</button>
              {selected.doi && <span>DOI: {selected.doi}</span>}
            </div>
            <button className="rl-close-button" onClick={() => setSelected(null)}>Close details</button>
          </section>
        </div>
      )}
    </section>
  );
}
