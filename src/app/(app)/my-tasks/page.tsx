import type { Metadata } from "next";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Due, originText, Priority } from "@/components/task-bits";
import { TaskControl } from "@/components/task-control";
import { TaskList } from "@/components/task-list";
import { TaskTabs } from "@/components/task-tabs";
import { button, Empty, PageHeader } from "@/components/ui";
import { isStaff, requireMember } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { must, taskColumns, workable } from "@/lib/queries";
import { db } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.nav.myTasks };
}

export default async function MyTasksPage() {
  const me = await requireMember();
  const i18n = await getI18n();
  const { t, f, today } = i18n;
  const mine = (await db()).from("tasks").select(taskColumns).eq("assignee_id", me.id);
  const again = (await db()).from("tasks").select(taskColumns).eq("assignee_id", me.id);
  const [open, done] = await Promise.all([
    mine.in("approval", workable).neq("status", "completed").order("due_on", { nullsFirst: false }).order("priority", { ascending: false }).limit(200).then(must),
    again.eq("status", "completed").order("completed_at", { ascending: false }).limit(20).then(must),
  ]);
  return (
    <>
      <PageHeader title={t.nav.myTasks} note={open.length ? t.tasks.mineIntro : undefined}>
        {!isStaff(me) && <Link href="/tasks/new" className={button()}>{t.tasks.new}</Link>}
      </PageHeader>
      {!isStaff(me) && <TaskTabs me={me} current="mine" />}
      {open.length ? (
        <ul className="panel divide-y divide-line">
          {open.map((task) => (
            <li key={task.id} className="grid gap-x-8 gap-y-3 px-4 pt-4 pb-2 sm:px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.200fr)]">
              <div className="min-w-0">
                <Link href={`/tasks/${task.id}`} className="font-semibold wrap-anywhere hover:text-brand">{task.title}</Link>
                <p className="flex flex-wrap items-center gap-x-3 text-sm">
                  <span className="num text-muted" dir="ltr">#{task.number}</span>
                  <Due task={task} today={today} t={t} f={f} />
                  <Priority value={task.priority} t={t} />
                  <span className="text-muted">{originText(task, t)}</span>
                </p>
              </div>
              <TaskControl task={task} today={today} />
            </li>
          ))}
        </ul>
      ) : <Empty>{t.tasks.emptyMine}</Empty>}
      {done.length > 0 && (
        <details className="group mt-8">
          <summary className="mb-3 flex w-fit items-center gap-2 font-display text-lg font-semibold"><ChevronDown aria-hidden className="size-5 text-muted group-open:rotate-180" />{t.tasks.doneRecent} <span className="num text-muted">({done.length})</span></summary>
          <TaskList tasks={done} i18n={i18n} showAssignee={false} />
        </details>
      )}
    </>
  );
}
