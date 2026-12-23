-- Identity helpers and the business rules enforced by triggers.

-- Role of the caller, or null when signed out or deactivated.
-- Read from the table on every request, so a role change applies immediately.
create function private.my_role() returns public.user_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() in ('admin', 'supervisor'), false)
$$;

create function private.can_access_task(p_task uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_staff() or (
    private.my_role() is not null
    and exists (select 1 from public.tasks where id = p_task and assignee_id = auth.uid())
  )
$$;

-- Today in the team's time zone.
create function private.today() returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone timezone)::date from public.app_settings
$$;

-- Accounts -------------------------------------------------------------------

create function private.on_auth_user_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Always a locked developer, whatever metadata the sign-up carried.
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    case when char_length(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', ''))) between 2 and 80
      then btrim(new.raw_user_meta_data ->> 'full_name')
      else left(split_part(coalesce(new.email, 'member'), '@', 1) || '--', 80) end,
    coalesce(new.email, '')
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function private.on_auth_user_created();

create function private.profiles_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and old.is_active and (new.role <> 'admin' or not new.is_active) then
    -- Serialise admin changes so two admins cannot demote each other at once.
    perform pg_advisory_xact_lock(hashtext('finantal.last_admin'));
    if not exists (
      select 1 from public.profiles where role = 'admin' and is_active and id <> old.id
    ) then
      raise exception 'last_admin';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
for each row execute function private.profiles_guard();

create function private.settings_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'invalid_timezone';
  end if;
  return new;
end $$;

create trigger settings_guard before update of timezone on public.app_settings
for each row execute function private.settings_guard();

-- Tasks ----------------------------------------------------------------------

create function private.tasks_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.assigner_id := auth.uid(); end if;
  else
    -- Developers may only move their own work forward.
    if auth.uid() is not null and not private.is_staff() and (
      new.title, new.description, new.assignee_id, new.received_on, new.due_on, new.priority
    ) is distinct from (
      old.title, old.description, old.assignee_id, old.received_on, old.due_on, old.priority
    ) then
      raise exception 'forbidden_task_fields' using errcode = '42501';
    end if;
    new.assigner_id := old.assigner_id;
    new.created_at := old.created_at;
    new.updated_at := now();
  end if;

  if (tg_op = 'INSERT' or new.assignee_id <> old.assignee_id) and not exists (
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

create trigger tasks_guard before insert or update on public.tasks
for each row execute function private.tasks_guard();

create function private.tasks_log() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
  n jsonb := to_jsonb(new);
  f text;
begin
  if tg_op = 'INSERT' then
    insert into public.task_events (task_id, actor_id, field, new_value)
    values (new.id, coalesce(auth.uid(), new.assigner_id), 'created', new.title);
    return null;
  end if;
  foreach f in array array['title','description','assignee_id','received_on','due_on','priority','status','progress'] loop
    if o -> f is distinct from n -> f then
      insert into public.task_events (task_id, actor_id, field, old_value, new_value)
      values (new.id, auth.uid(), f,
        case when f = 'description' then null
             when f = 'assignee_id' then (select full_name from public.profiles where id = old.assignee_id)
             else o ->> f end,
        case when f = 'description' then null
             when f = 'assignee_id' then (select full_name from public.profiles where id = new.assignee_id)
             else n ->> f end);
    end if;
  end loop;
  return null;
end $$;

create trigger tasks_log after insert or update on public.tasks
for each row execute function private.tasks_log();

-- Notes ----------------------------------------------------------------------

create function private.notes_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.author_id := auth.uid(); end if;
    new.is_resolved := coalesce(new.is_resolved, false) and auth.uid() is null;
  end if;
  if new.is_resolved and (tg_op = 'INSERT' or not old.is_resolved) then
    new.resolved_by := coalesce(auth.uid(), new.resolved_by);
    new.resolved_at := coalesce(new.resolved_at, now());
  elsif not new.is_resolved then
    new.resolved_by := null;
    new.resolved_at := null;
  end if;
  return new;
end $$;

create trigger notes_guard before insert or update on public.notes
for each row execute function private.notes_guard();
