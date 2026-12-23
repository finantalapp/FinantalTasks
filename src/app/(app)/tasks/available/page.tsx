import type { Metadata } from "next";
import Link from "next/link";
import { claimTask } from "@/actions/tasks";
import { Form } from "@/components/form";
import { Due, originText, Priority } from "@/components/task-bits";
import { TaskTabs } from "@/components/task-tabs";
import { button, Empty, PageHeader } from "@/components/ui";
import { isStaff, requireMember } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { must } from "@/lib/queries";
import { db } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.tasks.tabs.available };
}

export default async function AvailableTasksPage() {
  const me = await requireMember();
  const { t, f, today } = await getI18n();
  const staff = isStaff(me);
  const tasks = must(await (await db()).from("tasks")
    .select("id, number, title, description, status, progress, priority, received_on, due_on, origin, assigner:profiles!tasks_assigner_id_fkey(full_name)")
    .is("assignee_id", null).order("priority", { ascending: false }).order("due_on", { nullsFirst: false }).limit(200));
  return (
    <>
      <PageHeader title={t.tasks.tabs.available} note={staff ? t.tasks.availableStaff : t.tasks.availableIntro}>
        {staff && <Link href="/tasks/new?type=available" className={button()}>{t.tasks.new}</Link>}
      </PageHeader>
      <TaskTabs me={me} current="available" />
      {tasks.length ? (
        <ul className="panel divide-y divide-line">
          {tasks.map((task) => (
            <li key={task.id} className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 py-4 sm:px-5">
              <div className="min-w-0 flex-1 basis-72">
                <Link href={`/tasks/${task.id}`} className="font-semibold wrap-anywhere hover:text-brand">{task.title}</Link>
                {task.description && <p dir="auto" className="line-clamp-2 max-w-prose wrap-anywhere">{task.description}</p>}
                <p className="flex flex-wrap items-center gap-x-3 text-sm">
                  <span className="num text-muted" dir="ltr">#{task.number}</span>
                  <Due task={task} today={today} t={t} f={f} />
                  <Priority value={task.priority} t={t} />
                  <span className="text-muted">{originText(task, t)}</span>
                </p>
              </div>
              {!staff && <Form action={claimTask} submit={t.tasks.claim} className=""><input type="hidden" name="id" value={task.id} /></Form>}
            </li>
          ))}
        </ul>
      ) : <Empty>{t.tasks.emptyAvailable}</Empty>}
    </>
  );
}
