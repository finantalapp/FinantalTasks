-- Notifications: event-driven ones by trigger, daily ones by pg_cron.

create function private.notify(
  p_user uuid, p_kind public.notification_kind, p_task uuid, p_payload jsonb, p_key text default null
) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, task_id, payload, dedupe_key)
  select p.id, p_kind, p_task, p_payload, p_key from public.profiles p
  where p.id = p_user and p.is_active and p.id is distinct from auth.uid()
  on conflict (user_id, dedupe_key) do nothing
$$;

create function private.task_payload(t public.tasks) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('number', t.number, 'title', t.title, 'due_on', t.due_on,
    'actor', (select full_name from public.profiles where id = coalesce(auth.uid(), t.assigner_id)))
$$;

create function private.tasks_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.notify(new.assignee_id, 'task_assigned', new.id, private.task_payload(new));
    return null;
  end if;
  if new.assignee_id <> old.assignee_id then
    perform private.notify(new.assignee_id, 'task_assigned', new.id, private.task_payload(new));
  end if;
  if new.status <> old.status and new.status in ('completed', 'paused') then
    perform private.notify(new.assigner_id, ('task_' || new.status)::public.notification_kind,
      new.id, private.task_payload(new));
  end if;
  return null;
end $$;

create trigger tasks_notify after insert or update on public.tasks
for each row execute function private.tasks_notify();

create function private.notes_notify() returns trigger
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
    from (select distinct u from unnest(array[t.assignee_id, t.assigner_id]) u
          where u is not null and u <> new.author_id) x;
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

create trigger notes_notify after insert or update on public.notes
for each row execute function private.notes_notify();

-- Safe to run as often as wanted: the dedupe key allows each notice once.
create function private.send_scheduled_notifications(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.app_settings;
  v_local timestamp;
begin
  select * into s from public.app_settings;
  v_local := p_now at time zone s.timezone;

  perform private.notify(u, 'task_overdue', t.id, private.task_payload(t), 'overdue:' || t.id || ':' || t.due_on)
  from public.tasks t, lateral (select distinct u from unnest(array[t.assignee_id, t.assigner_id]) u) x
  where t.status <> 'completed' and t.due_on < v_local::date;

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

create extension if not exists pg_cron;
select cron.schedule('finantal-tasks-notifications', '*/15 * * * *',
  'select private.send_scheduled_notifications()');
