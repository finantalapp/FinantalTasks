-- Row level security, column grants and storage policies.
-- Two locks on every door: the GRANT says which columns, the policy says which rows.

alter table public.app_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.task_events enable row level security;
alter table public.notes enable row level security;
alter table public.attachments enable row level security;
alter table public.daily_reports enable row level security;
alter table public.notifications enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

grant usage on schema private to authenticated;
grant execute on function private.my_role(), private.is_staff(), private.can_access_task(uuid), private.today()
  to authenticated;
grant execute on function public.report_preview(date), public.save_report_draft(date, text),
  public.approve_report(date, text), public.dashboard() to authenticated;

-- Settings
grant select, update (timezone, reminder_time, work_days) on public.app_settings to authenticated;
create policy "members read settings" on public.app_settings for select to authenticated
  using ((select private.my_role()) is not null);
create policy "admins change settings" on public.app_settings for update to authenticated
  using ((select private.my_role()) = 'admin') with check ((select private.my_role()) = 'admin');

-- Profiles: no insert or delete through the API; accounts come from the admin service only.
grant select, update (full_name, job_title, role, is_active) on public.profiles to authenticated;
create policy "members read team, everyone reads self" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.my_role()) is not null);
create policy "admins change profiles" on public.profiles for update to authenticated
  using ((select private.my_role()) = 'admin') with check ((select private.my_role()) = 'admin');

-- Tasks
grant select, delete,
  insert (title, description, assignee_id, received_on, due_on, priority),
  update (title, description, assignee_id, received_on, due_on, priority, status, progress)
  on public.tasks to authenticated;
create policy "staff read all, assignee reads own" on public.tasks for select to authenticated
  using ((select private.is_staff()) or (assignee_id = (select auth.uid()) and (select private.my_role()) is not null));
create policy "staff create tasks" on public.tasks for insert to authenticated
  with check ((select private.is_staff()));
create policy "staff or assignee update" on public.tasks for update to authenticated
  using ((select private.is_staff()) or (assignee_id = (select auth.uid()) and (select private.my_role()) is not null))
  with check ((select private.is_staff()) or (assignee_id = (select auth.uid()) and (select private.my_role()) is not null));
create policy "admins delete tasks" on public.tasks for delete to authenticated
  using ((select private.my_role()) = 'admin');

-- Change log: read only
grant select on public.task_events to authenticated;
create policy "read log of accessible tasks" on public.task_events for select to authenticated
  using ((select private.is_staff()) or private.can_access_task(task_id));

-- Notes
grant select, insert (task_id, kind, body), update (is_resolved) on public.notes to authenticated;
create policy "read notes" on public.notes for select to authenticated
  using ((select private.is_staff()) or (
    (select private.my_role()) is not null
    and (author_id = (select auth.uid()) or private.can_access_task(task_id))));
create policy "write notes" on public.notes for insert to authenticated
  with check (author_id = (select auth.uid()) and (select private.my_role()) is not null
    and (task_id is null or private.can_access_task(task_id)));
create policy "staff or author resolve" on public.notes for update to authenticated
  using ((select private.is_staff()) or (author_id = (select auth.uid()) and (select private.my_role()) is not null))
  with check ((select private.is_staff()) or (author_id = (select auth.uid()) and (select private.my_role()) is not null));

-- Attachments
grant select, delete, insert (task_id, name, path, size_bytes, mime_type) on public.attachments to authenticated;
create policy "read attachments" on public.attachments for select to authenticated
  using (private.can_access_task(task_id));
create policy "add attachments" on public.attachments for insert to authenticated
  with check (uploader_id = (select auth.uid()) and private.can_access_task(task_id));
create policy "staff or uploader remove" on public.attachments for delete to authenticated
  using ((select private.is_staff()) or (uploader_id = (select auth.uid()) and private.can_access_task(task_id)));

-- Reports: written only through the functions above
grant select on public.daily_reports to authenticated;
create policy "own reports, staff read approved" on public.daily_reports for select to authenticated
  using (((select private.is_staff()) and status = 'approved')
    or (author_id = (select auth.uid()) and (select private.my_role()) is not null));

-- Notifications: read and mark as read
grant select, update (read_at) on public.notifications to authenticated;
create policy "own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) and (select private.my_role()) is not null);
create policy "mark own as read" on public.notifications for update to authenticated
  using (user_id = (select auth.uid()) and (select private.my_role()) is not null)
  with check (user_id = (select auth.uid()));

-- Files: private bucket, objects stored as <task id>/<random name>
insert into storage.buckets (id, name, public, file_size_limit)
values ('task-files', 'task-files', false, 20971520)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

create function private.file_task(p_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p_name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[^/]+$'
    then split_part(p_name, '/', 1)::uuid end
$$;
revoke all on function private.file_task(text) from public;
grant execute on function private.file_task(text) to authenticated;

create policy "read task files" on storage.objects for select to authenticated
  using (bucket_id = 'task-files' and private.can_access_task(private.file_task(name)));
create policy "upload task files" on storage.objects for insert to authenticated
  with check (bucket_id = 'task-files' and private.can_access_task(private.file_task(name)));
create policy "remove task files" on storage.objects for delete to authenticated
  using (bucket_id = 'task-files' and private.can_access_task(private.file_task(name))
    and ((select private.is_staff()) or owner_id = (select auth.uid())::text));
