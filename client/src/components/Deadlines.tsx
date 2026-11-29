import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, CalendarDays, Check, CheckCircle2, Clock3, LoaderCircle, Plus, Search, Trash2, X, Pencil } from "lucide-react";
import { api } from "../lib/api";
import "./Deadlines.css";

type Deadline = {
  id: string;
  title: string;
  description?: string | null;
  deadline_type?: string;
  due_at: string;
  completed: boolean;
  created_at?: string;
};

const emptyForm = { title: "", description: "", deadline_type: "custom", due_at: "" };

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Invalid date" : date.toLocaleString();
}

export default function Deadlines() {
  const [items, setItems] = useState<Deadline[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Deadline | null>(null);
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api<{ data: Deadline[] }>("/deadlines");
      setItems(result.data ?? []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load deadlines.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const now = Date.now();

  const overdue = items.filter(item => !item.completed && new Date(item.due_at).getTime() < now).length;
  const completed = items.filter(item => item.completed).length;
  const upcoming = items.filter(item => !item.completed && new Date(item.due_at).getTime() >= now).length;

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items
      .filter(item => {
        const matchesFilter =
          filter === "all" ||
          (filter === "completed" && item.completed) ||
          (filter === "pending" && !item.completed) ||
          (filter === "overdue" && !item.completed && new Date(item.due_at).getTime() < Date.now());

        const matchesSearch = !term ||
          `${item.title} ${item.description ?? ""} ${item.deadline_type ?? ""}`.toLowerCase().includes(term);

        return matchesFilter && matchesSearch;
      })
      .sort((a, b) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime());
  }, [items, filter, search]);

  function openNew() {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
    setError("");
  }

  function openEdit(item: Deadline) {
    const date = new Date(item.due_at);
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
      .toISOString().slice(0, 16);

    setEditing(item);
    setForm({
      title: item.title,
      description: item.description ?? "",
      deadline_type: item.deadline_type ?? "custom",
      due_at: localDate
    });
    setShowForm(true);
    setError("");
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      deadline_type: form.deadline_type,
      due_at: new Date(form.due_at).toISOString()
    };

    try {
      if (editing) {
        const result = await api<{ data: Deadline }>(`/deadlines/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });
        setItems(current => current.map(item => item.id === editing.id ? result.data : item));
        setMessage("Deadline updated.");
      } else {
        const result = await api<{ data: Deadline }>("/deadlines", {
          method: "POST",
          body: JSON.stringify({ ...payload, completed: false })
        });
        setItems(current => [result.data, ...current]);
        setMessage("Deadline created.");
      }
      setShowForm(false);
      setEditing(null);
      setForm(emptyForm);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save deadline.");
    } finally {
      setSaving(false);
    }
  }

  async function toggle(item: Deadline) {
    setBusy(item.id);
    setError("");
    setMessage("");

    try {
      const result = await api<{ data: Deadline }>(`/deadlines/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ completed: !item.completed })
      });
      setItems(current => current.map(entry => entry.id === item.id ? result.data : entry));
      setMessage(result.data.completed ? "Deadline marked complete." : "Deadline reopened.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update deadline.");
    } finally {
      setBusy("");
    }
  }

  async function remove(item: Deadline) {
    if (!window.confirm(`Delete "${item.title}"?`)) return;
    setBusy(item.id);
    setError("");
    setMessage("");

    try {
      await api(`/deadlines/${item.id}`, { method: "DELETE" });
      setItems(current => current.filter(entry => entry.id !== item.id));
      setMessage("Deadline deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete deadline.");
    } finally {
      setBusy("");
    }
  }

  function isOverdue(item: Deadline) {
    return !item.completed && new Date(item.due_at).getTime() < Date.now();
  }

  return (
    <section className="dl-page">
      <header className="dl-heading">
        <div>
          <span className="eyebrow">STAY ON TRACK</span>
          <h1>Deadlines</h1>
          <p>Keep important research dates, submissions and academic commitments organized.</p>
        </div>
        <button className="primary-button" onClick={openNew}><Plus size={17} /> Add deadline</button>
      </header>

      {error && <div className="dl-alert error"><AlertCircle size={16} />{error}<button onClick={() => setError("")}>Dismiss</button></div>}
      {message && <div className="dl-alert success"><CheckCircle2 size={16} />{message}<button onClick={() => setMessage("")}>Dismiss</button></div>}

      <div className="dl-summary">
        <div><span>Total deadlines</span><strong>{items.length}</strong></div>
        <div><span>Upcoming</span><strong>{upcoming}</strong></div>
        <div><span>Overdue</span><strong>{overdue}</strong></div>
        <div><span>Completed</span><strong>{completed}</strong></div>
      </div>

      {showForm && (
        <form className="dl-form" onSubmit={save}>
          <div className="dl-form-heading">
            <div><span className="eyebrow">{editing ? "EDIT DEADLINE" : "NEW DEADLINE"}</span><h2>{editing ? "Update deadline" : "Add an important date"}</h2></div>
            <button type="button" className="dl-icon-button" onClick={() => setShowForm(false)} aria-label="Close"><X size={18} /></button>
          </div>

          <label>Title<input required maxLength={200} value={form.title} onChange={e => setForm(v => ({ ...v, title: e.target.value }))} placeholder="e.g. Submit research proposal" /></label>
          <label>Description <span>Optional</span><textarea rows={3} value={form.description} onChange={e => setForm(v => ({ ...v, description: e.target.value }))} placeholder="Add details or preparation notes..." /></label>
          <div className="dl-form-row">
            <label>Deadline type
              <select value={form.deadline_type} onChange={e => setForm(v => ({ ...v, deadline_type: e.target.value }))}>
                <option value="custom">Custom</option>
                <option value="assignment">Assignment</option>
                <option value="project">Project</option>
                <option value="exam">Exam</option>
                <option value="submission">Submission</option>
                <option value="meeting">Meeting</option>
                <option value="reading">Reading</option>
              </select>
            </label>
            <label>Due date and time<input type="datetime-local" required value={form.due_at} onChange={e => setForm(v => ({ ...v, due_at: e.target.value }))} /></label>
          </div>
          <div className="dl-form-actions">
            <button type="button" className="outline-button" onClick={() => setShowForm(false)}>Cancel</button>
            <button className="primary-button" disabled={saving}>{saving ? <LoaderCircle size={16} className="dl-spin" /> : <Check size={16} />}{editing ? "Update deadline" : "Save deadline"}</button>
          </div>
        </form>
      )}

      <div className="dl-toolbar">
        <div className="dl-search"><Search size={16} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search deadlines..." /></div>
        <select value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filter deadlines">
          <option value="all">All deadlines</option>
          <option value="pending">Pending</option>
          <option value="overdue">Overdue</option>
          <option value="completed">Completed</option>
        </select>
      </div>

      {loading ? (
        <div className="dl-state"><LoaderCircle className="dl-spin" /> Loading deadlines...</div>
      ) : visible.length === 0 ? (
        <div className="dl-empty">
          <div className="dl-empty-icon"><CalendarDays size={24} /></div>
          <h3>{items.length ? "No matching deadlines" : "Nothing on your calendar yet"}</h3>
          <p>{items.length ? "Try another search or filter." : "Add your first deadline to keep your academic work organized."}</p>
          {!items.length && <button className="primary-button" onClick={openNew}><Plus size={16} /> Add your first deadline</button>}
        </div>
      ) : (
        <div className="dl-list">
          {visible.map(item => (
            <article className={`dl-item ${item.completed ? "completed" : ""} ${isOverdue(item) ? "overdue" : ""}`} key={item.id}>
              <button className={`dl-check ${item.completed ? "checked" : ""}`} disabled={busy === item.id} onClick={() => void toggle(item)} aria-label={item.completed ? "Reopen deadline" : "Mark complete"}>
                {busy === item.id ? <LoaderCircle size={16} className="dl-spin" /> : item.completed ? <Check size={17} /> : null}
              </button>
              <div className="dl-item-main">
                <div className="dl-item-title"><h3>{item.title}</h3><span className={`dl-status ${item.completed ? "done" : isOverdue(item) ? "late" : "pending"}`}>{item.completed ? "Completed" : isOverdue(item) ? "Overdue" : "Upcoming"}</span></div>
                {item.description && <p>{item.description}</p>}
                <div className="dl-item-meta">
                  <span><Clock3 size={13} />{dateLabel(item.due_at)}</span>
                  <span>{(item.deadline_type || "custom").replaceAll("_", " ")}</span>
                </div>
              </div>
              <div className="dl-actions">
                <button className="dl-icon-button" onClick={() => openEdit(item)} title="Edit"><Pencil size={15} /></button>
                <button className="dl-icon-button danger" disabled={busy === item.id} onClick={() => void remove(item)} title="Delete"><Trash2 size={15} /></button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
