import { useCallback, useEffect, useState } from "react";
import { Activity, BookOpen, Check, Clock3, LoaderCircle, Pause, Play, Plus, Search, Sparkles, Target, Trash2 } from "lucide-react";
import { api } from "../lib/api";

type Topic = {
  id: string;
  name: string;
  description?: string;
  search_query: string;
  keywords?: string[];
  is_active: boolean;
  created_at?: string;
};

export default function LiteratureWatch() {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState("");
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [description, setDescription] = useState("");
  const [keywords, setKeywords] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api<{ data: Topic[] }>("/topics");
      setTopics(result.data ?? []);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load topics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function createTopic(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api("/topics", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          search_query: query.trim(),
          description: description.trim(),
          keywords: keywords.split(",").map(x => x.trim()).filter(Boolean),
          is_active: true
        })
      });
      setName(""); setQuery(""); setDescription(""); setKeywords("");
      setShowForm(false);
      setMessage("Research topic added successfully.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save topic.");
    } finally {
      setSaving(false);
    }
  }

  async function toggle(topic: Topic) {
    try {
      await api(`/topics/${topic.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !topic.is_active })
      });
      setTopics(items => items.map(t => t.id === topic.id ? { ...t, is_active: !t.is_active } : t));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update topic.");
    }
  }

  async function remove(topic: Topic) {
    if (!window.confirm(`Delete "${topic.name}"?`)) return;
    try {
      await api(`/topics/${topic.id}`, { method: "DELETE" });
      setTopics(items => items.filter(t => t.id !== topic.id));
      setMessage("Topic deleted.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete topic.");
    }
  }

  async function research(topic: Topic) {
    setRunning(topic.id);
    try {
      await api("/research-runs", {
        method: "POST",
        body: JSON.stringify({ query: topic.search_query, topicId: topic.id })
      });
      setMessage(`Research started for "${topic.name}". Check Agent Activity for progress.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start research.");
    } finally {
      setRunning("");
    }
  }

  const visible = topics.filter(t =>
    `${t.name} ${t.search_query} ${t.description ?? ""}`.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="lw-page">
      <div className="lw-heading">
        <div><span className="eyebrow">DISCOVER WHAT MATTERS</span><h1>Literature Watch</h1><p>Follow research topics and discover relevant academic work.</p></div>
        <button className="primary-button" onClick={() => setShowForm(v => !v)}><Plus size={17} /> Add a topic</button>
      </div>

      <div className="lw-explainer"><div className="lw-explainer-icon"><Sparkles size={20} /></div><div><strong>Your research, kept up to date.</strong><p>Add an active topic and SCOLAR AI will check it on its daily schedule. You can also start an immediate research run whenever you want.</p></div></div>

      {error && <div className="lw-alert error" role="alert">{error}<button onClick={() => setError("")}>Dismiss</button></div>}
      {message && <div className="lw-alert success" role="status"><Check size={16} />{message}<button onClick={() => setMessage("")}>Dismiss</button></div>}

      {showForm && <form className="lw-form" onSubmit={createTopic}>
        <div className="lw-form-heading"><div><span className="eyebrow">NEW TOPIC</span><h2>What are you researching?</h2></div><button type="button" className="lw-close" onClick={() => setShowForm(false)}>Close</button></div>
        <label>Topic name<input required value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Artificial intelligence in education" /></label>
        <label>Research question or search query<textarea required rows={3} value={query} onChange={e => setQuery(e.target.value)} placeholder="What would you like to discover?" /></label>
        <label>Description <span className="lw-optional">Optional</span><input value={description} onChange={e => setDescription(e.target.value)} placeholder="Add some context" /></label>
        <label>Keywords <span className="lw-optional">Comma separated · optional</span><input value={keywords} onChange={e => setKeywords(e.target.value)} placeholder="AI, education, machine learning" /></label>
        <div className="lw-form-actions"><button type="button" className="outline-button" onClick={() => setShowForm(false)}>Cancel</button><button className="primary-button" disabled={saving}>{saving ? <LoaderCircle size={16} className="spin" /> : <Plus size={16} />} Save topic</button></div>
      </form>}

      <div className="lw-summary">
        <div className="lw-summary-item"><div className="stat-icon violet"><Target size={18} /></div><div><strong>{topics.length}</strong><small>Total topics</small></div></div>
        <div className="lw-summary-item"><div className="stat-icon green"><Activity size={18} /></div><div><strong>{topics.filter(t => t.is_active).length}</strong><small>Active topics</small></div></div>
        <div className="lw-summary-item"><div className="stat-icon blue"><BookOpen size={18} /></div><div><strong>{topics.filter(t => !t.is_active).length}</strong><small>Paused topics</small></div></div>
      </div>

      <div className="lw-list-heading"><div><h2>Your research topics</h2><p>Manage the subjects you want to explore.</p></div><div className="lw-search"><Search size={16} /><input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Search topics..." /></div></div>

      {loading ? <div className="lw-loading"><LoaderCircle className="spin" /> Loading topics...</div> :
        visible.length === 0 ? <div className="lw-empty"><div className="empty-icon"><BookOpen size={23} /></div><h3>{topics.length ? "No matching topics" : "Your research journey starts here"}</h3><p>{topics.length ? "Try a different search." : "Add your first topic to start discovering academic papers."}</p>{!topics.length && <button className="primary-button" onClick={() => setShowForm(true)}><Plus size={16} /> Create your first topic</button>}</div> :
        <div className="lw-topic-list">{visible.map(topic => <article className="lw-topic-card" key={topic.id}>
          <div className="lw-topic-icon"><BookOpen size={19} /></div>
          <div className="lw-topic-main">
            <div className="lw-topic-title"><h3>{topic.name}</h3><span className={`lw-status ${topic.is_active ? "on" : "off"}`}><span />{topic.is_active ? "Active" : "Paused"}</span></div>
            {topic.description && <p className="lw-description">{topic.description}</p>}
            <p className="lw-query"><Search size={13} />{topic.search_query}</p>
            {!!topic.keywords?.length && <div className="lw-keywords">{topic.keywords.map(k => <span key={k}>{k}</span>)}</div>}
            <div className="lw-topic-meta"><Clock3 size={13} /> Added {topic.created_at ? new Date(topic.created_at).toLocaleDateString() : "to your workspace"}</div>
          </div>
          <div className="lw-topic-actions">
            <button className="lw-run-button" disabled={running === topic.id} onClick={() => research(topic)}>{running === topic.id ? <LoaderCircle size={15} className="spin" /> : <Play size={14} />} Research now</button>
            <button className="lw-icon-action" onClick={() => toggle(topic)} title={topic.is_active ? "Pause topic" : "Activate topic"}>{topic.is_active ? <Pause size={16} /> : <Play size={16} />}</button>
            <button className="lw-icon-action danger" onClick={() => remove(topic)} title="Delete topic"><Trash2 size={16} /></button>
          </div>
        </article>)}</div>
      }
    </div>
  );
}
