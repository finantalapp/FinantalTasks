import type { Metadata } from "next";
import Link from "next/link";
import { Filters } from "@/components/filters";
import { pageHref, Pager, TaskList } from "@/components/task-list";
import { TaskTabs } from "@/components/task-tabs";
import { button, Empty, Field, PageHeader, Select } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { isId, one, origins, pageOf, pick, priorities, statuses, type Search } from "@/lib/forms";
import { getI18n } from "@/lib/i18n/server";
import { activeMembers, taskColumns, workable } from "@/lib/queries";
import { db } from "@/lib/supabase/server";

const size = 30;

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.nav.tasks };
}

export default async function TasksPage({ searchParams }: { searchParams: Search }) {
  const me = await requireMember("admin", "supervisor");
  const i18n = await getI18n();
  const { t, f, today } = i18n;
  const params = await searchParams;
  const q = one(params.q).trim().slice(0, 100);
  const assignee = isId(one(params.assignee)) ? one(params.assignee) : "";
  const status = pick(statuses, one(params.status));
  const priority = pick(priorities, one(params.priority));
  const origin = pick(origins, one(params.origin));
  const overdue = one(params.overdue) === "1";
  const page = pageOf(params.page);

  let query = (await db()).from("tasks").select(taskColumns, { count: "exact" }).in("approval", workable);
  if (/^#?\d{1,9}$/.test(q)) query = query.eq("number", Number(q.replace("#", "")));
  else if (q) query = query.ilike("title", `%${q.replace(/[\\%_]/g, "\\$&")}%`);
  if (assignee) query = query.eq("assignee_id", assignee);
  if (status) query = query.eq("status", status);
  if (priority) query = query.eq("priority", priority);
  if (origin) query = query.eq("origin", origin);
  if (overdue) query = query.neq("status", "completed").lt("due_on", today);
  const [{ data, count, error }, members] = await Promise.all([
    query.order("number", { ascending: false }).range((page - 1) * size, page * size - 1),
    activeMembers(),
  ]);
  if (error && error.code !== "PGRST103") throw new Error(error.message); // PGRST103: page past the end
  const filtered = q || assignee || status || priority || origin || overdue;

  return (
    <>
      <PageHeader title={t.nav.tasks} note={f.count("task", count ?? 0)}>
        <Link href="/my-tasks" className={`${button("quiet")} lg:hidden`}>{t.nav.myTasks}</Link>
        <Link href="/tasks/new" className={button()}>{t.tasks.new}</Link>
      </PageHeader>
      <TaskTabs me={me} current="all" />
      <Filters action="/tasks" key={JSON.stringify(params)}>
        <Field label={t.common.search}><input className="field" type="search" name="q" defaultValue={q} placeholder={t.tasks.searchHint} /></Field>
        <Field label={t.tasks.assignee}>
          <Select name="assignee" defaultValue={assignee}>
            <option value="">{t.common.all}</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
          </Select>
        </Field>
        <Field label={t.tasks.status}>
          <Select name="status" defaultValue={status ?? ""}>
            <option value="">{t.common.all}</option>
            {statuses.map((s) => <option key={s} value={s}>{t.status[s]}</option>)}
          </Select>
        </Field>
        <Field label={t.tasks.priority}>
          <Select name="priority" defaultValue={priority ?? ""}>
            <option value="">{t.common.all}</option>
            {priorities.map((p) => <option key={p} value={p}>{t.priority[p]}</option>)}
          </Select>
        </Field>
        <Field label={t.tasks.origin}>
          <Select name="origin" defaultValue={origin ?? ""}>
            <option value="">{t.common.all}</option>
            {origins.map((o) => <option key={o} value={o}>{t.origin[o]}</option>)}
          </Select>
        </Field>
        <label className="flex min-h-10.5 w-auto! items-center gap-2"><input type="checkbox" name="overdue" value="1" defaultChecked={overdue} className="size-4.5 accent-(--brand)" />{t.tasks.overdueOnly}</label>
        {filtered && <Link href="/tasks" className={button("plain")}>{t.common.clear}</Link>}
      </Filters>
      {data?.length ? <TaskList tasks={data} i18n={i18n} /> : <Empty>{t.tasks.empty}</Empty>}
      <Pager page={page} total={count ?? 0} size={size} t={t} href={pageHref("/tasks", { q, assignee, status: status ?? "", priority: priority ?? "", origin: origin ?? "", overdue: overdue ? "1" : "" })} />
    </>
  );
}
