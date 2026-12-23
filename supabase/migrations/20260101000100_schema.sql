-- Finantal Tasks — tables, enums and indexes.

create schema if not exists private;

-- Nothing is reachable through the API unless a later migration grants it.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges revoke execute on functions from public;

create type public.user_role as enum ('admin', 'supervisor', 'developer');
create type public.task_status as enum ('not_started', 'in_progress', 'paused', 'completed');
create type public.task_priority as enum ('low', 'medium', 'high', 'urgent');
create type public.note_kind as enum ('note', 'blocker', 'support');
create type public.report_status as enum ('draft', 'approved');
create type public.notification_kind as enum (
  'task_assigned', 'task_completed', 'task_paused', 'task_overdue',
  'note_added', 'blocker_added', 'support_requested', 'note_resolved', 'report_reminder'
);

-- One row of team-wide settings.
create table public.app_settings (
  id boolean primary key default true check (id),
  timezone text not null default 'Asia/Riyadh',
  reminder_time time not null default '16:00',
  -- PostgreSQL day-of-week numbers: 0 = Sunday … 6 = Saturday
  work_days smallint[] not null default '{0,1,2,3,4}'
    check (work_days <@ '{0,1,2,3,4,5,6}'::smallint[] and cardinality(work_days) > 0)
);
insert into public.app_settings default values;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 80),
  email text not null,
  job_title text not null default '' check (char_length(job_title) <= 80),
  role public.user_role not null default 'developer',
  -- Accounts start locked; only an administrator activates them.
  is_active boolean not null default false,
  must_change_password boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  title text not null check (char_length(btrim(title)) between 3 and 160),
  description text not null default '' check (char_length(description) <= 5000),
  -- No cascade: people with work history are deactivated, never deleted.
  assignee_id uuid not null references public.profiles (id),
  assigner_id uuid not null default auth.uid() references public.profiles (id),
  received_on date not null default current_date,
  due_on date,
  priority public.task_priority not null default 'medium',
  status public.task_status not null default 'not_started',
  progress smallint not null default 0 check (progress between 0 and 100),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_due_after_received check (due_on is null or due_on >= received_on),
  constraint tasks_completed_is_100 check ((status = 'completed') = (progress = 100))
);
create index tasks_assignee_status_idx on public.tasks (assignee_id, status);
create index tasks_assigner_idx on public.tasks (assigner_id);
create index tasks_open_due_idx on public.tasks (due_on) where status <> 'completed';

-- Append-only change log, written by triggers only.
create table public.task_events (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.tasks (id) on delete cascade,
  actor_id uuid references public.profiles (id),
  field text not null,
  old_value text,
  new_value text,
  created_at timestamptz not null default now()
);
create index task_events_task_idx on public.task_events (task_id, id desc);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  task_id uuid references public.tasks (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id),
  kind public.note_kind not null default 'note',
  body text not null check (char_length(btrim(body)) between 2 and 3000),
  is_resolved boolean not null default false,
  resolved_by uuid references public.profiles (id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index notes_task_idx on public.notes (task_id, created_at desc);
create index notes_author_idx on public.notes (author_id, created_at desc);
create index notes_open_idx on public.notes (kind, created_at desc) where not is_resolved;

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  uploader_id uuid not null default auth.uid() references public.profiles (id),
  name text not null check (char_length(name) between 1 and 200),
  path text not null unique,
  size_bytes bigint not null check (size_bytes between 1 and 20971520),
  mime_type text not null default 'application/octet-stream',
  created_at timestamptz not null default now(),
  constraint attachments_path_in_task check (path like task_id::text || '/%')
);
create index attachments_task_idx on public.attachments (task_id);
create index attachments_uploader_idx on public.attachments (uploader_id);

create table public.daily_reports (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.profiles (id),
  report_date date not null,
  status public.report_status not null default 'draft',
  summary text not null default '' check (char_length(summary) <= 3000),
  -- Self-contained copy of the report, frozen at approval.
  snapshot jsonb,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (author_id, report_date),
  constraint daily_reports_snapshot_when_approved check (
    (status = 'approved') = (snapshot is not null and approved_at is not null)
  )
);
create index daily_reports_date_idx on public.daily_reports (report_date desc);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.notification_kind not null,
  task_id uuid references public.tasks (id) on delete cascade,
  payload jsonb not null default '{}',
  -- Makes scheduled notifications idempotent.
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_user_idx on public.notifications (user_id, id desc);
create index notifications_task_idx on public.notifications (task_id);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
