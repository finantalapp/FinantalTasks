-- Daily reports: composed from tasks, frozen on approval.

create function private.build_report(p_author uuid, p_date date, p_summary text) returns jsonb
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
        'number', number, 'title', title, 'status', status, 'priority', priority,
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

create function private.assert_can_report(p_date date) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.my_role() is distinct from 'developer' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- Yesterday stays open so a report can be closed after midnight.
  if p_date is null or p_date > private.today() or p_date < private.today() - 1 then
    raise exception 'report_date_closed';
  end if;
end $$;

-- What the report would contain if approved now.
create function public.report_preview(p_date date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.assert_can_report(p_date);
  return private.build_report(auth.uid(), p_date, coalesce(
    (select summary from public.daily_reports where author_id = auth.uid() and report_date = p_date), ''));
end $$;

create function public.save_report_draft(p_date date, p_summary text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_can_report(p_date);
  insert into public.daily_reports as r (author_id, report_date, summary)
  values (auth.uid(), p_date, coalesce(p_summary, ''))
  on conflict (author_id, report_date) do update set summary = excluded.summary;
end $$;

-- The snapshot is built here, never accepted from the client.
create function public.approve_report(p_date date, p_summary text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform public.save_report_draft(p_date, p_summary);
  update public.daily_reports
  set status = 'approved', approved_at = now(),
      snapshot = private.build_report(auth.uid(), p_date, coalesce(p_summary, ''))
  where author_id = auth.uid() and report_date = p_date
  returning id into v_id;
  -- The reminder has served its purpose.
  update public.notifications set read_at = now()
  where user_id = auth.uid() and dedupe_key = 'report:' || p_date and read_at is null;
  return v_id;
end $$;

-- Approved reports are immutable for every role, the service role included.
create function private.reports_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'approved' then raise exception 'report_already_approved'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger reports_immutable before update or delete on public.daily_reports
for each row execute function private.reports_immutable();

-- Dashboard figures. Runs as the caller, so RLS decides what is counted:
-- the whole team for staff, only their own work for developers.
create function public.dashboard() returns jsonb
language sql stable security invoker set search_path = '' as $$
  with s as (select private.today() as today, work_days from public.app_settings),
  t as (
    select tasks.*, (status <> 'completed' and due_on < s.today) is true as overdue
    from public.tasks, s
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
