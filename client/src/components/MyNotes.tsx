import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { BookOpen, FileText, LoaderCircle, Plus, Search, Save, Trash2, X, Pencil, Tag } from "lucide-react";
import { api } from "../lib/api";
import "./MyNotes.css";

type Note = {
  id: string;
  title: string;
  content: string;
  tags?: string[];
  paper_id?: string | null;
  created_at?: string;
  updated_at?: string;
};

type Paper = {
  id: string;
  title: string;
};

const emptyForm = { title: "", content: "", tags: "", paper_id: "" };

export default function MyNotes() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [showEditor, setShowEditor] = useState(false);
  const [editing, setEditing] = useState<Note | null>(null);
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [noteResult, paperResult] = await Promise.all([
        api<{ data: Note[] }>("/notes"),
        api<{ data: Paper[] }>("/papers")
      ]);
      setNotes(noteResult.data ?? []);
      setPapers(paperResult.data ?? []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load notes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return notes;
    return notes.filter(note =>
      [note.title, note.content, ...(note.tags ?? [])]
        .join(" ").toLowerCase().includes(term)
    );
  }, [notes, search]);

  function openNew() {
    setEditing(null);
    setForm(emptyForm);
    setShowEditor(true);
    setError("");
  }

  function openEdit(note: Note) {
    setEditing(note);
    setForm({
      title: note.title,
      content: note.content,
      tags: (note.tags ?? []).join(", "),
      paper_id: note.paper_id ?? ""
    });
    setShowEditor(true);
    setError("");
  }

  async function saveNote(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    const payload = {
      title: form.title.trim(),
      content: form.content.trim(),
      tags: form.tags.split(",").map(tag => tag.trim()).filter(Boolean),
      paper_id: form.paper_id || null
    };

    try {
      if (editing) {
        const result = await api<{ data: Note }>(`/notes/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });
        setNotes(items => items.map(item => item.id === editing.id ? result.data : item));
        setMessage("Note updated successfully.");
      } else {
        const result = await api<{ data: Note }>("/notes", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        setNotes(items => [result.data, ...items]);
        setMessage("Note saved successfully.");
      }
      setShowEditor(false);
      setEditing(null);
      setForm(emptyForm);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save note.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(note: Note) {
    if (!window.confirm(`Delete note "${note.title}"?`)) return;
    setDeleting(note.id);
    setError("");
    setMessage("");

    try {
      await api(`/notes/${note.id}`, { method: "DELETE" });
      setNotes(items => items.filter(item => item.id !== note.id));
      setMessage("Note deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete note.");
    } finally {
      setDeleting("");
    }
  }

  function paperTitle(id?: string | null) {
    return papers.find(paper => paper.id === id)?.title ?? "";
  }

  return (
    <section className="mn-page">
      <header className="mn-heading">
        <div>
          <span className="eyebrow">YOUR RESEARCH THINKING</span>
          <h1>My Notes</h1>
          <p>Capture ideas, observations and important findings from your research.</p>
        </div>
        <button className="primary-button" onClick={openNew}><Plus size={17} /> New note</button>
      </header>

      {error && <div className="mn-alert error">{error}<button onClick={() => setError("")}>Dismiss</button></div>}
      {message && <div className="mn-alert success">{message}<button onClick={() => setMessage("")}>Dismiss</button></div>}

      <div className="mn-summary">
        <div><strong>{notes.length}</strong><span>Total notes</span></div>
        <div><strong>{notes.filter(note => note.paper_id).length}</strong><span>Linked to papers</span></div>
        <div><strong>{notes.reduce((total, note) => total + (note.tags?.length ?? 0), 0)}</strong><span>Tags used</span></div>
      </div>

      {showEditor && (
        <form className="mn-editor" onSubmit={saveNote}>
          <div className="mn-editor-heading">
            <div><span className="eyebrow">{editing ? "EDIT NOTE" : "NEW NOTE"}</span><h2>{editing ? "Update your note" : "Write a research note"}</h2></div>
            <button type="button" className="mn-icon-button" onClick={() => setShowEditor(false)} aria-label="Close editor"><X size={19} /></button>
          </div>

          <label>Title<input required maxLength={200} value={form.title} onChange={e => setForm(v => ({ ...v, title: e.target.value }))} placeholder="Give your note a title" /></label>
          <label>Content<textarea required rows={7} value={form.content} onChange={e => setForm(v => ({ ...v, content: e.target.value }))} placeholder="Write your observations, ideas, questions or findings..." /></label>
          <label>Tags <span className="mn-optional">Optional · comma separated</span><input value={form.tags} onChange={e => setForm(v => ({ ...v, tags: e.target.value }))} placeholder="methodology, literature review, ideas" /></label>
          <label>Related paper <span className="mn-optional">Optional</span>
            <select value={form.paper_id} onChange={e => setForm(v => ({ ...v, paper_id: e.target.value }))}>
              <option value="">No linked paper</option>
              {papers.map(paper => <option key={paper.id} value={paper.id}>{paper.title}</option>)}
            </select>
          </label>
          <div className="mn-form-actions">
            <button type="button" className="outline-button" onClick={() => setShowEditor(false)}>Cancel</button>
            <button className="primary-button" disabled={saving}>{saving ? <LoaderCircle size={16} className="mn-spin" /> : <Save size={16} />} {editing ? "Update note" : "Save note"}</button>
          </div>
        </form>
      )}

      <div className="mn-list-heading">
        <div><h2>Your notes</h2><p>Your saved research thoughts and observations.</p></div>
        <div className="mn-search"><Search size={16} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search notes..." /></div>
      </div>

      {loading ? (
        <div className="mn-state"><LoaderCircle className="mn-spin" /> Loading notes...</div>
      ) : visible.length === 0 ? (
        <div className="mn-empty">
          <div className="mn-empty-icon"><FileText size={24} /></div>
          <h3>{notes.length ? "No matching notes" : "Start building your research knowledge"}</h3>
          <p>{notes.length ? "Try another search term." : "Save your first observation, idea or research finding here."}</p>
          {!notes.length && <button className="primary-button" onClick={openNew}><Plus size={16} /> Create your first note</button>}
        </div>
      ) : (
        <div className="mn-grid">
          {visible.map(note => (
            <article className="mn-card" key={note.id}>
              <div className="mn-card-top">
                <span className="mn-note-icon"><FileText size={17} /></span>
                <div className="mn-card-actions">
                  <button className="mn-icon-button" onClick={() => openEdit(note)} title="Edit note"><Pencil size={15} /></button>
                  <button className="mn-icon-button danger" onClick={() => void remove(note)} disabled={deleting === note.id} title="Delete note">
                    {deleting === note.id ? <LoaderCircle size={15} className="mn-spin" /> : <Trash2 size={15} />}
                  </button>
                </div>
              </div>
              <h3>{note.title}</h3>
              <p className="mn-content">{note.content}</p>
              {note.tags?.length ? <div className="mn-tags"><Tag size={13} />{note.tags.map(tag => <span key={tag}>{tag}</span>)}</div> : null}
              {note.paper_id && <div className="mn-linked-paper"><BookOpen size={13} /><span>{paperTitle(note.paper_id) || "Linked research paper"}</span></div>}
              <div className="mn-card-footer">
                <span>Updated {note.updated_at ? new Date(note.updated_at).toLocaleDateString() : "recently"}</span>
                <button onClick={() => openEdit(note)}>Open note</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
