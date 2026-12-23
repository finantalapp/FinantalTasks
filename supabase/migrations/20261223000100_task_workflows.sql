-- Four ways for a task to start: assigned, available to claim, self-started, proposed for approval.
-- Additive: existing tasks become 'assigned' with no approval needed, and approved reports are not touched.

create type public.task_origin as enum ('assigned', 'available', 'self', 'proposed');
-- Kept apart from task_status: approval says whether work may start, status says how far it has got.
create type public.approval_status as enum ('not_required', 'pending', 'changes_requested', 'approved', 'rejected');

alter type public.notification_kind add value 'task_available';
alter type public.notification_kind add value 'task_claimed';
alter type public.notification_kind add value 'task_released';
alter type public.notification_kind add value 'self_task_created';
alter type public.notification_kind add value 'proposal_submitted';
alter type public.notification_kind add value 'proposal_approved';
alter type public.notification_kind add value 'proposal_returned';
alter type public.notification_kind add value 'proposal_rejected';

alter table public.tasks
  alter column assignee_id drop not null,
  add column origin public.task_origin not null default 'assigned',
  add column approval public.approval_status not null default 'not_required',
  add column reviewed_by uuid references public.profiles (id),
  add column reviewed_at timestamptz,
  add column review_note text not null default '' check (char_length(review_note) <= 1000),
  add constraint tasks_only_proposals_need_approval check ((origin = 'proposed') = (approval <> 'not_required')),
  add constraint tasks_unapproved_not_started check (approval in ('not_required', 'approved') or status = 'not_started'),
  add constraint tasks_unclaimed_not_started check (assignee_id is not null or (origin = 'available' and status = 'not_started')),
  add constraint tasks_reason_given check (approval not in ('changes_requested', 'rejected') or btrim(review_note) <> '');
create index tasks_unclaimed_idx on public.tasks (number) where assignee_id is null;
create index tasks_proposals_idx on public.tasks (approval, number) where origin = 'proposed';
create index tasks_reviewed_by_idx on public.tasks (reviewed_by) where reviewed_by is not null;

-- Reading is wider than working: unclaimed tasks are open to every active member.
create function private.can_view_task(p_task uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_access_task(p_task) or (
    private.my_role() is not null
    and exists (select 1 from public.tasks where id = p_task and assignee_id is null)
  )
$$;

-- Rules ------------------------------------------------------------------------

create or replace function private.tasks_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.assigner_id := auth.uid(); end if;
    if new.origin = 'proposed' and new.approval = 'not_required' then new.approval := 'pending'; end if;
  else
    if auth.uid() is not null and not private.is_staff() then
      if old.assignee_id is null then
        -- Only claim_task() gets here; RLS hides unclaimed rows from direct updates.
        if new.assignee_id is distinct from auth.uid()
          or (new.title, new.description, new.due_on, new.priority)
            is distinct from (old.title, old.description, old.due_on, old.priority) then
          raise exception 'forbidden_task_fields' using errcode = '42501';
        end if;
      elsif new.assignee_id is null and old.assignee_id = auth.uid() and old.origin = 'available'
        and (new.title, new.description, new.received_on, new.due_on, new.priority)
          is not distinct from (old.title, old.description, old.received_on, old.due_on, old.priority) then
        null;                       -- release_task(); RLS refuses the same change made directly
      elsif new.assignee_id is not distinct from old.assignee_id and old.approval = 'changes_requested' then
        new.approval := 'pending';  -- saving a returned proposal sends it back for review
      elsif new.assignee_id is not distinct from old.assignee_id and old.origin = 'self' and old.assigner_id = auth.uid() then
        null;                       -- people may edit the tasks they started themselves
      elsif (new.title, new.description, new.assignee_id, new.received_on, new.due_on, new.priority)
        is distinct from (old.title, old.description, old.assignee_id, old.received_on, old.due_on, old.priority) then
        raise exception 'forbidden_task_fields' using errcode = '42501';
      end if;
    end if;
    if new.assignee_id is distinct from old.assignee_id and old.approval not in ('not_required', 'approved') then
      raise exception 'task_not_approved';
    end if;
    new.origin := old.origin;
    new.assigner_id := old.assigner_id;
    new.created_at := old.created_at;
    new.updated_at := now();
  end if;

  if new.assignee_id is not null and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id) and not exists (
    select 1 from public.profiles where id = new.assignee_id and is_active
  ) then
    raise exception 'inactive_assignee';
  end if;

  -- Keep status and progress telling the same story.
  if tg_op = 'UPDATE' and old.status = 'completed' and new.status <> 'completed' then
    if new.progress = 100 then new.progress := 90; end if;            -- reopened
  elsif new.status = 'completed' and (tg_op = 'INSERT' or old.status <> 'completed') then
    new.progress := 100;                                              -- marked done
  elsif new.progress = 100 then
    new.status := 'completed';                                        -- reached 100%
  elsif new.status = 'completed' then
    new.status := 'in_progress';                                      -- pulled back below 100%
  end if;
  if new.status = 'not_started' and new.progress > 0 then
    if tg_op = 'UPDATE' and new.status <> old.status then new.progress := 0;
    else new.status := 'in_progress'; end if;
  end if;

  if new.status <> 'completed' then new.completed_at := null;
  elsif new.completed_at is null then new.completed_at := now(); end if;
  return new;
end $$;

create or replace function private.tasks_log() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
  n jsonb := to_jsonb(new);
  f text;
  v_claimed boolean;
  v_reviewed boolean;
begin
  if tg_op = 'INSERT' then
    insert into public.task_events (task_id, actor_id, field, old_value, new_value)
    values (new.id, coalesce(auth.uid(), new.assigner_id), 'created', new.origin, new.title);
    return null;
  end if;
  v_claimed := old.assignee_id is null and new.assignee_id = auth.uid();
  v_reviewed := old.approval = 'pending' and new.approval <> 'pending';
  foreach f in array array['title','description','assignee_id','received_on','due_on','priority','status','progress','approval'] loop
    -- Claiming and approving set the received date themselves; that needs no line of its own.
    continue when f = 'received_on' and (v_claimed or v_reviewed);
    if o -> f is distinct from n -> f then
      insert into public.task_events (task_id, actor_id, field, old_value, new_value)
      values (new.id, auth.uid(), case when f = 'assignee_id' and v_claimed then 'claimed' else f end,
        case when f = 'description' then null
             when f = 'assignee_id' then (select full_name from public.profiles where id = old.assignee_id)
             else o ->> f end,
        case when f = 'description' then null
             when f = 'assignee_id' then (select full_name from public.profiles where id = new.assignee_id)
             else n ->> f end);
    end if;
  end loop;
  -- review_note holds only the latest decision; the log keeps every one.
  if v_reviewed and new.review_note <> '' then
    insert into public.task_events (task_id, actor_id, field, new_value)
    values (new.id, auth.uid(), 'review_note', new.review_note);
  end if;
  return null;
end $$;

-- Actions ----------------------------------------------------------------------

-- The WHERE clause is re-checked after waiting for the row lock, so of any number of
-- simultaneous claims exactly one finds the task still unclaimed.
create function public.claim_task(p_task uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() is distinct from 'developer' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.tasks set assignee_id = auth.uid(),
    received_on = case when due_on < private.today() then received_on else private.today() end
  where id = p_task and origin = 'available' and assignee_id is null;
  if not found then raise exception 'already_claimed'; end if;
end $$;

-- Puts a claimed task back on offer, as long as work on it has not started.
create function public.release_task(p_task uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() is distinct from 'developer' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.tasks set assignee_id = null
  where id = p_task and origin = 'available' and assignee_id = auth.uid() and status = 'not_started';
  if not found then
    if exists (select 1 from public.tasks where id = p_task and origin = 'available' and assignee_id = auth.uid()) then
      raise exception 'release_started';
    end if;
    raise exception 'forbidden' using errcode = '42501';
  end if;
end $$;

-- Same pattern as claiming: two supervisors cannot decide the same submission.
create function public.review_task(p_task uuid, p_decision public.approval_status, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_decision is null or p_decision not in ('approved', 'changes_requested', 'rejected') then
    raise exception 'invalid';
  end if;
  if p_decision <> 'approved' and btrim(coalesce(p_note, '')) = '' then raise exception 'reason_required'; end if;
  update public.tasks set approval = p_decision, review_note = btrim(coalesce(p_note, '')),
    reviewed_by = auth.uid(), reviewed_at = now(),
    received_on = case when p_decision <> 'approved' or due_on < private.today() then received_on else private.today() end
  where id = p_task and approval = 'pending';
  if not found then raise exception 'already_reviewed'; end if;
end $$;

-- Notifications ------------------------------------------------------------------

-- Staff behind a task: whoever assigned or published it, and whoever approved it.
create function private.task_watchers(t public.tasks) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.profiles where id in (t.assigner_id, t.reviewed_by) and role in ('admin', 'supervisor')
$$;

create or replace function private.tasks_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_payload jsonb := private.task_payload(new);
begin
  if new.assignee_id is null and (tg_op = 'INSERT' or old.assignee_id is not null) then
    perform private.notify(id, 'task_available', new.id, v_payload)
    from public.profiles where role = 'developer' and is_active;
    if tg_op = 'UPDATE' and old.assignee_id = auth.uid() then
      perform private.notify(w, 'task_released', new.id, v_payload) from private.task_watchers(new) w;
    end if;
  elsif tg_op = 'UPDATE' and old.assignee_id is null and new.assignee_id is not null then
    -- No longer on offer to anyone else.
    update public.notifications set read_at = now()
    where task_id = new.id and kind = 'task_available' and read_at is null;
  end if;

  if tg_op = 'UPDATE' and old.assignee_id is null and new.assignee_id = auth.uid() then
    perform private.notify(w, 'task_claimed', new.id, v_payload) from private.task_watchers(new) w;
  elsif new.assignee_id is not null and (
    (tg_op = 'INSERT' and new.origin in ('assigned', 'available'))
    or (tg_op = 'UPDATE' and new.assignee_id is distinct from old.assignee_id)) then
    perform private.notify(new.assignee_id, 'task_assigned', new.id, v_payload);
  end if;

  if tg_op = 'INSERT' and new.origin = 'self' then
    perform private.notify(id, 'self_task_created', new.id, v_payload)
    from public.profiles where role in ('admin', 'supervisor') and is_active;
  end if;

  if new.approval = 'pending' and (tg_op = 'INSERT' or old.approval <> 'pending') then
    perform private.notify(id, 'proposal_submitted', new.id, v_payload)
    from public.profiles where role in ('admin', 'supervisor') and is_active;
  elsif tg_op = 'UPDATE' and old.approval = 'pending' and new.approval <> 'pending' then
    update public.notifications set read_at = now()
    where task_id = new.id and kind = 'proposal_submitted' and read_at is null;
    perform private.notify(new.assignee_id,
      (case new.approval when 'approved' then 'proposal_approved' when 'rejected' then 'proposal_rejected'
        else 'proposal_returned' end)::public.notification_kind,
      new.id, v_payload || jsonb_build_object('body', left(new.review_note, 160)));
  end if;

  if tg_op = 'UPDATE' and new.status <> old.status and new.status in ('completed', 'paused') then
    perform private.notify(w, ('task_' || new.status)::public.notification_kind, new.id, v_payload)
    from private.task_watchers(new) w;
  end if;
  return null;
end $$;

create or replace function private.notes_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  t public.tasks;
  v_payload jsonb;
begin
  if new.task_id is not null then select * into t from public.tasks where id = new.task_id; end if;
  v_payload := jsonb_build_object('number', t.number, 'title', t.title, 'body', left(new.body, 160),
    'actor', (select full_name from public.profiles where id = coalesce(auth.uid(), new.author_id)));

  if tg_op = 'UPDATE' then
    if new.is_resolved and not old.is_resolved then
      perform private.notify(new.author_id, 'note_resolved', new.task_id, v_payload);
    end if;
  elsif new.kind = 'note' then
    perform private.notify(u, 'note_added', new.task_id, v_payload)
    from (select t.assignee_id as u union select private.task_watchers(t)) x
    where u is not null and u <> new.author_id;
  else
    perform private.notify(p.id,
      (case new.kind when 'support' then 'support_requested' else 'blocker_added' end)::public.notification_kind,
      new.task_id, v_payload)
    from public.profiles p
    where p.is_active and p.id <> new.author_id
      and (p.role in ('admin', 'supervisor') or p.id = t.assignee_id);
  end if;
  return null;
end $$;

create or replace function private.send_scheduled_notifications(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.app_settings;
  v_local timestamp;
begin
  select * into s from public.app_settings;
  v_local := p_now at time zone s.timezone;

  perform private.notify(u, 'task_overdue', t.id, private.task_payload(t), 'overdue:' || t.id || ':' || t.due_on)
  from public.tasks t, lateral (select t.assignee_id as u union select private.task_watchers(t)) x
  where t.status <> 'completed' and t.due_on < v_local::date
    and t.approval in ('not_required', 'approved') and u is not null;

  if extract(dow from v_local)::smallint = any (s.work_days) and v_local::time >= s.reminder_time then
    perform private.notify(p.id, 'report_reminder', null,
      jsonb_build_object('date', v_local::date), 'report:' || v_local::date)
    from public.profiles p
    where p.role = 'developer' and p.is_active and not exists (
      select 1 from public.daily_reports r
      where r.author_id = p.id and r.report_date = v_local::date and r.status = 'approved'
    );
  end if;

  delete from public.notifications where created_at < p_now - interval '90 days' and read_at is not null;
end $$;

-- Reports and dashboard ----------------------------------------------------------
-- Every task a person may work on, however it started; proposals only once approved.
create or replace function private.build_report(p_author uuid, p_date date, p_summary text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with day as (
    select p_date::timestamp at time zone timezone as starts,
           (p_date + 1)::timestamp at time zone timezone as ends
    from public.app_settings
  ),
  report_tasks as (
    select t.*,
      (select e.old_value::int from public.task_events e, day
        where e.task_id = t.id and e.field = 'progress'
          and e.created_at >= day.starts and e.created_at < day.ends
        order by e.id limit 1) as progress_before
    from public.tasks t, day
    where t.assignee_id = p_author
      and t.approval in ('not_required', 'approved')
      and t.received_on <= p_date
      and (t.status <> 'completed' or t.completed_at >= day.starts)
  ),
  report_notes as (
    select n.*, t.number, t.title
    from public.notes n left join public.tasks t on t.id = n.task_id, day
    where n.author_id = p_author and n.created_at < day.ends
      -- today's notes, plus anything still blocking from earlier days
      and (n.created_at >= day.starts or (n.kind <> 'note' and not n.is_resolved))
  )
  select jsonb_build_object(
    'version', 1,
    'date', p_date,
    'author', (select jsonb_build_object('id', id, 'name', full_name, 'job_title', job_title)
               from public.profiles where id = p_author),
    'summary', btrim(p_summary),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object(
        'number', number, 'title', title, 'origin', origin, 'status', status, 'priority', priority,
        'progress', progress, 'progress_before', coalesce(progress_before, progress),
        'received_on', received_on, 'due_on', due_on,
        'overdue', status <> 'completed' and due_on is not null and due_on < p_date
      ) order by array_position(array['completed','in_progress','paused','not_started']::public.task_status[], status),
                 priority desc, number) from report_tasks), '[]'),
    'notes', coalesce((select jsonb_agg(jsonb_build_object(
        'kind', kind, 'body', body, 'task_number', number, 'task_title', title,
        'resolved', is_resolved, 'created_at', created_at
      ) order by kind desc, created_at) from report_notes), '[]')
  )
$$;

create or replace function public.dashboard() returns jsonb
language sql stable security invoker set search_path = '' as $$
  with s as (select private.today() as today, work_days from public.app_settings),
  t as (
    select tasks.*, (status <> 'completed' and due_on < s.today) is true as overdue
    from public.tasks, s
    where approval in ('not_required', 'approved')
      -- Developers can also read unclaimed tasks, which are not their work yet.
      and (private.is_staff() or assignee_id = auth.uid())
  ),
  days as (
    select d::date as day from s, generate_series(s.today - 20, s.today, interval '1 day') d
    where extract(dow from d)::smallint = any (s.work_days)
    order by d desc limit 10
  )
  select jsonb_build_object(
    'today', (select today from s),
    'total', (select count(*) from t),
    'not_started', (select count(*) from t where status = 'not_started'),
    'in_progress', (select count(*) from t where status = 'in_progress'),
    'paused', (select count(*) from t where status = 'paused'),
    'completed', (select count(*) from t where status = 'completed'),
    'overdue', (select count(*) from t where overdue),
    'open_progress', (select coalesce(round(avg(progress)), 0) from t where status <> 'completed'),
    'open_support', (select count(*) from public.notes where kind = 'support' and not is_resolved),
    'open_blockers', (select count(*) from public.notes where kind = 'blocker' and not is_resolved),
    'members', coalesce((select jsonb_agg(m order by m ->> 'name') from (
      select jsonb_build_object(
        'id', p.id, 'name', p.full_name,
        'open', count(t.id) filter (where t.status <> 'completed'),
        'overdue', count(t.id) filter (where t.overdue),
        'completed', count(t.id) filter (where t.status = 'completed'),
        'progress', coalesce(round(avg(t.progress) filter (where t.status <> 'completed')), 0),
        'reports', (select coalesce(jsonb_agg(jsonb_build_object(
            'date', d.day, 'id', r.id, 'expected', d.day >= (p.created_at at time zone 'UTC')::date
          ) order by d.day), '[]')
          from days d left join public.daily_reports r
            on r.author_id = p.id and r.report_date = d.day and r.status = 'approved')
      ) as m
      from public.profiles p left join t on t.assignee_id = p.id
      where p.is_active and p.role = 'developer' and (private.is_staff() or p.id = auth.uid())
      group by p.id
    ) x), '[]')
  )
$$;

-- Access -------------------------------------------------------------------------

revoke all on function private.can_view_task(uuid), private.task_watchers(public.tasks),
  public.claim_task(uuid), public.release_task(uuid), public.review_task(uuid, public.approval_status, text) from public, anon, authenticated;
grant execute on function private.can_view_task(uuid), public.claim_task(uuid), public.release_task(uuid),
  public.review_task(uuid, public.approval_status, text) to authenticated;

-- origin is chosen once; approval and the review fields change only through review_task().
grant insert (origin) on public.tasks to authenticated;

alter policy "staff read all, assignee reads own" on public.tasks
  using ((select private.is_staff()) or (
    (select private.my_role()) is not null and (assignee_id = (select auth.uid()) or assignee_id is null)));
alter policy "staff read all, assignee reads own" on public.tasks rename to "staff read all, others own and unclaimed";

drop policy "staff create tasks" on public.tasks;
create policy "staff assign or publish, developers start or propose" on public.tasks for insert to authenticated
  with check (case (select private.my_role())
    when 'developer' then origin in ('self', 'proposed') and assignee_id = (select auth.uid())
    else (select private.is_staff()) and origin in ('assigned', 'available') end);

alter policy "read log of accessible tasks" on public.task_events
  using ((select private.is_staff()) or private.can_view_task(task_id));
alter policy "read notes" on public.notes
  using ((select private.is_staff()) or (
    (select private.my_role()) is not null
    and (author_id = (select auth.uid()) or private.can_view_task(task_id))));
alter policy "read attachments" on public.attachments using (private.can_view_task(task_id));
alter policy "read task files" on storage.objects
  using (bucket_id = 'task-files' and private.can_view_task(private.file_task(name)));
