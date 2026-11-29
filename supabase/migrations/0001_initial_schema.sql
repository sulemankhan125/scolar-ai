create extension if not exists pgcrypto;

-- User profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Research topics and monitored sources
create table if not exists public.research_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  search_query text not null,
  keywords text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.watched_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_id uuid references public.research_topics(id) on delete set null,
  source_type text not null check (source_type in ('crossref','openalex','arxiv','keenable','url')),
  source_url text,
  enabled boolean not null default true,
  last_checked_at timestamptz,
  created_at timestamptz not null default now()
);

-- Research library
create table if not exists public.papers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_id uuid references public.research_topics(id) on delete set null,
  title text not null,
  abstract text,
  doi text,
  arxiv_id text,
  authors text[] not null default '{}',
  publication_date date,
  publication_year integer,
  venue text,
  publisher text,
  source text not null default 'unknown',
  source_url text,
  pdf_url text,
  full_text text,
  is_open_access boolean not null default false,
  relevance_score numeric(5,2),
  ai_summary text,
  key_findings text[] not null default '{}',
  limitations text[] not null default '{}',
  status text not null default 'discovered'
    check (status in ('discovered','saved','reading','read','archived')),
  discovered_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists papers_user_doi_unique
  on public.papers(user_id, doi) where doi is not null and doi <> '';
create unique index if not exists papers_user_arxiv_unique
  on public.papers(user_id, arxiv_id) where arxiv_id is not null and arxiv_id <> '';
create index if not exists papers_user_date_idx
  on public.papers(user_id, publication_date desc);
create index if not exists papers_user_topic_idx
  on public.papers(user_id, topic_id);

create table if not exists public.paper_authors (
  id uuid primary key default gen_random_uuid(),
  paper_id uuid not null references public.papers(id) on delete cascade,
  author_name text not null,
  author_order integer not null default 0
);

create table if not exists public.paper_references (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  paper_id uuid not null references public.papers(id) on delete cascade,
  cited_title text,
  cited_doi text,
  cited_url text,
  created_at timestamptz not null default now()
);

-- Notes, assignments and deadlines
create table if not exists public.research_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  paper_id uuid references public.papers(id) on delete set null,
  title text not null,
  content text not null default '',
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  course text,
  status text not null default 'pending'
    check (status in ('pending','in_progress','completed')),
  due_date timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.deadlines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  deadline_type text not null default 'custom',
  due_at timestamptz not null,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.reading_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  paper_id uuid references public.papers(id) on delete cascade,
  title text not null,
  scheduled_for date,
  duration_minutes integer,
  status text not null default 'planned'
    check (status in ('planned','in_progress','completed','skipped')),
  created_at timestamptz not null default now()
);

create table if not exists public.weekly_briefs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  week_end date not null,
  title text not null,
  content jsonb not null default '{}'::jsonb,
  generated_at timestamptz not null default now(),
  unique(user_id, week_start)
);

-- Agent execution, action trace and safety
create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_id uuid references public.research_topics(id) on delete set null,
  trigger_type text not null default 'manual',
  status text not null default 'queued'
    check (status in ('queued','running','completed','failed','cancel_requested','cancelled')),
  current_step text,
  progress integer not null default 0 check (progress between 0 and 100),
  summary text,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists agent_runs_user_created_idx
  on public.agent_runs(user_id, created_at desc);

create table if not exists public.agent_actions (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.agent_runs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  step text not null,
  tool_name text,
  status text not null default 'started'
    check (status in ('started','completed','failed','skipped','cancelled')),
  input_summary text,
  output_summary text,
  evidence jsonb not null default '{}'::jsonb,
  duration_ms integer,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  run_id uuid references public.agent_runs(id) on delete set null,
  event_type text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  message text not null,
  notification_type text not null default 'info',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Automatically create a profile for each new Auth user
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Enable Row Level Security
alter table public.profiles enable row level security;
alter table public.research_topics enable row level security;
alter table public.watched_sources enable row level security;
alter table public.papers enable row level security;
alter table public.paper_authors enable row level security;
alter table public.paper_references enable row level security;
alter table public.research_notes enable row level security;
alter table public.assignments enable row level security;
alter table public.deadlines enable row level security;
alter table public.reading_tasks enable row level security;
alter table public.weekly_briefs enable row level security;
alter table public.agent_runs enable row level security;
alter table public.agent_actions enable row level security;
alter table public.audit_logs enable row level security;
alter table public.notifications enable row level security;
alter table public.user_preferences enable row level security;

-- User-scoped access policies
create policy "Users manage own profile" on public.profiles
  for all using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Users manage own research topics" on public.research_topics
  for all using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users manage own watched sources" on public.watched_sources
  for all using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users manage own papers" on public.papers
  for all using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users view authors of own papers" on public.paper_authors
  for all using (
    exists (select 1 from public.papers p
      where p.id = paper_id and p.user_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.papers p
      where p.id = paper_id and p.user_id = (select auth.uid()))
  );

create policy "Users manage own paper references" on public.paper_references
  for all using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users manage own notes" on public.research_notes
  for all using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users manage own assignments" on public.assignments
  for all using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users manage own deadlines" on public.deadlines
  for all using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users manage own reading tasks" on public.reading_tasks
  for all using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users manage own weekly briefs" on public.weekly_briefs
  for all using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users manage own agent runs" on public.agent_runs
  for all using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users view own agent actions" on public.agent_actions
  for all using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users view own audit logs" on public.audit_logs
  for all using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users manage own notifications" on public.notifications
  for all using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users manage own preferences" on public.user_preferences
  for all using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Helpful indexes
create index if not exists topics_user_active_idx on public.research_topics(user_id, is_active);
create index if not exists sources_user_enabled_idx on public.watched_sources(user_id, enabled);
create index if not exists notes_user_updated_idx on public.research_notes(user_id, updated_at desc);
create index if not exists deadlines_user_due_idx on public.deadlines(user_id, due_at);
create index if not exists actions_run_created_idx on public.agent_actions(run_id, created_at);
create index if not exists notifications_user_created_idx on public.notifications(user_id, created_at desc);
