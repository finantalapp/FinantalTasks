import type { Metadata } from "next";
import Link from "next/link";
import { Filters } from "@/components/filters";
import { Approval, Priority } from "@/components/task-bits";
import { pageHref, Pager } from "@/components/task-list";
import { TaskTabs } from "@/components/task-tabs";
import { button, Empty, Field, PageHeader, Select } from "@/components/ui";
import { isStaff, requireMember } from "@/lib/auth";
import { approvals, one, pageOf, pick, type Search } from "@/lib/forms";
import { fill } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";
import { db } from "@/lib/supabase/server";

const size = 30;

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.tasks.tabs.approvals };
}

/** Staff see everyone's proposals, those awaiting a decision first; developers see their own. */
export default async function ApprovalsPage({ searchParams }: { searchParams: Search }) {
  const me = await requireMember();
  const { t, f } = await getI18n();
  const staff = isStaff(me);
  const params = await searchParams;
  const state = pick(["all", ...approvals] as const, one(params.state)) ?? (staff ? "pending" : "all");
  const page = pageOf(params.page);

  let query = (await db()).from("tasks")
    .select("id, number, title, description, priority, due_on, approval, review_note, created_at, assigner:profiles!tasks_assigner_id_fkey(full_name), reviewer:profiles!tasks_reviewed_by_fkey(full_name)", { count: "exact" })
    .eq("origin", "proposed");
  if (!staff) query = query.eq("assigner_id", me.id);
  if (state !== "all") query = query.eq("approval", state);
  // The oldest request waits first in line; otherwise newest first.
  const { data, count, error } = await query.order("number", { ascending: staff && state === "pending" }).range((page - 1) * size, page * size - 1);
  if (error && error.code !== "PGRST103") throw new Error(error.message);

  return (
    <>
      <PageHeader title={t.tasks.tabs.approvals} note={staff ? t.tasks.approvalsStaff : t.tasks.approvalsIntro}>
        {!staff && <Link href="/tasks/new?type=proposed" className={button()}>{t.tasks.newProposal}</Link>}
      </PageHeader>
      <TaskTabs me={me} current="approvals" />
      <Filters action="/tasks/approvals" key={JSON.stringify(params)}>
        <Field label={t.tasks.approval}>
          <Select name="state" defaultValue={state}>
            <option value="all">{t.common.all}</option>
            {approvals.map((a) => <option key={a} value={a}>{t.approval[a]}</option>)}
          </Select>
        </Field>
      </Filters>
      {data?.length ? (
        <ul className="panel divide-y divide-line">
          {data.map((task) => (
            <li key={task.id} className="relative grid gap-x-8 gap-y-1.5 px-4 py-4 first:rounded-t-xl last:rounded-b-xl hover:bg-brand-soft/40 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-5">
              <div className="min-w-0">
                <Link href={`/tasks/${task.id}`} className="font-semibold wrap-anywhere after:absolute after:inset-0">{task.title}</Link>
                {task.description && <p dir="auto" className="line-clamp-2 max-w-prose wrap-anywhere">{task.description}</p>}
                <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
                  <span className="num" dir="ltr">#{task.number}</span>
                  {staff && <span>{fill(t.tasks.source.proposed, { name: task.assigner?.full_name })}</span>}
                  <time dateTime={task.created_at}>{f.time(task.created_at)}</time>
                  <span>{task.due_on ? `${t.tasks.due}: ${f.day(task.due_on)}` : t.tasks.noDue}</span>
                  <Priority value={task.priority} t={t} />
                </p>
                {(task.approval === "changes_requested" || task.approval === "rejected") && (
                  <div className="mt-1 border-s-2 border-line ps-3 text-sm"><p dir="auto" className="wrap-anywhere">{task.reviewer ? `${task.reviewer.full_name}: ` : ""}{task.review_note}</p></div>
                )}
              </div>
              <Approval value={task.approval} t={t} />
            </li>
          ))}
        </ul>
      ) : <Empty>{staff && state === "pending" ? t.tasks.emptyPending : t.tasks.emptyApprovals}</Empty>}
      <Pager page={page} total={count ?? 0} size={size} t={t} href={pageHref("/tasks/approvals", { state })} />
    </>
  );
}
