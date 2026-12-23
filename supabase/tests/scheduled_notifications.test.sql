-- Scheduled notifications are not reachable through the API, so they are tested in SQL.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('b0000000-0000-4000-8000-000000000001', 'boss@pgtap.local', '{"full_name":"Boss"}'),
  ('b0000000-0000-4000-8000-000000000002', 'dev@pgtap.local', '{"full_name":"Dev"}');
update public.profiles set role = 'supervisor', is_active = true where id = 'b0000000-0000-4000-8000-000000000001';
update public.profiles set is_active = true where id = 'b0000000-0000-4000-8000-000000000002';
update public.app_settings set timezone = 'Asia/Riyadh', reminder_time = '16:00', work_days = '{0,1,2,3,4}';
insert into public.tasks (title, assignee_id, assigner_id, received_on, due_on) values
  ('Late task', 'b0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', '2030-01-01', '2030-01-05');
insert into public.tasks (title, origin, assignee_id, assigner_id, received_on, due_on) values
  ('Late on offer', 'available', null, 'b0000000-0000-4000-8000-000000000001', '2030-01-01', '2030-01-05'),
  ('Late proposal', 'proposed', 'b0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002', '2030-01-01', '2030-01-05');

create function pg_temp.reminders() returns bigint language sql as
  $$ select count(*) from public.notifications where kind = 'report_reminder' and user_id = 'b0000000-0000-4000-8000-000000000002' $$;
create function pg_temp.overdue() returns bigint language sql as
  $$ select count(*) from public.notifications n join public.tasks t on t.id = n.task_id where n.kind = 'task_overdue' and t.title = 'Late task' $$;

-- 2030-01-06 is a Sunday; Riyadh is UTC+3.
select private.send_scheduled_notifications('2030-01-05 20:30+00'); -- 23:30 Saturday, the due day
select is(pg_temp.overdue(), 0::bigint, 'not overdue before midnight local time');
select is(pg_temp.reminders(), 0::bigint, 'no reminder on a day off');

select private.send_scheduled_notifications('2030-01-06 12:30+00'); -- 15:30 Sunday
select is(pg_temp.overdue(), 2::bigint, 'assignee and assigner are told once the due day has passed');
select is(pg_temp.reminders(), 0::bigint, 'no reminder before the set time');
select is((select array_agg(p.full_name) from public.notifications n join public.tasks t on t.id = n.task_id join public.profiles p on p.id = n.user_id
  where n.kind = 'task_overdue' and t.title = 'Late on offer'), array['Boss'], 'an unclaimed task is overdue for whoever published it');
select is((select count(*) from public.notifications n join public.tasks t on t.id = n.task_id
  where n.kind = 'task_overdue' and t.title = 'Late proposal'), 0::bigint, 'a proposal cannot be overdue before approval');

select private.send_scheduled_notifications('2030-01-06 13:05+00'); -- 16:05 Sunday
select is(pg_temp.reminders(), 1::bigint, 'reminder at the set time');

select private.send_scheduled_notifications('2030-01-06 13:20+00');
select is(pg_temp.reminders(), 1::bigint, 'reminder is not repeated the same day');
select is(pg_temp.overdue(), 2::bigint, 'overdue notice is not repeated');

select * from finish();
rollback;
