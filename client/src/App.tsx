import LiteratureWatch from "./components/LiteratureWatch";
import AgentActivity from "./components/AgentActivity";
import ResearchLibrary from "./components/ResearchLibrary";
import MyNotes from "./components/MyNotes";
import Deadlines from "./components/Deadlines";
import ReadingBrief from "./components/ReadingBrief";
import { useCallback, useEffect, useState } from "react";
import {
  Activity, ArrowUpRight, BookOpen, CalendarDays, CheckCircle2,
  ChevronDown, CircleHelp, Clock3, Command, FileText, FlaskConical,
  GraduationCap, LayoutDashboard, Library, LoaderCircle,
  LogOut, Menu, Search, Settings2, ShieldCheck, Sparkles,
  Target, X
} from "lucide-react";
import { api } from "./lib/api";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import "./App.css";

type Section = "Overview" | "Literature Watch" | "Research Library" | "My Notes" | "Deadlines" | "Reading Brief" | "Agent Activity";

type Stats = {
  topics: number;
  papers: number;
  deadlines: number;
  runs: number;
};

type Paper = {
  id: string;
  title: string;
  authors?: string[];
  publication_date?: string;
  source?: string;
  ai_summary?: string;
  status?: string;
};

const navigation: { label: Section; icon: typeof LayoutDashboard; group: string }[] = [
  { label: "Overview", icon: LayoutDashboard, group: "WORKSPACE" },
  { label: "Literature Watch", icon: FlaskConical, group: "WORKSPACE" },
  { label: "Research Library", icon: Library, group: "WORKSPACE" },
  { label: "My Notes", icon: FileText, group: "ORGANIZE" },
  { label: "Deadlines", icon: CalendarDays, group: "ORGANIZE" },
  { label: "Reading Brief", icon: BookOpen, group: "INSIGHTS" },
  { label: "Agent Activity", icon: Activity, group: "INSIGHTS" },
];

function AuthScreen() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage("");
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: name } }
        });
        if (error) throw error;
        if (!data.session) {
          setMessage("Account created. Check your email to confirm your account, then sign in.");
        } else {
          setMessage("Your account is ready.");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!isSupabaseConfigured) {
    return (
      <main className="setup-screen">
        <div className="setup-card">
          <div className="brand-mark"><GraduationCap size={25} /></div>
          <span className="eyebrow">YOUR RESEARCH WORKSPACE</span>
          <h1>Make room for<br /><span>better research.</span></h1>
          <p className="setup-copy">SCOLAR AI brings literature discovery, reading, notes and academic planning into one calm, focused workspace.</p>
          <div className="setup-status">
            <span className="status-dot" />
            <div><strong>One quick setup step remaining</strong><small>Connect your Supabase project to enable secure sign in and your personal workspace.</small></div>
          </div>
          <div className="setup-checks">
            <div><CheckCircle2 size={17} /> Application interface ready</div>
            <div><CheckCircle2 size={17} /> Research API prepared</div>
            <div><Clock3 size={17} /> Supabase connection pending</div>
          </div>
          <p className="setup-foot">Your research data will be stored in your own secure workspace. No demo data is being shown.</p>
        </div>
        <div className="setup-side">
          <div className="side-orbit orbit-one" /><div className="side-orbit orbit-two" />
          <div className="side-quote">
            <Sparkles size={22} />
            <h2>From a research question to a clearer direction.</h2>
            <p>Discover credible work. Understand what matters. Keep your next step in sight.</p>
            <div className="quote-rule" />
            <span>RESEARCH, WITH CLARITY.</span>
          </div>
          <span className="side-version">SCOLAR AI Â· RESEARCH & STUDY</span>
        </div>
      </main>
    );
  }

  return (
    <main className="auth-screen">
      <section className="auth-intro">
        <div className="brand-lockup"><div className="brand-mark"><GraduationCap size={23} /></div><strong>SCOLAR<span> AI</span></strong></div>
        <div className="auth-message">
          <span className="eyebrow">A MORE FOCUSED WAY TO STUDY</span>
          <h1>Your research,<br /><span>all in one place.</span></h1>
          <p>Find relevant papers, organize your thinking and stay ahead of your academic work.</p>
        </div>
        <span className="auth-caption">BUILT FOR CURIOUS MINDS.</span>
      </section>
      <section className="auth-form-wrap">
        <form className="auth-form" onSubmit={submit}>
          <div className="form-icon"><ShieldCheck size={22} /></div>
          <span className="eyebrow">{mode === "signin" ? "WELCOME BACK" : "GET STARTED"}</span>
          <h2>{mode === "signin" ? "Sign in to your workspace" : "Create your workspace"}</h2>
          <p className="muted">{mode === "signin" ? "Pick up where your research left off." : "A few details and you're ready to begin."}</p>
          {mode === "signup" && <label>Your name<input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Alex Morgan" autoComplete="name" required /></label>}
          <label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required /></label>
          <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" minLength={6} autoComplete={mode === "signin" ? "current-password" : "new-password"} required /></label>
          {message && <div className="form-message" role="status">{message}</div>}
          <button className="primary-button auth-submit" disabled={busy} type="submit">{busy ? <LoaderCircle className="spin" size={17} /> : null}{mode === "signin" ? "Sign in" : "Create account"}<ArrowUpRight size={17} /></button>
          <p className="switch-auth">{mode === "signin" ? "New to SCOLAR AI?" : "Already have an account?"} <button type="button" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setMessage(""); }}>{mode === "signin" ? "Create an account" : "Sign in"}</button></p>
          <div className="secure-note"><ShieldCheck size={14} /> Your account and research stay private.</div>
        </form>
      </section>
    </main>
  );
}

function App() {
  const [sessionReady, setSessionReady] = useState(false);
  const [session, setSession] = useState<any>(null);
  const [section, setSection] = useState<Section>("Overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [stats, setStats] = useState<Stats>({ topics: 0, papers: 0, deadlines: 0, runs: 0 });
  const [papers, setPapers] = useState<Paper[]>([]);
  const [query, setQuery] = useState("");
  const [starting, setStarting] = useState(false);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [utilityPanel, setUtilityPanel] = useState<"help" | "settings" | null>(null);

  useEffect(() => {
    if (!supabase) { setSessionReady(true); return; }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => listener.subscription.unsubscribe();
  }, []);

  const loadWorkspace = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const [topics, library, deadlines, runs] = await Promise.all([
        api<{ data: any[] }>("/topics"),
        api<{ data: Paper[] }>("/papers"),
        api<{ data: any[] }>("/deadlines"),
        api<{ runs: any[] }>("/research-runs")
      ]);
      setStats({
        topics: topics.data?.length ?? 0,
        papers: library.data?.filter((paper: Paper) => ["saved", "reading", "read"].includes((paper.status || "").toLowerCase())).length ?? 0,
        deadlines: deadlines.data?.filter((item: any) => !item.completed).length ?? 0,
        runs: runs.runs?.length ?? 0
      });
      setPapers((library.data ?? []).slice(0, 4));
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not load your workspace.");
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => { void loadWorkspace(); }, [loadWorkspace]);

  useEffect(() => {
    if (!utilityPanel) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setUtilityPanel(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [utilityPanel]);

  async function startResearch(event: React.FormEvent) {
    event.preventDefault();
    if (!query.trim()) return;
    setStarting(true);
    setNotice("");
    try {
      await api("/research-runs", { method: "POST", body: JSON.stringify({ query: query.trim() }) });
      setQuery("");
      setNotice("Your research run has started. You can follow its progress in Agent Activity.");
      setSection("Agent Activity");
      await loadWorkspace();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not start research.");
    } finally {
      setStarting(false);
    }
  }

  async function signOut() {
    await supabase?.auth.signOut();
    setSession(null);
  }

  if (!sessionReady) return <div className="boot-screen"><div className="brand-mark"><GraduationCap /></div><LoaderCircle className="spin" /></div>;
  if (!session) return <AuthScreen />;

  const firstName = session.user?.user_metadata?.full_name?.trim()?.split(" ")[0] || session.user?.email?.split("@")[0] || "Researcher";
  const sectionIcon = navigation.find(item => item.label === section)?.icon ?? LayoutDashboard;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="brand-lockup"><div className="brand-mark"><GraduationCap size={22} /></div><strong>SCOLAR<span> AI</span></strong><button className="mobile-close icon-button" onClick={() => setSidebarOpen(false)} aria-label="Close menu"><X size={19} /></button></div>
        <div className="workspace-switch"><div className="workspace-avatar">{firstName.slice(0, 1).toUpperCase()}</div><div><strong>My workspace</strong><small>Personal research</small></div><ChevronDown size={15} /></div>
        <nav className="side-nav" aria-label="Main navigation">
          {(["WORKSPACE", "ORGANIZE", "INSIGHTS"] as const).map(group => (
            <div className="nav-group" key={group}>
              <span className="nav-heading">{group}</span>
              {navigation.filter(item => item.group === group).map(item => {
                const Icon = item.icon;
                return <button key={item.label} className={`nav-item ${section === item.label ? "active" : ""}`} onClick={() => { setSection(item.label); setSidebarOpen(false); }}><Icon size={18} strokeWidth={1.8} /><span>{item.label}</span></button>;
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><CircleHelp size={17} /></div><strong>Need a hand?</strong><p>Find your way around your research workspace.</p><button onClick={() => setUtilityPanel("help")}>Explore guide <ArrowUpRight size={14} /></button></div>
          <button className="nav-item settings-item" onClick={() => setUtilityPanel("settings")}><Settings2 size={18} />Settings</button>
          <div className="profile-row"><div className="profile-avatar">{firstName.slice(0, 1).toUpperCase()}</div><div className="profile-copy"><strong>{firstName}</strong><small>{session.user?.email}</small></div><button className="icon-button" onClick={signOut} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button></div>
        </div>
      </aside>

      {sidebarOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="mobile-menu icon-button" onClick={() => setSidebarOpen(true)} aria-label="Open menu"><Menu size={20} /></button><div className="breadcrumb">My workspace <span>/</span> <strong>{section}</strong></div></div>
          <div className="topbar-right"><div className="connection-pill"><span className="status-dot" /> Workspace connected</div><button className="top-avatar" title="Account settings" aria-label="Open account settings" onClick={() => setUtilityPanel("settings")}>{firstName.slice(0, 1).toUpperCase()}</button></div>
        </header>

        <div className="page-content">
          {section === "Overview" ? (
            <>
              <section className="welcome-row"><div><span className="eyebrow">YOUR RESEARCH DESK</span><h1>Good to have you here, {firstName}.</h1><p>One clear next step can move your research forward. What would you like to explore?</p></div><div className="date-chip"><CalendarDays size={16} /> {new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</div></section>

              {notice && <div className="notice-banner" role="status"><CircleHelp size={17} /><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss"><X size={16} /></button></div>}

              <section className="research-start-card">
                <div className="start-card-copy"><div className="sparkle-box"><Sparkles size={20} /></div><div><span className="eyebrow light-eyebrow">YOUR AI RESEARCH ASSISTANT</span><h2>What are you researching today?</h2><p>Enter a topic or question. SCOLAR AI will look for relevant academic papers and help you understand them.</p></div></div>
                <form className="research-input-row" onSubmit={startResearch}><Search size={19} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="e.g. How can AI improve early disease detection?" aria-label="Research topic or question" /><button className="start-button" disabled={starting || !query.trim()}>{starting ? <LoaderCircle size={17} className="spin" /> : <><span>Start research</span><ArrowUpRight size={17} /></>}</button></form>
                <div className="start-hint"><ShieldCheck size={14} /> You stay in control. Review sources and findings before relying on them.</div>
              </section>

              <section className="section-heading"><div><span className="eyebrow">YOUR WORKSPACE</span><h2>A little progress, at a glance</h2></div><button className="text-button" onClick={loadWorkspace}>{loading ? <LoaderCircle size={15} className="spin" /> : "Refresh"} <ArrowUpRight size={15} /></button></section>
              <section className="stats-grid">
                <div className="stat-card"><div className="stat-top"><span>Research topics</span><div className="stat-icon violet"><Target size={18} /></div></div><strong>{loading ? "â€”" : stats.topics}</strong><small>Topics you're following</small></div>
                <div className="stat-card"><div className="stat-top"><span>Saved papers</span><div className="stat-icon blue"><BookOpen size={18} /></div></div><strong>{loading ? "â€”" : stats.papers}</strong><small>In your research library</small></div>
                <div className="stat-card"><div className="stat-top"><span>Upcoming deadlines</span><div className="stat-icon amber"><CalendarDays size={18} /></div></div><strong>{loading ? "â€”" : stats.deadlines}</strong><small>Still to be completed</small></div>
                <div className="stat-card"><div className="stat-top"><span>Agent runs</span><div className="stat-icon green"><Activity size={18} /></div></div><strong>{loading ? "â€”" : stats.runs}</strong><small>Research sessions recorded</small></div>
              </section>

              <section className="lower-grid">
                <div className="panel recent-panel"><div className="panel-heading"><div><h3>Recently discovered</h3><p>Your latest papers will appear here.</p></div><button className="icon-button" onClick={() => setSection("Research Library")} aria-label="Open research library"><ArrowUpRight size={18} /></button></div>
                  {papers.length ? <div className="paper-list">{papers.map(paper => <article className="paper-row" key={paper.id}><div className="paper-icon"><FileText size={18} /></div><div className="paper-info"><strong>{paper.title}</strong><small>{paper.authors?.slice(0, 3).join(", ") || paper.source || "Academic source"}{paper.publication_date ? ` Â· ${paper.publication_date}` : ""}</small></div><span className="paper-status">{paper.status || "Discovered"}</span></article>)}</div> : <div className="empty-state"><div className="empty-icon"><Library size={21} /></div><strong>Your library starts here</strong><p>When you discover or save academic papers, theyâ€™ll appear in this space.</p><button className="subtle-button" onClick={() => setSection("Literature Watch")}>Explore literature watch <ArrowUpRight size={15} /></button></div>}
                </div>
                <div className="panel next-panel"><div className="panel-heading"><div><h3>Your next steps</h3><p>A simple way to get started.</p></div><div className="next-icon"><GraduationCap size={19} /></div></div>
                  <div className="step-list"><div className="step-item"><span className="step-number">1</span><div><strong>Add a research topic</strong><p>Tell SCOLAR AI what you're studying.</p></div></div><div className="step-item"><span className="step-number">2</span><div><strong>Discover academic papers</strong><p>Find work from research sources.</p></div></div><div className="step-item"><span className="step-number">3</span><div><strong>Build your reading plan</strong><p>Organize papers, notes and deadlines.</p></div></div></div>
                  <button className="outline-button" onClick={() => setSection("Literature Watch")}>Set up literature watch <ArrowUpRight size={16} /></button>
                </div>
              </section>
              <footer className="page-footer"><span><Command size={14} /> SCOLAR AI</span><span>Research with clarity Â· Your work stays yours</span></footer>
            </>
          ) : section === "Literature Watch" ? (
            <LiteratureWatch />
          ) : section === "Agent Activity" ? (
            <AgentActivity />
          ) : section === "Research Library" ? (
            <ResearchLibrary />
          ) : section === "My Notes" ? (
            <MyNotes />
                   ) : section === "Deadlines" ? (
            <Deadlines />
          ) : section === "Reading Brief" ? (
            <ReadingBrief />
          ) : (
            <section className="coming-page"><div className="coming-icon">{(() => { const Icon = sectionIcon; return <Icon size={25} />; })()}</div><span className="eyebrow">YOUR RESEARCH WORKSPACE</span><h1>{section}</h1><p>This section is part of your SCOLAR AI workspace. We're building it around real research data and useful actionsâ€”not sample content.</p><div className="coming-note"><CheckCircle2 size={18} /><span>Your workspace is connected. This section will be enabled as its features are completed.</span></div><button className="outline-button" onClick={() => setSection("Overview")}>Back to overview <ArrowUpRight size={16} /></button></section>
          )}
        </div>
      </main>

      {utilityPanel && (
        <div className="utility-overlay" onMouseDown={event => {
          if (event.target === event.currentTarget) setUtilityPanel(null);
        }}>
          <section className="utility-dialog" role="dialog" aria-modal="true" aria-labelledby="utility-title">
            <div className="utility-dialog-head">
              <div>
                <span className="eyebrow">{utilityPanel === "help" ? "SCOLAR AI GUIDE" : "YOUR ACCOUNT"}</span>
                <h2 id="utility-title">{utilityPanel === "help" ? "Make the most of your workspace" : "Account & security"}</h2>
              </div>
              <button className="icon-button" onClick={() => setUtilityPanel(null)} aria-label="Close dialog"><X size={19} /></button>
            </div>

            {utilityPanel === "help" ? (
              <div className="utility-guide">
                <article><span>01</span><div><strong>Set up Literature Watch</strong><p>Add a research topic and a focused search question. Keep topics active to include them in scheduled monitoring.</p><button onClick={() => { setUtilityPanel(null); setSection("Literature Watch"); }}>Open Literature Watch <ArrowUpRight size={14} /></button></div></article>
                <article><span>02</span><div><strong>Discover and review papers</strong><p>Start a research run, then review its sources, analysis, saved papers and any reported issues.</p><button onClick={() => { setUtilityPanel(null); setSection("Agent Activity"); }}>View agent activity <ArrowUpRight size={14} /></button></div></article>
                <article><span>03</span><div><strong>Organize your research</strong><p>Save papers, write notes linked to papers, and track academic deadlines in one workspace.</p><button onClick={() => { setUtilityPanel(null); setSection("Research Library"); }}>Open research library <ArrowUpRight size={14} /></button></div></article>
                <article><span>04</span><div><strong>Generate a reading brief</strong><p>Generate a brief from your saved research. Check recommendations and source evidence before relying on them.</p><button onClick={() => { setUtilityPanel(null); setSection("Reading Brief"); }}>Open reading brief <ArrowUpRight size={14} /></button></div></article>
                <p className="utility-safety"><ShieldCheck size={16} /> AI-generated research is assistance, not academic verification. Check original papers and citations before using findings.</p>
              </div>
            ) : (
              <div className="utility-account">
                <div className="utility-account-row"><span className="workspace-avatar">{firstName.slice(0, 1).toUpperCase()}</span><div><strong>{firstName}</strong><p>{session.user?.email}</p></div></div>
                <div className="utility-detail"><span>Account status</span><strong><span className="status-dot" /> Signed in</strong></div>
                <div className="utility-detail"><span>Authentication</span><strong>Supabase Auth</strong></div>
                <div className="utility-detail"><span>Account created</span><strong>{session.user?.created_at ? new Date(session.user.created_at).toLocaleDateString() : "Not available"}</strong></div>
                <p className="utility-safety"><ShieldCheck size={16} /> Your workspace is scoped to your signed-in account. Never share your password or API keys.</p>
                <button className="utility-signout" onClick={() => { setUtilityPanel(null); void signOut(); }}><LogOut size={16} /> Sign out</button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default App;
